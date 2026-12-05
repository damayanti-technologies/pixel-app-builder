// Provision the read-only Gradle dependency cache before starting the offline worker.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { defaultConfig } from "@appdock/contracts/settings";
import { generateProject } from "./project.mjs";
import { required } from "./sandbox.mjs";

const gradle = required("APPDOCK_GRADLE");
required("JAVA_HOME");
required("ANDROID_HOME");
required("GRADLE_USER_HOME");
const dir = await mkdtemp(join(tmpdir(), "appdock-cache-"));
try {
  await generateProject(dir, {
    configuration: {
      ...defaultConfig,
      name: "Dependency check",
      packageId: "io.appdock.cachecheck",
      websiteUrl: "https://example.com/",
    },
    slots: [],
    version: 1,
  });
  const result = spawnSync(
    join(gradle, "bin/gradle"),
    ["--no-daemon", ":app:assembleRelease", ":app:bundleRelease"],
    { cwd: dir, stdio: "inherit" },
  );
  process.exitCode = result.status ?? 1;
} finally {
  await rm(dir, { recursive: true, force: true });
}
