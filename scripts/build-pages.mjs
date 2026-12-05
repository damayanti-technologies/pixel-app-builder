import { execFileSync } from "node:child_process";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const repository = process.env.GITHUB_REPOSITORY?.split("/")[1] || "pixel-app-builder";
if (!/^[A-Za-z0-9_.-]+$/.test(repository)) throw Error("Invalid repository name.");
const base = "/" + repository + "/";
execFileSync("npm", ["run", "build", "-w", "@appdock/web", "--", "--base", base], {
  stdio: "inherit",
  env: { ...process.env, VITE_FIREBASE_ENABLED: "false", VITE_PUBLIC_GUIDE_ONLY: "true" },
});
const dist = resolve("apps/web/dist");
for (const route of ["publishing-guide","privacy","terms","features","how-it-works","pricing","about","faq","contact"]) {
  await mkdir(resolve(dist,route),{recursive:true});
  await copyFile(resolve(dist,"index.html"),resolve(dist,route,"index.html"));
}
await copyFile(resolve(dist,"index.html"),resolve(dist,"404.html"));
await writeFile(resolve(dist,".nojekyll"),"");
