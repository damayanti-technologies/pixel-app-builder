import { enqueue, qualityWorker, report, retest } from "./quality.js";
import { websiteQuality } from "./website.js";
import express from "express";
import type { ErrorRequestHandler } from "express";
import { randomUUID, createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { Timestamp, FieldValue } from "firebase-admin/firestore";
import type {
  Transaction,
  DocumentReference,
  DocumentData,
} from "firebase-admin/firestore";
import { z } from "zod";
import { configSchema } from "@appdock/contracts/settings";
import type { openFirebase } from "./firebase.js";

type Services = NonNullable<Awaited<ReturnType<typeof openFirebase>>>;
const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const active = ["queued", "preparing", "building", "signing"];
const hour = 3600000,
  retention = 7 * 24 * hour,
  leaseMs = 90000;
const now = () => Timestamp.now();
const time = (t: Timestamp | undefined) => t?.toDate().toISOString() ?? null;
const hash = (s: string) => createHash("sha256").update(s).digest();
const matches = (a: string, b: string) => timingSafeEqual(hash(a), hash(b));
class Fault extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const errors: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof Fault || err instanceof z.ZodError) {
    res.status(err instanceof Fault ? err.status : 400).json({
      ok: false,
      error: {
        code: "BUILD_REQUEST",
        message: err instanceof Fault ? err.message : "Invalid build request.",
      },
    });
    return;
  }
  next(err);
};
function event(message: string) {
  return { at: Timestamp.now(), message };
}
function info(id: string, b: DocumentData) {
  return {
    id,
    applicationId: b.applicationId,
    applicationName: b.applicationName,
    quality: report(b),
    type: b.type,
    status: b.status,
    createdAt: time(b.createdAt),
    completedAt: time(b.finishedAt),
    version: b.version,
    error: b.error ?? null,
    logs: (b.events ?? []).map((e: { at: Timestamp; message: string }) => ({
      at: time(e.at),
      message: e.message,
    })),
    downloadable:
      b.status === "completed" && b.expiresAt?.toMillis() > Date.now(),
    size: b.size ?? null,
    sha256: b.sha256 ?? null,
    expiresAt: time(b.expiresAt),
  };
}
function completeTx(
  s: Services,
  tx: Transaction,
  ref: DocumentReference,
  b: DocumentData,
  status: string,
  message: string,
  extra: object = {},
) {
  tx.update(ref, {
    status,
    finishedAt: now(),
    events: FieldValue.arrayUnion(event(message)),
    error: status === "failed" ? message : null,
    ...(status === "failed"
      ? {
          qaStatus:
            message === "Invalid application artwork." ||
            message === "Invalid saved configuration." ||
            message === "Gradle build failed." ||
            message === "Signing or validation failed." ||
            Object.values(b.sitePreflight ?? {}).includes("Failed")
              ? "Failed"
              : "Partially Tested",
          qaTestedAt: now(),
          qaReason: message,
          qaResults: {
            ...b.sitePreflight,
            ...(message === "Gradle build failed."
              ? { compile: "Failed" }
              : message === "Invalid application artwork."
                ? { artwork: "Failed" }
                : message === "Invalid saved configuration."
                  ? { config: "Failed" }
                  : {}),
          },
        }
      : {}),
    ...extra,
  });
  tx.delete(s.database.collection("buildQueue").doc(ref.id));
  tx.update(s.database.collection("applications").doc(b.applicationId), {
    activeBuild: null,
    buildStatus: status,
  });
  tx.update(s.database.collection("buildLimits").doc(b.ownerId), {
    activeBuild: null,
  });
}
export function buildRequests(s: Services) {
  const r = express.Router(),
    db = s.database;
  r.use(async (_req, res, next) => {
    if (
      (await db.collection("users").doc(res.locals.identity.uid).get()).get(
        "accountStatus",
      ) !== "active"
    )
      throw new Fault(403, "Active account required.");
    next();
  });
  r.use(express.json({ limit: "2kb" }));
  r.post("/", async (req, res) => {
    if (process.env.BUILDS_ENABLED !== "true")
      throw new Fault(
        503,
        "Build service is not configured on this deployment.",
      );
    const { applicationId, type } = z
      .object({ applicationId: idSchema, type: z.enum(["apk", "aab"]) })
      .strict()
      .parse(req.body);
    const uid = res.locals.identity.uid,
      app = db.collection("applications").doc(applicationId),
      limit = db.collection("buildLimits").doc(uid),
      ref = db.collection("builds").doc();
    await db.runTransaction(async (tx) => {
      const [project, usage] = await tx.getAll(app, limit);
      const d = project.data();
      if (!d || d.ownerId !== uid)
        throw new Fault(404, "Application not found.");
      if (d.activeBuild || usage.get("activeBuild"))
        throw new Fault(
          409,
          "A build is already active. Finish or cancel it first.",
        );
      if (d.status !== "Configuration Saved")
        throw new Fault(
          409,
          "Save the complete configuration before building.",
        );
      const parsed = configSchema.safeParse(d.configuration);
      if (!parsed.success || !parsed.data.websiteUrl.startsWith("https://"))
        throw new Fault(
          400,
          "A valid saved configuration with an HTTPS website is required.",
        );
      if (parsed.data.packageId !== d.packageId)
        throw new Fault(409, "Reopen and save the package identifier.");
      const reservation = await tx.get(
        db.collection("packageIdentifiers").doc(d.packageId),
      );
      if (reservation.get("applicationId") !== applicationId)
        throw new Fault(
          409,
          "Reopen and save the package identifier before building.",
        );
      const since = usage.get("windowStart")?.toMillis() ?? 0,
        same = Date.now() - since < hour,
        count = same ? (usage.get("count") ?? 0) : 0;
      if (count >= 6)
        throw new Fault(
          429,
          "The hourly limit of six build requests has been reached.",
        );
      const assets: Record<string, string> = {};
      for (const slot of ["icon", "splash"]) {
        const path = d[slot + "Path"];
        if (!path) continue;
        const prefix = `customers/${uid}/applications/${app.id}/${slot}/`;
        if (
          typeof path !== "string" ||
          !path.startsWith(prefix) ||
          !/^[-\da-f]{36}\.png$/.test(path.slice(prefix.length))
        )
          throw new Fault(400, "Re-upload the application artwork.");
        assets[slot] = path;
      }
      const version = (d.lastVersionCode ?? 0) + 1;
      if (!Number.isSafeInteger(version) || version > 2100000000)
        throw new Fault(409, "Version code exhausted.");
      tx.create(ref, {
        ownerId: uid,
        applicationId: app.id,
        applicationName: parsed.data.name,
        type,
        version,
        revision: d.revision,
        packageChecked: true,
        configuration: parsed.data,
        assets,
        status: "queued",
        createdAt: now(),
        events: [event("Build queued.")],
      });
      tx.create(db.collection("buildQueue").doc(ref.id), { dueAt: now() });
      tx.set(limit, {
        activeBuild: ref.id,
        count: count + 1,
        windowStart: same ? Timestamp.fromMillis(since) : now(),
      });
      tx.update(app, {
        activeBuild: ref.id,
        buildStatus: "queued",
        lastVersionCode: version,
      });
    });
    res.status(202).json({ ok: true, data: { id: ref.id } });
  });
  r.param("id", (_req, _res, next, id) => {
    if (!idSchema.safeParse(id).success)
      next(new Fault(404, "Build not found."));
    else next();
  });
  r.use("/:id", async (req, res, next) => {
    const ref = db.collection("builds").doc(req.params.id),
      b = (await ref.get()).data();
    if (
      !b ||
      b.ownerId !== res.locals.identity.uid ||
      (await db.collection("applications").doc(b.applicationId).get()).get(
        "ownerId",
      ) !== res.locals.identity.uid
    )
      throw new Fault(404, "Build not found.");
    res.locals.build = b;
    next();
  });
  r.get("/:id", (req, res) => {
    res.json({ ok: true, data: info(req.params.id, res.locals.build) });
  });
  r.post("/:id/qa", retest(s));
  r.post("/:id/cancel", async (req, res) => {
    const ref = db.collection("builds").doc(req.params.id);
    await db.runTransaction(async (tx) => {
      const b = (await tx.get(ref)).data()!;
      if (!active.includes(b.status))
        throw new Fault(409, "Build already finished.");
      completeTx(s, tx, ref, b, "cancelled", "Cancelled by customer.");
    });
    res.json({ ok: true, data: null });
  });
  r.get("/:id/download", async (req, res) => {
    const b = res.locals.build;
    if (!info(req.params.id, b).downloadable)
      throw new Fault(410, "This download is unavailable or expired.");
    const file = s.bucket.file(b.outputPath);
    if (!(await file.exists())[0])
      throw new Fault(410, "Artifact is no longer available.");
    res
      .set("Cache-Control", "private, no-store")
      .attachment(`${b.configuration.packageId}-${b.version}.${b.type}`)
      .type("application/octet-stream")
      .set("Content-Length", String(b.size));
    file
      .createReadStream()
      .on("error", () => res.destroy())
      .pipe(res);
  });
  r.use(errors);
  return r;
}

