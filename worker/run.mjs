import { generateProject } from "./project.mjs";
import { db, root } from "../service/store.mjs";
import { execFileSync } from "node:child_process";
import {
  mkdir,
  readFile,
  writeFile,
  mkdtemp,
  rm,
  rename,
  stat,
} from "node:fs/promises";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
const tools = join(process.env.ANDROID_HOME, "build-tools", "35.0.0");
const set = (id, state) =>
  db.prepare("UPDATE jobs SET state=? WHERE id=?").run(state, id);
async function build(j) {
  const dir = await mkdtemp(join(root, "tmp-")),
    project = join(dir, "project"),
    keyRoot = process.env.KEY_DIR || join(root, "keys");
  let pwd;
  const run = (exe, args) =>
    execFileSync(exe, args, {
      cwd: dir,
      timeout: 360000,
      env: { ...process.env, PIXEL_KEY_PASS: pwd },
      stdio: ["ignore", "pipe", "pipe"],
    });
  try {
    const { images, version = 1, ...c } = JSON.parse(j.details);
    await generateProject(
      project,
      {
        configuration: {
          ...c,
          theme: {
            primary: "#6c43bd",
            background: "#faf8fc",
            statusBar: "#332044",
            navigationBar: "#251e33",
          },
          splash: {
            background: "#f2ecfa",
            showName: true,
            alignment: "center",
          },
          webView: {
            externalLinks: "browser",
            navigation: "system",
            backButton: "history",
            loadingIndicator: true,
            errorPage: "retry",
            fullScreen: false,
          },
        },
        version,
        slots: Object.keys(images),
      },
      (k) => Buffer.from(images[k], "base64"),
    );
    set(j.id, "Building APK");
    run(process.env.GRADLE_BIN || "gradle", [
      "--offline",
      "--no-daemon",
      "-p",
      project,
      "assembleRelease",
    ]);
    set(j.id, "Verifying APK");
    const apk = join(dir, "signed.apk"),
      keyDir = join(keyRoot, c.packageId),
      key = join(keyDir, "release.jks");
    await mkdir(keyRoot, { recursive: true, mode: 0o700 });
    try {
      pwd = await readFile(join(keyDir, "pass"), "utf8");
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      const stage = await mkdtemp(join(keyRoot, "pending-"));
      try {
        pwd = randomBytes(32).toString("hex");
        await writeFile(join(stage, "pass"), pwd, { mode: 0o600 });
        run(join(process.env.JAVA_HOME, "bin/keytool"), [
          "-genkeypair",
          "-keystore",
          join(stage, "release.jks"),
          "-storepass:env",
          "PIXEL_KEY_PASS",
          "-keypass:env",
          "PIXEL_KEY_PASS",
          "-alias",
          "release",
          "-keyalg",
          "RSA",
          "-keysize",
          "3072",
          "-validity",
          "10000",
          "-dname",
          "CN=Pixel Build",
        ]);
        await rename(stage, keyDir);
      } finally {
        await rm(stage, { recursive: true, force: true });
      }
    }
    run(join(tools, "apksigner"), [
      "sign",
      "--ks",
      key,
      "--ks-pass",
      "env:PIXEL_KEY_PASS",
      "--out",
      apk,
      join(project, "app/build/outputs/apk/release/app-release-unsigned.apk"),
    ]);
    run(join(tools, "apksigner"), ["verify", "--verbose", apk]);
    if (
      !run(join(tools, "aapt2"), ["dump", "badging", apk])
        .toString()
        .includes("package: name='" + c.packageId + "'")
    )
      throw Error();
    await rename(apk, join(root, j.id + ".apk"));
    db.prepare("UPDATE jobs SET state=?,size=? WHERE id=?").run(
      "Ready to download",
      (await stat(join(root, j.id + ".apk"))).size,
      j.id,
    );
  } catch (e) {
    console.error(
      "Build failure",
      e.code || e.name,
      String(e.stderr || "").slice(-350),
    );
    set(j.id, "Build failed");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
for (;;) {
  for (const j of db
    .prepare("SELECT id FROM jobs WHERE expires<?")
    .all(Date.now())) {
    await rm(join(root, j.id + ".apk"), { force: true });
    db.prepare("DELETE FROM jobs WHERE id=?").run(j.id);
  }
  const j = db
    .prepare(
      "UPDATE jobs SET state='Preparing Android project' WHERE id=(SELECT id FROM jobs WHERE state='Request received' LIMIT 1) RETURNING *",
    )
    .get();
  if (j) await build(j);
  if (process.argv.includes("--once")) break;
  await wait(2000);
}
