import { deviceReviewSchema } from "@appdock/contracts/quality";
import { lstat } from "node:fs/promises";
import {
  copyFile,
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  readdir,
  stat,
} from "node:fs/promises";
import { join } from "node:path";
import { deviceSmoke } from "./device.mjs";
import { getPaths, required, run } from "./sandbox.mjs";
process.umask(0o077);
const p = await getPaths(true),
  api = new URL("qa/", required("APPDOCK_WORKER_API"));
if (
  api.protocol !== "https:" &&
  !(
    api.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(api.hostname)
  )
)
  throw Error("Use a protected worker API connection.");
const token = (
  await readFile(required("APPDOCK_QA_TOKEN_FILE"), "utf8")
).trim();
async function call(route, job, body, download = false) {
  const headers = { Authorization: "Bearer " + token };
  if (job) headers["X-Build-Lease"] = job.lease;
  if (body) headers["Content-Type"] = "application/json";
  const r = await fetch(new URL(route, api), {
    method: download ? "GET" : "POST",
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw Error("QA service or lease unavailable.");
  if (download) {
    const chunks = [];
    let size = 0;
    for await (const chunk of r.body) {
      size += chunk.length;
      if (size > job.size || size > 32 * 1024 * 1024)
        throw Error("Unexpected artifact length.");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  return (await r.json()).data;
}
let nextSweep = 0;
async function processOne() {
  if (Date.now() > nextSweep) {
    for (const d of await readdir(p.work)) {
      if (!/^qa-[A-Za-z0-9]{20}-[A-Za-z0-9]+$/.test(d)) continue;
      const full = join(p.work, d);
      if (Date.now() - (await stat(full)).mtimeMs > 3600000)
        await rm(full, { recursive: true, force: true });
    }
    nextSweep = Date.now() + 3600000;
  }
  const job = await call("claim");
  if (!job) return false;
  if (!/^[A-Za-z0-9]{20}$/.test(job.id) || !["apk", "aab"].includes(job.type))
    throw Error("Invalid QA job.");
  const dir = await mkdtemp(join(p.work, "qa-" + job.id + "-"));
  let report = { results: {}, interrupted: true };
  try {
    await mkdir(join(dir, "home"));
    const bytes = await call(job.id + "/artifact", job, null, true);
    await writeFile(join(dir, "release." + job.type), bytes);
    const { lease, ...publicJob } = job;
    await writeFile(join(dir, "job.json"), JSON.stringify(publicJob));
    await copyFile(
      new URL("inspect_release.py", import.meta.url),
      join(dir, "inspect.py"),
    );
    const out = await run(p, dir, "/usr/bin/python3", ["-I", "inspect.py"], {
      timeout: 135000,
      capture: true,
    });
    report = JSON.parse(out.trim());
    if (
      [
        "archive",
        "signature",
        "continuity",
        "manifest",
        "webview",
        "contents",
      ].every((k) => report.results[k] === "Passed")
    ) {
      report.results.launch = await deviceSmoke(job, join(dir, "release.apk"));
    }
    if (process.env.APPDOCK_QA_EVIDENCE_DIR) {
      const file = join(process.env.APPDOCK_QA_EVIDENCE_DIR, job.id + ".json");
      const meta = await lstat(file).catch((err) => {
        if (err.code !== "ENOENT") throw err;
        return null;
      });
      if (meta) {
        if (
          !meta.isFile() ||
          meta.mode & 0o077 ||
          meta.uid !== process.getuid() ||
          meta.size > 4096
        )
          throw Error("Invalid device evidence.");
        const review = deviceReviewSchema.parse(
          JSON.parse(await readFile(file, "utf8")),
        );
        if (review.buildId !== job.id || review.sha256 !== job.sha256)
          throw Error("Mismatched device evidence.");
        if (
          report.results.archive === "Passed" &&
          report.results.signature === "Passed"
        )
          report.deviceReview = review;
      }
    }
  } catch {
    report.interrupted = true;
    console.error(
      JSON.stringify({ event: "qa_inspection_interrupted", buildId: job.id }),
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  await call(job.id + "/result", job, report);
  console.info(JSON.stringify({ event: "qa_report_saved", buildId: job.id }));
  return true;
}
let stop = false;
for (const sig of ["SIGTERM", "SIGINT"])
  process.once(sig, () => {
    stop = true;
  });
do {
  let processed = false;
  try {
    processed = await processOne();
  } catch {
    console.error("Quality worker service unavailable.");
    if (process.argv.includes("--once")) process.exitCode = 1;
  }
  if (process.argv.includes("--once") || stop) break;
  if (!processed) await new Promise((r) => setTimeout(r, 2500));
} while (!stop);
