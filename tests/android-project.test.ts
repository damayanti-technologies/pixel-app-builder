import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { defaultConfig } from "@appdock/contracts/settings";
import { generateProject } from "../worker/project.mjs";

test("Android generator applies validated identity and distinct uploaded artwork", async () => {
  const dir = await mkdtemp(join(tmpdir(), "appdock-generator-"));
  const configuration = {
    ...defaultConfig,
    name: "Pine & Lake",
    packageId: "io.example.pine",
    websiteUrl: "https://example.com/",
  };
  const red = await sharp({
    create: { width: 192, height: 192, channels: 3, background: "#ff0000" },
  })
    .png()
    .toBuffer();
  const blue = await sharp({
    create: { width: 300, height: 180, channels: 3, background: "#0000ff" },
  })
    .png()
    .toBuffer();
  const project = { configuration, version: 12, slots: ["icon", "splash"] };
  try {
    await generateProject(dir, project, (slot: string) =>
      slot === "icon" ? red : blue,
    );
    const main = join(dir, "app/src/main");
    assert.deepEqual(
      JSON.parse(await readFile(join(dir, "app/identity.json"), "utf8")),
      { packageId: configuration.packageId, version: 12 },
    );
    assert.deepEqual(
      JSON.parse(await readFile(join(main, "assets/app.json"), "utf8")),
      configuration,
    );
    assert.match(
      await readFile(join(main, "res/values/app.xml"), "utf8"),
      /Pine &amp; Lake/,
    );
    for (const [density, size] of [
      ["mdpi", 48],
      ["hdpi", 72],
      ["xhdpi", 96],
      ["xxhdpi", 144],
      ["xxxhdpi", 192],
    ]) {
      const icon = sharp(join(main, `res/mipmap-${density}/launcher.png`));
      assert.equal((await icon.metadata()).width, size);
      assert.deepEqual(
        [...(await icon.removeAlpha().raw().toBuffer()).subarray(0, 3)],
        [255, 0, 0],
      );
    }
    const invisible = await sharp({
      create: { width: 64, height: 64, channels: 4, background: "#00000000" },
    })
      .png()
      .toBuffer();
    await assert.rejects(
      generateProject(dir, project, () => invisible),
      /Invalid application artwork/,
    );
    const splash = sharp(join(main, "res/drawable-nodpi/splash_art.png"));
    assert.equal((await splash.metadata()).height, 180);
    assert.deepEqual(
      [...(await splash.removeAlpha().raw().toBuffer()).subarray(0, 3)],
      [0, 0, 255],
    );
    await assert.rejects(
      generateProject(dir, project, () => Buffer.from("invalid artwork")),
      /Invalid application artwork/,
    );
    await assert.rejects(
      generateProject(
        dir,
        {
          ...project,
          configuration: {
            ...configuration,
            websiteUrl: "http://example.com/",
          },
        },
        () => red,
      ),
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
