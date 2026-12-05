import express, { type ErrorRequestHandler } from "express";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import type { DocumentData, Transaction } from "firebase-admin/firestore";
import {
  assetLimits as L,
  initialDraft,
  checklist,
  draftSchema,
  qaIssues,
  slotSchema,
  type Assets,
  type Slot,
  type BuildCard,
  type PublishingView,
  type ReleaseEvidence,
} from "@appdock/contracts/publishing";
import type { openFirebase } from "./firebase.js";
type Services = NonNullable<Awaited<ReturnType<typeof openFirebase>>>;
class Issue extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function validateGraphic(bytes: Buffer, slot: Slot) {
  const icon = slot === "icon",
    feature = slot === "feature";
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.length > (icon ? L.iconBytes : L.otherBytes)
  )
    throw new Issue(
      400,
      icon
        ? "Use a PNG icon up to 1 MiB."
        : "AppDock accepts graphics up to 8 MiB.",
    );
  try {
    const image = sharp(bytes, {
        limitInputPixels: L.screenMax ** 2,
        failOn: "warning",
      }),
      m = await image.metadata();
    if (
      (m.pages ?? 1) !== 1 ||
      !["png", "jpeg"].includes(m.format ?? "") ||
      (m.orientation && m.orientation !== 1)
    )
      throw new Issue(400, "Export a single upright PNG or JPEG image.");
    const w = m.width,
      h = m.height;
    if (!w || !h)
      throw new Issue(400, "The image dimensions could not be read.");
    if (
      icon &&
      (w !== L.icon ||
        h !== L.icon ||
        m.format !== "png" ||
        !m.hasAlpha ||
        m.channels !== 4 ||
        m.depth !== "uchar")
    )
      throw new Issue(400, "Use a 512 × 512, 32-bit RGBA PNG icon.");
    if (
      !icon &&
      m.format === "png" &&
      (m.hasAlpha || m.channels !== 3 || m.depth !== "uchar")
    )
      throw new Issue(
        400,
        "Use a JPEG or 24-bit RGB PNG without an alpha channel.",
      );
    if (feature && (w !== L.featureWidth || h !== L.featureHeight))
      throw new Issue(
        400,
        "The feature graphic must be exactly 1024 × 500 pixels.",
      );
    if (
      !icon &&
      !feature &&
      (Math.min(w, h) < L.screenMin ||
        Math.max(w, h) > L.screenMax ||
        Math.max(w, h) > L.screenRatio * Math.min(w, h))
    )
      throw new Issue(
        400,
        "Use a screenshot with sides from 320 to 3840 px and a longest-to-shortest ratio of at most 2.3.",
      );
    if (icon && (await image.stats()).channels.at(-1)?.max === 0)
      throw new Issue(400, "The icon must contain visible pixels.");
    // Decode all bytes and strip metadata, retaining the original dimensions.
    const output = await (
      m.format === "jpeg"
        ? image.jpeg({ quality: 95 })
        : image.png({ compressionLevel: 9 })
    ).toBuffer();
    if (output.length > (icon ? L.iconBytes : L.otherBytes))
      throw new Issue(400, "Export a smaller image at the same dimensions.");
    return {
      output,
      width: w,
      height: h,
      bytes: output.length,
      mime: m.format === "jpeg" ? "image/jpeg" : "image/png",
    };
  } catch (e) {
    if (e instanceof Issue) throw e;
    throw new Issue(
      400,
      "This image could not be decoded. Export a valid PNG or JPEG.",
    );
  }
}
export function publishingRouter(s: Services) {
  const r = express.Router(),
    db = s.database;
  const refs = (id: string) => ({
    app: db.collection("applications").doc(id),
    prep: db.collection("publishing").doc(id),
  });
  const prefix = (uid: string, id: string) =>
    `customers/${uid}/applications/${id}/`;
  async function state(id: string, uid: string, tx?: Transaction) {
    const { app, prep } = refs(id);
    const [a, p] = tx ? await tx.getAll(app, prep) : await db.getAll(app, prep);
    const project = a.data(),
      data = p.data() ?? {};
    if (
      !project ||
      project.ownerId !== uid ||
      project.status === "Deleting" ||
      (p.exists && data.ownerId !== uid)
    )
      throw new Issue(404, "Application not found.");
    return {
      project,
      data,
      revision: Number(data.revision ?? 0),
      draft: draftSchema.parse(
        data.draft ?? initialDraft(project.name, project.websiteUrl),
      ),
      assets: (data.assets ?? {}) as Assets,
    };
  }
  type State = Awaited<ReturnType<typeof state>>;
  function assetPath(uid: string, id: string, key: string) {
    if (!/^[0-9a-f-]{36}$/.test(key))
      throw new Issue(409, "Store asset reference is invalid.");
    return prefix(uid, id) + "publishing/" + key;
  }
  function compare(st: State, rev: number) {
    if (st.revision !== rev)
      throw new Issue(
        409,
        "This preparation changed. Reload it before saving.",
      );
  }
  async function view(id: string, uid: string, st: State, tx?: Transaction) {
    const query = db
      .collection("builds")
      .where("applicationId", "==", id)
      .select(
        "ownerId",
        "type",
        "version",
        "status",
        "configuration.packageId",
        "revision",
        "outputPath",
        "expiresAt",
        "size",
        "sha256",
        "certificate",
        "qaStatus",
        "qaResults",
        "qaTestedAt",
      );
    const records = (tx ? await tx.get(query) : await query.get()).docs
      .filter((x) => x.get("ownerId") === uid)
      .sort((a, b) => (b.get("version") ?? 0) - (a.get("version") ?? 0));
    const release: ReleaseEvidence = {
      apk: null,
      aab: null,
      issues: [],
      warnings: [],
    };
    let stamp = "";
    for (const type of ["apk", "aab"] as const) {
      const snap = records.find((x) => x.get("type") === type);
      if (!snap) continue;
      const b = snap.data();
      const card: BuildCard = {
        id: snap.id,
        type,
        version: b.version ?? 0,
        status: b.status,
        qa: b.qaStatus ?? "Not Started",
        packageId: b.configuration?.packageId ?? "",
        downloadable: false,
        issues: [],
      };
      release[type] = card;
      if (type === "apk") continue;
      if (
        st.project.status !== "Configuration Saved" ||
        b.revision !== st.project.revision
      )
        card.issues.push(
          "Build a new AAB from the current saved configuration.",
        );
      if (
        card.packageId !== st.project.packageId ||
        !Number.isSafeInteger(b.version) ||
        b.version < 1
      )
        card.issues.push(
          "The bundle identity or version does not match this application.",
        );
      const allowed = prefix(uid, id) + "builds/" + snap.id + "/";
      const live =
        b.status === "completed" &&
        b.expiresAt?.toMillis() > Date.now() &&
        typeof b.outputPath === "string" &&
        b.outputPath.startsWith(allowed) &&
        /^[0-9a-f-]{36}\.aab$/.test(b.outputPath.slice(allowed.length));
      if (live) {
        try {
          const file = s.bucket.file(b.outputPath);
          const [meta] = await file.getMetadata();
          card.downloadable =
            Number.isSafeInteger(b.size) &&
            b.size >= 256 &&
            b.size <= 32 * 1024 * 1024 &&
            Number(meta.size) === b.size;
          if (
            card.downloadable &&
            ["Passed", "Passed with Warnings"].includes(card.qa)
          ) {
            const hash = createHash("sha256");
            let total = 0;
            for await (const chunk of file.createReadStream()) {
              total += chunk.length;
              if (total > b.size) break;
              hash.update(chunk);
            }
            if (total !== b.size || hash.digest("hex") !== b.sha256) {
              card.downloadable = false;
              card.issues.push(
                "The stored AAB checksum does not match the tested release.",
              );
            }
          }
        } catch {
          card.downloadable = false;
        }
      }
      if (!card.downloadable)
        card.issues.push(
          "Generate a completed, available AAB for secure download.",
        );
      if (
        !/^[a-f0-9]{64}$/.test(b.certificate ?? "") ||
        b.qaResults?.signature !== "Passed" ||
        b.qaResults?.continuity !== "Passed"
      )
        card.issues.push(
          "Verify the release signature and app-specific upload certificate in QA.",
        );
      card.issues.push(...qaIssues(card.qa, b.qaResults ?? {}));
      if (card.qa === "Passed with Warnings")
        release.warnings.push(
          "Read the advisory warnings in the AAB quality report before confirming review.",
        );
      if (!b.qaTestedAt) card.issues.push("Complete a QA run for this bundle.");
      stamp = [
        snap.id,
        b.version,
        b.sha256,
        b.certificate,
        b.qaTestedAt?.toMillis(),
        st.project.revision,
      ].join("/");
      release.issues = card.issues;
    }
    if (!release.aab)
      release.issues.push(
        "Generate an Android App Bundle from your saved configuration.",
      );
    const requirements = checklist(st.draft, st.assets);
    const complete =
      requirements.every((x) => x.done) && release.issues.length === 0;
    if (complete) {
      const exist = await Promise.all(
        Object.values(st.assets).map(async (a) => {
          try {
            const [m] = await s.bucket
              .file(assetPath(uid, id, a!.key))
              .getMetadata();
            return Number(m.size) === a!.bytes;
          } catch {
            return false;
          }
        }),
      );
      if (exist.includes(false))
        release.issues.push(
          "A listing asset is unavailable. Replace it in Store Assets.",
        );
    }
    const eligible = complete && !release.issues.length,
      ready = eligible && st.data.reviewed === stamp;
    const confirmed = st.data.confirmed ?? null;
    const status =
      confirmed &&
      st.data.confirmedAppRevision === st.project.revision &&
      confirmed.buildId === release.aab?.id &&
      st.data.confirmedDraft === st.data.contentRevision
        ? "Published"
        : ready
          ? "Ready for Publishing"
          : eligible
            ? "Ready for Review"
            : st.revision
              ? "Preparation Required"
              : "Not Started";
    const value: PublishingView = {
      applicationId: id,
      name: st.project.name,
      packageId: st.project.packageId,
      revision: st.revision,
      draft: st.draft,
      assets: st.assets,
      requirements,
      release,
      status,
      confirmed,
    };
    return { value, stamp, eligible, ready };
  }
  r.use("/:id", async (req, res, next) => {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(req.params.id))
      throw new Issue(404, "Application not found.");
    const uid = res.locals.identity.uid;
    if (
      (await db.collection("users").doc(uid).get()).get("accountStatus") !==
      "active"
    )
      throw new Issue(403, "An active account is required.");
    res.locals.prep = await state(req.params.id, uid);
    next();
  });
  r.get("/:id", async (req, res) => {
    res.json({
      ok: true,
      data: (
        await view(req.params.id, res.locals.identity.uid, res.locals.prep)
      ).value,
    });
  });
  const rev = z.number().int().nonnegative();
  r.put("/:id", express.json({ limit: "120kb" }), async (req, res) => {
    const { revision, draft } = z
        .object({ revision: rev, draft: draftSchema })
        .strict()
        .parse(req.body),
      id = req.params.id,
      uid = res.locals.identity.uid;
    await db.runTransaction(async (tx) => {
      const st = await state(id, uid, tx);
      compare(st, revision);
      tx.set(
        refs(id).prep,
        {
          ownerId: uid,
          revision: revision + 1,
          contentRevision: revision + 1,
          draft,
          reviewed: null,
        },
        { merge: true },
      );
    });
    res.json({ ok: true, data: { revision: revision + 1 } });
  });
  r.post("/:id/decision", express.json({ limit: "2kb" }), async (req, res) => {
    const { revision, action, buildId } = z
        .object({
          revision: rev,
          action: z.enum(["review", "published"]),
          buildId: z.string().max(128),
        })
        .strict()
        .parse(req.body),
      id = req.params.id,
      uid = res.locals.identity.uid;
    await db.runTransaction(async (tx) => {
      const st = await state(id, uid, tx);
      compare(st, revision);
      const v = await view(id, uid, st, tx);
      const b = v.value.release.aab;
      if (
        !b ||
        b.id !== buildId ||
        !v.eligible ||
        (action === "published" && !v.ready)
      )
        throw new Issue(
          409,
          "This release still has pending requirements or has changed. Refresh its publishing overview.",
        );
      const patch: DocumentData = { reviewed: v.stamp, revision: revision + 1 };
      if (action === "published") {
        patch.confirmed = {
          buildId,
          version: b.version,
          at: new Date().toISOString(),
        };
        patch.confirmedAppRevision = st.project.revision;
        patch.confirmedDraft = st.data.contentRevision;
      }
      tx.update(refs(id).prep, patch);
    });
    res.json({ ok: true, data: null });
  });
  r.get("/:id/assets/:slot", async (req, res) => {
    const slot = slotSchema.parse(req.params.slot) as Slot,
      a: AssetLike | undefined = res.locals.prep.assets[slot];
    if (!a) throw new Issue(404, "Asset not found.");
    const file = s.bucket.file(
      assetPath(res.locals.identity.uid, req.params.id, a.key),
    );
    if (!(await file.exists())[0])
      throw new Issue(404, "Asset no longer available.");
    res.type(a.mime);
    file
      .createReadStream()
      .on("error", () => res.destroy())
      .pipe(res);
  });
  type AssetLike = NonNullable<Assets[Slot]>;
  r.all(
    "/:id/assets/:slot",
    express.raw({
      type: ["image/png", "image/jpeg", "application/octet-stream"],
      limit: L.otherBytes,
    }),
    async (req, res) => {
      if (!["PUT", "DELETE"].includes(req.method))
        throw new Issue(405, "Unsupported asset operation.");
      const id = req.params.id,
        uid = res.locals.identity.uid,
        slot = slotSchema.parse(req.params.slot) as Slot;
      const match = req.get("if-match");
      if (!match || !/^\d+$/.test(match))
        throw new Issue(400, "A preparation revision is required.");
      const revision = Number(match);
      compare(res.locals.prep, revision);
      let added: AssetLike | undefined, old: AssetLike | undefined;
      if (req.method === "PUT") {
        const { output, ...meta } = await validateGraphic(req.body, slot),
          key = randomUUID();
        added = { key, ...meta };
        await s.bucket
          .file(assetPath(uid, id, key))
          .save(output, {
            resumable: false,
            metadata: {
              contentType: meta.mime,
              cacheControl: "private, no-store",
            },
          });
      }
      try {
        await db.runTransaction(async (tx) => {
          const st = await state(id, uid, tx);
          compare(st, revision);
          const assets = { ...st.assets };
          old = assets[slot];
          if (added) assets[slot] = added;
          else delete assets[slot];
          // Replace the asset map so removed slots cannot survive a recursive merge.
          tx.set(refs(id).prep, {
            ...st.data,
            ownerId: uid,
            assets,
            revision: revision + 1,
            contentRevision: revision + 1,
            reviewed: null,
          });
        });
      } catch (e) {
        if (added) {
          const current = await refs(id).prep.get();
          if (current.get("assets")?.[slot]?.key !== added.key)
            await s.bucket
              .file(assetPath(uid, id, added.key))
              .delete({ ignoreNotFound: true });
        }
        throw e;
      }
      if (old)
        await s.bucket
          .file(assetPath(uid, id, old.key))
          .delete({ ignoreNotFound: true });
      res.json({ ok: true, data: { revision: revision + 1 } });
    },
  );
  const errors: ErrorRequestHandler = (err, _req, res, next) => {
    if (err instanceof Issue || err instanceof z.ZodError) {
      res
        .status(err instanceof Issue ? err.status : 400)
        .json({
          ok: false,
          error: {
            code: "PUBLISHING",
            message:
              err instanceof Issue
                ? err.message
                : (err.issues[0]?.message ?? "Invalid preparation."),
          },
        });
      return;
    }
    next(err);
  };
  r.use(errors);
  return r;
}
