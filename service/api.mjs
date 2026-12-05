import express from "express";
import sharp from "sharp";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { join } from "node:path";
import { db, root } from "./store.mjs";
import { inspectWebsite, normalizeWebsite } from "./website.mjs";
const app = express(),
  hash = (s) => createHash("sha256").update(s).digest("hex");
app.disable("x-powered-by");
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const origin = req.get("origin");
  if (origin && origin !== process.env.WEB_ORIGIN) return res.sendStatus(403);
  if (origin)
    res.set({
      "Access-Control-Allow-Origin": origin,
      Vary: "Origin",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    });
  if (req.method === "OPTIONS") return res.sendStatus(204);
  if (req.method === "POST") {
    const now = Date.now();
    db.prepare("DELETE FROM limits WHERE expires<?").run(now);
    const n = db
      .prepare(
        "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET n=n+1 RETURNING n",
      )
      .get(hash(req.socket.remoteAddress), now + 3600000).n;
    if (n > 25)
      return res
        .status(429)
        .json({ error: "Too many requests. Try again later." });
  }
  next();
});
app.use(express.json({ limit: "6mb" }));
function value(s, min, max) {
  if (typeof s !== "string" || s.trim().length < min || s.length > max)
    throw Error();
  return s.trim();
}
app.post("/api/validate", async (req, res) => {
  try {
    res.json({ url: await inspectWebsite(value(req.body.url, 1, 2048)) });
  } catch {
    res
      .status(400)
      .json({
        error: "Enter a reachable public HTTPS website that serves HTML.",
      });
  }
});
app.post("/api/jobs", async (req, res) => {
  try {
    const { name, packageId, url } = req.body;
    value(name, 1, 50);
    if (
      !/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*){1,}$/.test(value(packageId, 3, 150))
    )
      throw Error();
    const websiteUrl = await inspectWebsite(url);
    const images = {};
    for (const key of ["icon", "splash"])
      if (req.body[key]) {
        const s = value(req.body[key], 1, 2800000);
        const bytes = Buffer.from(s, "base64");
        if (
          bytes.length > 2097152 ||
          bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
        )
          throw Error();
        const im = sharp(bytes, { limitInputPixels: 4000000 });
        if ((await im.metadata()).pages > 1) throw Error();
        images[key] = (
          await im
            .resize({
              width: 1200,
              height: 1200,
              fit: "inside",
              withoutEnlargement: true,
            })
            .png()
            .toBuffer()
        ).toString("base64");
      }
    if (
      db.prepare("SELECT count(*) n FROM jobs WHERE expires>?").get(Date.now())
        .n >= 50
    )
      return res
        .status(429)
        .json({ error: "Build capacity reached. Try later." });
    const id = randomUUID(),
      token = randomBytes(32).toString("hex");
    db.prepare("INSERT INTO jobs VALUES(?,?,?,?,?,?,0)").run(
      id,
      hash(token),
      packageId,
      JSON.stringify({ name, packageId, websiteUrl, images }),
      "Request received",
      Date.now() + 86400000,
    );
    res.status(202).json({ id, token });
  } catch (e) {
    res
      .status(400)
      .json({
        error: String(e.message).includes("UNIQUE")
          ? "This package ID is reserved. Choose another."
          : "Check the HTTPS website, app name, package ID and PNG images.",
      });
  }
});
app.get(["/api/jobs/:id", "/api/jobs/:id/download"], (req, res) => {
  const j = db
    .prepare("SELECT * FROM jobs WHERE id=? AND token=? AND expires>?")
    .get(req.params.id, hash(req.get("Authorization") || ""), Date.now());
  if (!j) return res.sendStatus(404);
  if (req.path.endsWith("/download"))
    return j.state === "Ready to download"
      ? res.download(join(root, j.id + ".apk"), j.package + ".apk")
      : res.sendStatus(409);
  res.json({
    state: j.state,
    size: j.size,
    packageId: j.package,
    name: JSON.parse(j.details).name,
  });
});
app.post("/api/enquiries", async (req, res) => {
  try {
    const b = req.body,
      fields = {
        name: value(b.name, 1, 100),
        email: value(b.email, 3, 254),
        phone: value(b.phone, 6, 35),
        idea: value(b.idea, 10, 5000),
        website: b.website ? normalizeWebsite(b.website) : "",
        notes: value(b.notes || "", 0, 2000),
      };
    if (
      !/^\S+@\S+\.\S+$/.test(fields.email) ||
      !/^\+?[\d ()-]{6,35}$/.test(fields.phone)
    )
      throw Error();
    const dest = process.env.ENQUIRY_ENDPOINT;
    if (!dest || new URL(dest).protocol !== "https:")
      return res
        .status(503)
        .json({ error: "Enquiry delivery is awaiting configuration." });
    const r = await fetch(dest, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        "Content-Type": "application/json",
        ...(process.env.ENQUIRY_TOKEN
          ? { Authorization: "Bearer " + process.env.ENQUIRY_TOKEN }
          : {}),
      },
      body: JSON.stringify({
        ...fields,
        recipient: process.env.ENQUIRY_RECIPIENT,
      }),
    });
    if (!r.ok) throw Error();
    res.json({ sent: true });
  } catch {
    res
      .status(400)
      .json({
        error: "Check your contact details or try sending again later.",
      });
  }
});
app.use((err, req, res, next) =>
  res.status(400).json({ error: "Invalid or oversized request." }),
);
app.listen(Number(process.env.PORT || 4010), "127.0.0.1");
