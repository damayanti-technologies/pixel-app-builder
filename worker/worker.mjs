import {
  readFile,
  open,
  mkdir,
  mkdtemp,
  rm,
  readdir,
  stat,
} from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { generateProject } from "./project.mjs";
import { getPaths, required, run, keyFor, signAndVerify } from "./sandbox.mjs";

process.umask(0o077);
const api = new URL(required("APPDOCK_WORKER_API"));
if (
  api.protocol !== "https:" &&
  !(
    api.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(api.hostname)
  )
)
  throw Error("Use HTTPS or local loopback for the worker API.");
const token = (
  await readFile(required("APPDOCK_WORKER_TOKEN_FILE"), "utf8")
).trim();
const p = await getPaths();
const stop = new AbortController();
for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, () => stop.abort());
async function request(
  route,
  { job, body, binary, certificate, asset = false, signal } = {},
) {
  const headers = { Authorization: "Bearer " + token };
  if (job) headers["X-Build-Lease"] = job.lease;
  if (certificate) headers["X-Signing-Certificate"] = certificate;
  if (binary) {
    headers["Content-Type"] = "application/octet-stream";
    headers["X-Content-Sha256"] = createHash("sha256")
      .update(binary)
      .digest("hex");
  } else if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(new URL(route, api), {
    redirect: "error",
    method: asset ? "GET" : "POST",
    headers,
    body: binary ?? (body ? JSON.stringify(body) : undefined),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(30000)])
      : AbortSignal.timeout(30000),
  });
  if (!response.ok)
    throw Error(
      response.status === 409
        ? "Inactive build lease."
        : "Worker API rejected request.",
    );
  if (asset) return Buffer.from(await response.arrayBuffer());
  return (await response.json()).data;
}
async function processJob(job) {
  if (!/^[A-Za-z0-9]{20}$/.test(job.id) || !["apk", "aab"].includes(job.type))
    throw Error("Invalid job.");
  const dir = await mkdtemp(path.join(p.work, "job-" + job.id + "-"));
  const ctl = new AbortController(),
    signal = AbortSignal.any([
      ctl.signal,
      stop.signal,
      AbortSignal.timeout(18 * 60000),
    ]);
  async function progress(stage, reason) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await request(job.id + "/progress", {
          job,
          body: { stage, reason },
        });
      } catch (err) {
        if (attempt >= 1 || err.message === "Inactive build lease.") throw err;
        await new Promise((r) => setTimeout(r, 800));
      }
    }
  }
  let beating = false;
  const heartbeat = setInterval(async () => {
    if (beating) return;
    beating = true;
    try {
      await progress("heartbeat");
    } catch {
      ctl.abort();
    } finally {
      beating = false;
    }
  }, 20000);
  let logFile,
    logWrites = Promise.resolve(),
    logCount = 0;
  const opts = {
    signal,
    log(record) {
      if (!logFile || logCount++ >= 4000) return;
      const line =
        JSON.stringify({ time: new Date().toISOString(), ...record }) + "\n";
      logWrites = logWrites
        .then(() => logFile.writeFile(line))
        .catch(() => {
          ctl.abort();
        });
    },
  };
  let failure = "Worker interrupted.";
  try {
    logFile = await open(path.join(p.logs, job.id + ".jsonl"), "ax", 0o600);
    opts.log({ stage: "preparing" });
    failure = "Invalid saved configuration.";
    const preflight = await request(job.id + "/preflight", { job, signal });
    if (preflight?.blocked) {
      failure = "Website navigation validation failed.";
      throw Error(failure);
    }
    await generateProject(dir, job, (slot) =>
      request(job.id + "/assets/" + slot, { job, asset: true, signal }),
    );
    await mkdir(path.join(dir, "home"), { recursive: true });
    for (const d of ["home/.android", "cache"])
      await mkdir(path.join(dir, d), { recursive: true });
    failure = "Signing key unavailable.";
    const key = await keyFor(p, job, dir, opts);
    await progress("building");
    failure = "Gradle build failed.";
    await run(
      p,
      dir,
      "/opt/gradle/bin/gradle",
      [
        "--offline",
        "--no-daemon",
        "--console=plain",
        job.type === "apk" ? ":app:assembleRelease" : ":app:bundleRelease",
      ],
      opts,
    );
    await progress("signing");
    failure = "Signing or validation failed.";
    const output = await signAndVerify(p, dir, job, key, opts);
    failure = "Artifact storage failed.";
    const certificate = createHash("sha256")
      .update(await readFile(path.join(dir, "cert.der")))
      .digest("hex");
    await request(job.id + "/output", {
      job,
      binary: output,
      certificate,
      signal,
    });
    opts.log({ stage: "completed" });
    console.info("Completed", job.id, job.type);
    return true;
  } catch (err) {
    if (
      ["Build timed out.", "Invalid application artwork."].includes(err.message)
    )
      failure = err.message;
    if (
      err.message === "Worker API rejected request." ||
      err.message === "Inactive build lease." ||
      err instanceof TypeError ||
      signal.aborted
    )
      failure = "Worker interrupted.";
    if (signal.reason?.name === "TimeoutError") failure = "Build timed out.";
    opts.log({ stage: "failed", reason: failure });
    await progress("failed", failure).catch(() => {});
    console.error("Build ended", job.id, failure);
    return false;
  } finally {
    clearInterval(heartbeat);
    ctl.abort();
    await rm(dir, { recursive: true, force: true });
    await logWrites;
    await logFile?.close();
  }
}
// Recover abandoned workspaces after the hard job deadline. Keys live in a separate volume.
async function recoverWorkspaces() {
  for (const d of await readdir(p.work, { withFileTypes: true })) {
    if (d.isDirectory() && /^job-[A-Za-z0-9]{20}-[A-Za-z0-9]+$/.test(d.name)) {
      const name = path.join(p.work, d.name);
      if (Date.now() - (await stat(name)).mtimeMs > 3600000)
        await rm(name, { recursive: true, force: true });
    }
  }
}
let lastCleanup = 0;
while (!stop.signal.aborted) {
  try {
    if (Date.now() - lastCleanup >= 3600000) {
      await recoverWorkspaces();
      lastCleanup = Date.now();
    }
    const job = await request("claim");
    if (job) {
      const ok = await processJob(job);
      if (process.argv.includes("--once")) {
        if (!ok) process.exitCode = 1;
        break;
      }
      continue;
    }
  } catch {
    console.error("Worker service unavailable.");
    if (process.argv.includes("--once")) process.exitCode = 1;
  }
  if (process.argv.includes("--once")) break;
  await new Promise((r) => setTimeout(r, 2000));
}
