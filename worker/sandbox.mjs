import { spawn } from "node:child_process";
import { resolve, join, isAbsolute, sep } from "node:path";
import {
  access,
  lstat,
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
  mkdtemp,
  chmod,
} from "node:fs/promises";
import { randomBytes, createHash } from "node:crypto";
import { createInterface } from "node:readline";

export function required(name) {
  const value = process.env[name];
  if (!value) throw Error("Toolchain unavailable.");
  return value;
}
function abs(name) {
  const v = required(name);
  if (!isAbsolute(v)) throw Error("Toolchain unavailable.");
  return v;
}
export async function privateDir(dir) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const s = await lstat(dir);
  if (!s.isDirectory() || s.uid !== process.getuid() || (s.mode & 0o077) !== 0)
    throw Error("Private directory permissions required.");
}
export async function getPaths(qualityOnly = false) {
  const p = {
    jdk: abs("JAVA_HOME"),
    sdk: abs("ANDROID_HOME"),
    gradle: abs("APPDOCK_GRADLE"),
    bundle: abs("APPDOCK_BUNDLETOOL"),
    seed: abs("APPDOCK_GRADLE_CACHE"),
    work: abs("APPDOCK_WORK_ROOT"),
    keys: qualityOnly ? undefined : abs("APPDOCK_KEY_ROOT"),
    logs: qualityOnly ? undefined : abs("APPDOCK_LOG_ROOT"),
  };
  for (const f of [
    join(p.jdk, "bin/javac"),
    join(p.sdk, "platforms/android-36/android.jar"),
    join(p.sdk, "build-tools/35.0.0/apksigner"),
    join(p.gradle, "bin/gradle"),
    p.bundle,
    join(p.seed, "modules-2"),
  ])
    await access(f);
  const roots = [p.work, p.keys, p.logs].filter(Boolean).map((v) => resolve(v));
  if (
    roots.some((a, i) =>
      roots.some((b, j) => i !== j && (a === b || a.startsWith(b + sep))),
    )
  )
    throw Error("Separate worker data directories are required.");
  for (const d of roots) await privateDir(d);
  return p;
}
export async function run(
  p,
  dir,
  cmd,
  args,
  {
    key,
    writeKey = false,
    signal,
    log = () => {},
    capture = false,
    timeout = 600000,
  } = {},
) {
  const jail = [
    "--unshare-all",
    "--die-with-parent",
    "--new-session",
    "--cap-drop",
    "ALL",
    "--clearenv",
    "--ro-bind",
    "/usr",
    "/usr",
    "--symlink",
    "usr/bin",
    "/bin",
    "--symlink",
    "usr/lib",
    "/lib",
    "--symlink",
    "usr/lib64",
    "/lib64",
    "--proc",
    "/proc",
    "--dev",
    "/dev",
    "--tmpfs",
    "/tmp",
    "--dir",
    "/etc",
    "--ro-bind",
    "/etc/passwd",
    "/etc/passwd",
    "--ro-bind",
    "/etc/group",
    "/etc/group",
    "--ro-bind",
    "/etc/ld.so.cache",
    "/etc/ld.so.cache",
    "--ro-bind",
    p.jdk,
    "/opt/jdk",
    "--ro-bind",
    p.sdk,
    "/opt/android",
    "--ro-bind",
    p.gradle,
    "/opt/gradle",
    "--ro-bind",
    p.bundle,
    "/opt/bundletool.jar",
    "--ro-bind",
    join(p.seed, "modules-2"),
    "/seed/modules-2",
    "--bind",
    dir,
    "/job",
    "--chdir",
    "/job",
    "--setenv",
    "HOME",
    "/job/home",
    "--setenv",
    "JAVA_HOME",
    "/opt/jdk",
    "--setenv",
    "ANDROID_HOME",
    "/opt/android",
    "--setenv",
    "ANDROID_USER_HOME",
    "/job/home/.android",
    "--setenv",
    "GRADLE_USER_HOME",
    "/job/cache",
    "--setenv",
    "GRADLE_RO_DEP_CACHE",
    "/seed",
    "--setenv",
    "PATH",
    "/opt/jdk/bin:/usr/bin:/bin",
    "--setenv",
    "LANG",
    "C.UTF-8",
  ];
  if (key) jail.push(writeKey ? "--bind" : "--ro-bind", key, "/key");
  signal?.throwIfAborted();
  const started = Date.now();
  return await new Promise((resolve, reject) => {
    const child = spawn(
      "prlimit",
      [
        "--core=0",
        "--nofile=4096:4096",
        "--fsize=1073741824",
        "--cpu=600",
        "--",
        "bwrap",
        ...jail,
        "--",
        cmd,
        ...args,
      ],
      {
        detached: true,
        env: { PATH: "/usr/bin:/bin" },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let timed = false,
      output = "",
      done = false;
    const kill = () => {
      if (child.pid) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {}
      }
    };
    const timer = setTimeout(() => {
      timed = true;
      kill();
    }, timeout);
    signal?.addEventListener("abort", kill, { once: true });
    for (const stream of [child.stdout, child.stderr]) {
      const lines = createInterface({ input: stream });
      lines.on("line", (line) => {
        if (capture && output.length < 131072) output += line + "\n";
        const task =
          /^> Task (:app:[A-Za-z0-9]{1,80})(?: (FAILED|UP-TO-DATE|FROM-CACHE|NO-SOURCE))?$/.exec(
            line,
          );
        if (task) log({ task: task[1], result: task[2] ?? "executed" });
        const diag =
          /^\s*(?:error: )?(?:.*?)(AAPT2?|OutOfMemoryError|Unresolved reference|No cached version|Could not resolve|Permission denied|No space left on device|Compilation failed|Execution failed for task|Resource compilation failed)/i.exec(
            line,
          );
        if (diag) log({ diagnostic: diag[1] });
      });
    }
    function finish(code) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", kill);
      log({
        tool: cmd.split("/").at(-1),
        exit: code,
        elapsedMs: Date.now() - started,
      });
      if (timed) reject(Error("Build timed out."));
      else if (code !== 0 || signal?.aborted)
        reject(Error("Tool execution failed."));
      else resolve(output);
    }
    child.on("error", () => finish(-1));
    child.on("close", finish);
  });
}
async function checkKey(dir) {
  const d = await lstat(dir);
  if (!d.isDirectory() || d.uid !== process.getuid() || d.mode & 0o077)
    throw Error("Signing key unavailable.");
  for (const n of ["release.p12", "password"]) {
    const s = await lstat(join(dir, n));
    if (!s.isFile() || s.uid !== process.getuid() || s.mode & 0o077)
      throw Error("Signing key unavailable.");
  }
}
export async function keyFor(p, job, dir, opts) {
  if (!/^[a-f0-9]{64}$/.test(job.keyId))
    throw Error("Signing key unavailable.");
  const key = join(p.keys, job.keyId);
  try {
    await checkKey(key);
    return key;
  } catch (e) {
    if (e.code !== "ENOENT" || process.env.APPDOCK_KEY_MODE !== "generate")
      throw Error("Signing key unavailable.");
  }
  const temp = await mkdtemp(join(p.keys, ".provision-"));
  try {
    await writeFile(
      join(temp, "password"),
      randomBytes(48).toString("base64url"),
      { mode: 0o600 },
    );
    await run(
      p,
      dir,
      "/opt/jdk/bin/keytool",
      [
        "-genkeypair",
        "-storetype",
        "PKCS12",
        "-keystore",
        "/key/release.p12",
        "-alias",
        "release",
        "-storepass:file",
        "/key/password",
        "-keypass:file",
        "/key/password",
        "-keyalg",
        "RSA",
        "-keysize",
        "3072",
        "-validity",
        "10000",
        "-dname",
        "CN=AppDock Android upload key",
      ],
      { ...opts, key: temp, writeKey: true },
    );
    await chmod(join(temp, "release.p12"), 0o600);
    try {
      await rename(temp, key);
    } catch (e) {
      if (!["EEXIST", "ENOTEMPTY"].includes(e.code)) throw e;
    }
    await checkKey(key);
    return key;
  } catch {
    throw Error("Signing key unavailable.");
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
export async function signAndVerify(p, dir, job, key, opts) {
  const bt = "/opt/android/build-tools/35.0.0/",
    apk = job.type === "apk",
    name = apk ? "release.apk" : "release.aab",
    local = join(dir, name),
    store = "/key/release.p12";
  // Recover the public signing certificate and require the verifier to match this key.
  await run(
    p,
    dir,
    "/opt/jdk/bin/keytool",
    [
      "-exportcert",
      "-alias",
      "release",
      "-keystore",
      store,
      "-storepass:file",
      "/key/password",
      "-file",
      "/job/cert.der",
    ],
    { ...opts, key },
  );
  const cert = createHash("sha256")
    .update(await readFile(join(dir, "cert.der")))
    .digest("hex");
  if (apk) {
    await run(
      p,
      dir,
      bt + "zipalign",
      [
        "-f",
        "-P",
        "16",
        "4",
        "app/build/outputs/apk/release/app-release-unsigned.apk",
        "aligned.apk",
      ],
      opts,
    );
    await run(
      p,
      dir,
      bt + "apksigner",
      [
        "sign",
        "--ks",
        store,
        "--ks-key-alias",
        "release",
        "--ks-pass",
        "file:/key/password",
        "--out",
        name,
        "aligned.apk",
      ],
      { ...opts, key },
    );
    const result = await run(
      p,
      dir,
      bt + "apksigner",
      ["verify", "--verbose", "--print-certs", name],
      { ...opts, capture: true },
    );
    if (!result.includes("certificate SHA-256 digest: " + cert))
      throw Error("Signing or validation failed.");
    const badging = await run(p, dir, bt + "aapt2", ["dump", "badging", name], {
      ...opts,
      capture: true,
    });
    if (
      !badging.includes(
        "package: name='" +
          job.configuration.packageId +
          "' versionCode='" +
          job.version +
          "'",
      )
    )
      throw Error("Signing or validation failed.");
  } else {
    await run(
      p,
      dir,
      "/opt/jdk/bin/jarsigner",
      [
        "-keystore",
        store,
        "-storepass:file",
        "/key/password",
        "-digestalg",
        "SHA-256",
        "-sigalg",
        "SHA256withRSA",
        "-signedjar",
        name,
        "app/build/outputs/bundle/release/app-release.aab",
        "release",
      ],
      { ...opts, key },
    );
    await run(
      p,
      dir,
      "/opt/jdk/bin/jarsigner",
      [
        "-verify",
        "-strict",
        "-keystore",
        store,
        "-storepass:file",
        "/key/password",
        name,
        "release",
      ],
      { ...opts, key },
    );
    await run(
      p,
      dir,
      "/opt/jdk/bin/java",
      [
        "-Xmx384m",
        "-jar",
        "/opt/bundletool.jar",
        "validate",
        "--bundle=" + name,
      ],
      opts,
    );
    const manifest = await run(
      p,
      dir,
      "/opt/jdk/bin/java",
      [
        "-Xmx384m",
        "-jar",
        "/opt/bundletool.jar",
        "dump",
        "manifest",
        "--bundle=" + name,
        "--module=base",
      ],
      { ...opts, capture: true },
    );
    if (
      !manifest.includes('package="' + job.configuration.packageId + '"') ||
      !manifest.includes('android:versionCode="' + job.version + '"')
    )
      throw Error("Signing or validation failed.");
  }
  const file = await stat(local);
  if (!file.isFile() || file.size < 256 || file.size > 32 * 1024 * 1024)
    throw Error("Signing or validation failed.");
  return readFile(local);
}
