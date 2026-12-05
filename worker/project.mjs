import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { configSchema } from "@appdock/contracts/settings";
export const template = fileURLToPath(new URL("./android", import.meta.url));
function xml(s) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
// Android resource strings have their own escape syntax in addition to XML.
function label(s) {
  return (
    '"' +
    xml(s)
      .replaceAll("\\", "\\\\")
      .replaceAll('"', '\\"')
      .replaceAll("'", "\\'") +
    '"'
  );
}
async function image(bytes) {
  if (
    bytes.length > 12 * 1024 * 1024 ||
    bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
  )
    throw Error("Invalid image");
  const im = sharp(bytes, { limitInputPixels: 16777216, failOn: "warning" });
  const meta = await im.metadata();
  if (meta.format !== "png" || (meta.pages ?? 1) !== 1)
    throw Error("Invalid image");
  if (meta.hasAlpha && (await im.stats()).channels.at(-1).max === 0)
    throw Error("Invalid image");
  return im.png().toBuffer();
}
export async function generateProject(dir, job, getImage) {
  const c = configSchema.parse(job.configuration);
  if (
    !c.websiteUrl.startsWith("https://") ||
    !Number.isSafeInteger(job.version) ||
    job.version < 1 ||
    job.version > 2100000000
  )
    throw Error("Invalid saved configuration.");
  await cp(template, dir, { recursive: true });
  const app = path.join(dir, "app"),
    main = path.join(app, "src/main"),
    res = path.join(main, "res");
  await mkdir(path.join(main, "assets"), { recursive: true });
  await mkdir(path.join(res, "values"), { recursive: true });
  await writeFile(
    path.join(app, "identity.json"),
    JSON.stringify({ packageId: c.packageId, version: job.version }),
  );
  await writeFile(path.join(main, "assets/app.json"), JSON.stringify(c));
  await writeFile(
    path.join(res, "values/app.xml"),
    `<resources><string name="app_name" formatted="false">${label(c.name)}</string><color name="primary">${c.theme.primary}</color><style name="AppTheme" parent="android:style/Theme.Material.Light.NoActionBar"><item name="android:colorAccent">@color/primary</item><item name="android:windowBackground">${c.splash.background}</item><item name="android:statusBarColor">${c.theme.statusBar}</item><item name="android:navigationBarColor">${c.theme.navigationBar}</item></style></resources>`,
  );
  const defaultIcon = await readFile(
    new URL("../apps/web/public/favicon.png", import.meta.url),
  );
  try {
    const icon = await image(
      job.slots.includes("icon") ? await getImage("icon") : defaultIcon,
    );
    for (const [density, size] of [
      ["mdpi", 48],
      ["hdpi", 72],
      ["xhdpi", 96],
      ["xxhdpi", 144],
      ["xxxhdpi", 192],
    ]) {
      const dest = path.join(res, "mipmap-" + density);
      await mkdir(dest, { recursive: true });
      await sharp(icon)
        .resize(size, size, { fit: "contain", background: c.theme.primary })
        .png()
        .toFile(path.join(dest, "launcher.png"));
    }
    const drawable = path.join(res, "drawable-nodpi");
    await mkdir(drawable, { recursive: true });
    await sharp(icon)
      .resize(256, 256, { fit: "contain", background: "#00000000" })
      .extend({
        top: 88,
        bottom: 88,
        left: 88,
        right: 88,
        background: "#00000000",
      })
      .png()
      .toFile(path.join(drawable, "launcher_foreground.png"));
    const splash = job.slots.includes("splash")
      ? await image(await getImage("splash"))
      : icon;
    await sharp(splash)
      .resize({
        width: 1200,
        height: 1200,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toFile(path.join(drawable, "splash_art.png"));
  } catch {
    throw Error("Invalid application artwork.");
  }
  return c;
}
