import {
  deviceReviewSchema,
  deviceCases,
  type DeviceReview,
} from "@appdock/contracts/quality";
import express from "express";
import { randomUUID } from "node:crypto";
import {
  Timestamp,
  type DocumentData,
  type Transaction,
  type DocumentReference,
} from "firebase-admin/firestore";
import { z } from "zod";
import {
  qualityStatus,
  type Results,
  type QualityReport,
} from "@appdock/contracts/quality";
import { configSchema } from "@appdock/contracts/settings";
import { websiteQuality } from "./website.js";
import type { openFirebase } from "./firebase.js";

type Services = NonNullable<Awaited<ReturnType<typeof openFirebase>>>;
const ttl = 4 * 60000;
export function report(b: DocumentData): QualityReport {
  return {
    status: b.qaStatus ?? "Not Started",
    testedAt: b.qaTestedAt?.toDate().toISOString() ?? null,
    results: b.qaResults ?? {},
    reason: b.qaReason ?? undefined,
    preflight: b.sitePreflight?.connection,
    deviceReview: b.qaDeviceReview ?? undefined,
  };
}
export function enqueue(s: Services, tx: Transaction, ref: DocumentReference) {
  tx.set(s.database.collection("qualityQueue").doc(ref.id), {
    dueAt: Timestamp.now(),
    queuedAt: Timestamp.now(),
  });
  tx.update(ref, {
    qaStatus: "Queued",
    qaResults: {},
    qaReason: null,
    qaDeviceReview: null,
    qaTestedAt: null,
    qaRequestedAt: Timestamp.now(),
  });
}
function record(
  s: Services,
  tx: Transaction,
  ref: DocumentReference,
  b: DocumentData,
  results: Results,
  reason: string | null,
  deviceReview: DeviceReview | null = null,
) {
  const testedAt = Timestamp.now(),
    checked = qualityStatus(results),
    status = reason && checked !== "Failed" ? "Partially Tested" : checked;
  const data = {
    buildId: ref.id,
    ownerId: b.ownerId,
    applicationId: b.applicationId,
    type: b.type,
    sha256: b.sha256 ?? null,
    testedAt,
    deviceReview,
    results,
    status,
    reason,
  };
  tx.create(s.database.collection("qualityRuns").doc(), data);
  tx.update(ref, {
    qaStatus: status,
    qaDeviceReview: deviceReview,
    qaResults: results,
    qaTestedAt: testedAt,
    qaReason: reason,
  });
  tx.delete(s.database.collection("qualityQueue").doc(ref.id));
}
export function retest(s: Services): express.RequestHandler {
  return async (req, res) => {
    if (process.env.BUILDS_ENABLED !== "true") {
      res.sendStatus(503);
      return;
    }
    const ref = s.database.collection("builds").doc(String(req.params.id));
    const code = await s.database.runTransaction(async (tx) => {
      const b = (await tx.get(ref)).data();
      if (!b || b.ownerId !== res.locals.identity.uid) return 404;
      if (
        b.status !== "completed" ||
        !b.outputPath ||
        !(b.expiresAt?.toMillis() > Date.now())
      )
        return 410;
      if (["Queued", "Testing"].includes(b.qaStatus)) return 409;
      if (b.qaRequestedAt?.toMillis() > Date.now() - 60000) return 429;
      enqueue(s, tx, ref);
      return 202;
    });
    if (code !== 202) {
      res.status(code).json({
        ok: false,
        error: {
          code: "QA_RETEST",
          message:
            code === 429
              ? "Wait one minute before retesting."
              : code === 410
                ? "The signed artifact is unavailable. Request a new build."
                : "A quality test is already active or unavailable.",
        },
      });
      return;
    }
    res.status(202).json({ ok: true, data: null });
  };
}
const outcome = z.enum(["Passed", "Failed", "Warning", "Not Tested"]);
const workerIds = [
  "archive",
  "metadata",
  "embedded",
  "artwork",
  "signature",
  "continuity",
  "manifest",
  "contents",
  "webview",
  "launch",
] as const;
const workerResults = z.partialRecord(z.enum(workerIds), outcome);
export function qualityWorker(s: Services) {
  const r = express.Router(),
    db = s.database,
    queue = db.collection("qualityQueue");
  r.post("/claim", async (_req, res) => {
    const job = await db.runTransaction(async (tx) => {
      const item = (
        await tx.get(
          queue.where("dueAt", "<=", Timestamp.now()).orderBy("dueAt").limit(1),
        )
      ).docs[0];
      if (!item) return null;
      const ref = db.collection("builds").doc(item.id),
        b = (await tx.get(ref)).data();
      if (!b || b.status !== "completed") {
        tx.delete(item.ref);
        return null;
      }
      if (
        item.get("lease") ||
        Date.now() - item.get("queuedAt").toMillis() > 3600000 ||
        b.expiresAt.toMillis() <= Date.now()
      ) {
        record(
          s,
          tx,
          ref,
          b,
          { compile: "Passed" },
          "The test deadline or artifact retention period expired. Retest an available artifact.",
        );
        return null;
      }
      const lease = randomUUID();
      tx.update(item.ref, {
        lease,
        dueAt: Timestamp.fromMillis(Date.now() + ttl),
      });
      tx.update(ref, { qaStatus: "Testing" });
      return {
        id: ref.id,
        lease,
        type: b.type,
        configuration: b.configuration,
        sha256: b.sha256,
        size: b.size,
        version: b.version,
        certificate: b.certificate ?? null,
      };
    });
    res.json({ ok: true, data: job });
  });
  async function leaseData(tx: Transaction, id: string, lease: string) {
    const ref = db.collection("builds").doc(id);
    const [q, b] = await tx.getAll(queue.doc(id), ref);
    if (
      !lease ||
      !q.exists ||
      !b.exists ||
      q.get("lease") !== lease ||
      q.get("dueAt").toMillis() <= Date.now()
    )
      return null;
    return { ref, b: b.data()! };
  }
  r.use("/:id", async (req, res, next) => {
    if (!/^[A-Za-z0-9]{20}$/.test(req.params.id)) {
      res.sendStatus(404);
      return;
    }
    const data = await db.runTransaction((tx) =>
      leaseData(tx, req.params.id, req.get("x-build-lease") ?? ""),
    );
    if (!data) {
      res.sendStatus(409);
      return;
    }
    res.locals.job = data.b;
    next();
  });
  r.get("/:id/artifact", async (_req, res) => {
    const b = res.locals.job;
    if (b.expiresAt.toMillis() <= Date.now()) {
      res.sendStatus(410);
      return;
    }
    const file = s.bucket.file(b.outputPath);
    const [meta] = await file.getMetadata();
    if (Number(meta.size) !== b.size || b.size > 32 * 1024 * 1024) {
      res.sendStatus(409);
      return;
    }
    file
      .createReadStream()
      .on("error", () => res.destroy())
      .pipe(res.type("application/octet-stream"));
  });
  r.post("/:id/result", async (req, res) => {
    const data = z
      .object({
        results: workerResults,
        interrupted: z.boolean(),
        deviceReview: deviceReviewSchema.optional(),
      })
      .strict()
      .parse(req.body);
    const b = res.locals.job,
      valid = configSchema.safeParse(b.configuration);
    const site = valid.success
      ? await websiteQuality(valid.data.websiteUrl)
      : { connection: "Failed" as const };
    const results: Results = {
      ...data.results,
      ...site,
      compile: "Passed",
      config:
        valid.success && b.configuration.websiteUrl.startsWith("https:")
          ? "Passed"
          : "Failed",
    };
    const review = data.deviceReview;
    if (review) {
      if (
        review.buildId !== req.params.id ||
        review.sha256 !== b.sha256 ||
        Date.parse(review.testedAt) < b.finishedAt.toMillis() ||
        results.archive !== "Passed" ||
        results.signature !== "Passed"
      ) {
        res.sendStatus(409);
        return;
      }
      for (const id of deviceCases) {
        if (review.observations[id] && results[id] !== "Failed")
          results[id] = review.observations[id];
      }
    }
    const saved = await db.runTransaction(async (tx) => {
      const current = await leaseData(
        tx,
        req.params.id,
        req.get("x-build-lease") ?? "",
      );
      if (!current) return false;
      // A reservation might change after the immutable build; use the recorded build-time result.
      if (!b.packageChecked && results.config === "Passed")
        results.config = "Not Tested";
      record(
        s,
        tx,
        current.ref,
        current.b,
        results,
        data.interrupted
          ? "Artifact inspection was interrupted. Check worker availability and retest."
          : null,
        review ?? null,
      );
      return true;
    });
    if (!saved) {
      res.sendStatus(409);
      return;
    }
    res.json({ ok: true, data: null });
  });
  return r;
}