const failures = [
  "Toolchain unavailable.",
  "Invalid saved configuration.",
  "Website navigation validation failed.",
  "Signing key unavailable.",
  "Invalid application artwork.",
  "Gradle build failed.",
  "Signing or validation failed.",
  "Build timed out.",
  "Artifact storage failed.",
  "Worker interrupted.",
] as const;
export function workerApi(s: Services | null) {
  const r = express.Router();
  if (process.env.BUILDS_ENABLED !== "true") return r;
  const secret = readFileSync(
    process.env.APPDOCK_WORKER_TOKEN_FILE ?? "",
    "utf8",
  ).trim();
  if (secret.length < 32 || !s)
    throw Error("Build service requires Firebase and a worker secret file.");
  if (
    process.env.FIREBASE_AUTH_EMULATOR_HOST &&
    !process.env.FIREBASE_STORAGE_EMULATOR_HOST
  )
    throw Error("Local builds require the Storage emulator.");
  const db = s.database,
    queue = db.collection("buildQueue");
  const guard =
    (credential: string): express.RequestHandler =>
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (!matches(req.get("authorization") ?? "", "Bearer " + credential))
        throw new Fault(401, "Unauthorized.");
      next();
    };
  const qaFile = process.env.APPDOCK_QA_TOKEN_FILE;
  if (qaFile) {
    const qaSecret = readFileSync(qaFile, "utf8").trim();
    if (qaSecret.length < 32 || matches(qaSecret, secret))
      throw Error("Set a separate QA worker credential.");
    r.use(
      "/qa",
      guard(qaSecret),
      express.json({ limit: "4kb" }),
      qualityWorker(s),
    );
  } else
    r.use("/qa", (_req, res) => {
      res.sendStatus(503);
    });
  r.use(guard(secret), express.json({ limit: "1kb" }));
  r.post("/claim", async (_req, res) => {
    // Each poll also removes one expired private output. Repeating deletion is safe.
    const expired = await db
      .collection("buildRetention")
      .where("expiresAt", "<=", now())
      .limit(1)
      .get();
    for (const item of expired.docs) {
      await s.bucket.file(item.get("path")).delete({ ignoreNotFound: true });
      await item.ref.delete();
    }
    const job = await db.runTransaction(async (tx) => {
      const q = (
        await tx.get(
          queue.where("dueAt", "<=", now()).orderBy("dueAt").limit(1),
        )
      ).docs[0];
      if (!q) return null;
      const ref = db.collection("builds").doc(q.id),
        b = (await tx.get(ref)).data();
      if (!b || !active.includes(b.status)) {
        tx.delete(q.ref);
        return null;
      }
      if (b.status !== "queued" || Date.now() - b.createdAt.toMillis() > hour) {
        completeTx(
          s,
          tx,
          ref,
          b,
          "failed",
          "Worker lease or queue deadline expired. Request a new build.",
        );
        return null;
      }
      const lease = randomUUID();
      tx.update(q.ref, {
        lease,
        dueAt: Timestamp.fromMillis(Date.now() + leaseMs),
      });
      tx.update(ref, {
        status: "preparing",
        startedAt: now(),
        events: FieldValue.arrayUnion(event("Preparing Android project.")),
      });
      return {
        id: ref.id,
        lease,
        type: b.type,
        version: b.version,
        configuration: b.configuration,
        slots: Object.keys(b.assets),
        keyId: hash(JSON.stringify([b.ownerId, b.applicationId])).toString(
          "hex",
        ),
      };
    });
    res.json({ ok: true, data: job });
  });
  r.param("id", (_req, _res, next, id) =>
    idSchema.safeParse(id).success
      ? next()
      : next(new Fault(404, "Unknown job.")),
  );
  async function check(tx: Transaction, id: string, lease: string) {
    const q = queue.doc(id),
      ref = db.collection("builds").doc(id);
    const [ticket, snap] = await tx.getAll(q, ref);
    const b = snap.data();
    if (
      !b ||
      !ticket.exists ||
      !matches(ticket.get("lease") ?? "", lease) ||
      ticket.get("dueAt").toMillis() <= Date.now() ||
      Date.now() - (b.startedAt?.toMillis() ?? 0) > 20 * 60000
    )
      throw new Fault(409, "Inactive worker lease.");
    return { q, ref, b };
  }
  r.post("/:id/preflight", async (req, res) => {
    const lease = req.get("x-build-lease") ?? "";
    const { b } = await db.runTransaction((tx) =>
      check(tx, req.params.id, lease),
    );
    if (b.status !== "preparing")
      throw new Fault(409, "Inactive preparation phase.");
    const results = await websiteQuality(b.configuration.websiteUrl);
    await db.runTransaction(async (tx) => {
      const { ref } = await check(tx, req.params.id, lease);
      tx.update(ref, { sitePreflight: results });
    });
    res.json({ ok: true, data: { blocked: results.redirects === "Failed" } });
  });
  r.post("/:id/progress", async (req, res) => {
    const { stage, reason } = z
      .object({
        stage: z.enum(["heartbeat", "building", "signing", "failed"]),
        reason: z.enum(failures).optional(),
      })
      .strict()
      .parse(req.body);
    await db.runTransaction(async (tx) => {
      const { q, ref, b } = await check(
        tx,
        req.params.id,
        req.get("x-build-lease") ?? "",
      );
      if (stage === "failed") {
        completeTx(s, tx, ref, b, "failed", reason ?? "Worker interrupted.");
        return;
      }
      if (stage !== "heartbeat" && stage !== b.status) {
        if (!(
          (stage === "building" && b.status === "preparing") ||
          (stage === "signing" && b.status === "building")
        ))
          throw new Fault(409, "Invalid stage.");
        tx.update(ref, {
          status: stage,
          events: FieldValue.arrayUnion(
            event(
              stage === "building"
                ? "Gradle release build started."
                : "Signing and verifying release.",
            ),
          ),
        });
      }
      tx.update(q, { dueAt: Timestamp.fromMillis(Date.now() + leaseMs) });
    });
    res.json({ ok: true, data: null });
  });
  r.get("/:id/assets/:slot", async (req, res) => {
    const slot = z.enum(["icon", "splash"]).parse(req.params.slot);
    const { b } = await db.runTransaction((tx) =>
      check(tx, req.params.id, req.get("x-build-lease") ?? ""),
    );
    if (!b.assets[slot]) throw new Fault(404, "Missing image.");
    const file = s.bucket.file(b.assets[slot]);
    const [meta] = await file.getMetadata();
    if (Number(meta.size) > 12 * 1024 * 1024)
      throw new Fault(400, "Invalid application artwork.");
    res.type("png").send((await file.download())[0]);
  });
  r.post(
    "/:id/output",
    async (req, res, next) => {
      await db.runTransaction((tx) =>
        check(tx, req.params.id, req.get("x-build-lease") ?? ""),
      );
      next();
    },
    express.raw({ type: "application/octet-stream", limit: "32mb" }),
    async (req, res) => {
      const id = req.params.id,
        lease = req.get("x-build-lease") ?? "",
        buf = req.body;
      if (
        !Buffer.isBuffer(buf) ||
        buf.length < 256 ||
        buf.readUInt32LE(0) !== 0x04034b50
      )
        throw new Fault(400, "Invalid output.");
      const certificate = z
        .string()
        .regex(/^[0-9a-f]{64}$/)
        .optional()
        .parse(req.get("x-signing-certificate"));
      const digest = createHash("sha256").update(buf).digest("hex");
      if (req.get("x-content-sha256") !== digest)
        throw new Fault(400, "Output checksum mismatch.");
      const { b } = await db.runTransaction((tx) => check(tx, id, lease));
      if (b.status !== "signing") throw new Fault(409, "Build is not signing.");
      const path = `customers/${b.ownerId}/applications/${b.applicationId}/builds/${id}/${randomUUID()}.${b.type}`,
        file = s.bucket.file(path),
        expiresAt = Timestamp.fromMillis(Date.now() + retention);
      await file.save(buf, {
        resumable: false,
        metadata: {
          cacheControl: "private, no-store",
          contentType: "application/octet-stream",
        },
      });
      try {
        await db.runTransaction(async (tx) => {
          const { ref, b } = await check(tx, id, lease);
          completeTx(
            s,
            tx,
            ref,
            b,
            "completed",
            "Signed artifact verified and stored.",
            {
              outputPath: path,
              expiresAt,
              size: buf.length,
              sha256: digest,
              certificate: certificate ?? null,
            },
          );
          enqueue(s, tx, ref);
          tx.create(db.collection("buildRetention").doc(id), {
            expiresAt,
            path,
          });
        });
      } catch (err) {
        const current = await db.collection("builds").doc(id).get();
        if (current.get("outputPath") !== path)
          await file.delete({ ignoreNotFound: true });
        throw err;
      }
      res.json({ ok: true, data: null });
    },
  );
  r.use(errors);
  return r;
}
