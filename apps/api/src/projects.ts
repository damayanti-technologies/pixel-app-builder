import express from "express";
import type { ErrorRequestHandler } from "express";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { FieldValue } from "firebase-admin/firestore";
import type { DocumentData, DocumentSnapshot } from "firebase-admin/firestore";
import { z } from "zod";
import {
  configSchema,
  draftSchema,
  defaultConfig,
  websiteSchema,
  type SavedProject,
  type AssetSlot,
} from "@appdock/contracts/settings";
import { inspectWebsite } from "./website.js";
import type { openFirebase } from "./firebase.js";

type Services = NonNullable<Awaited<ReturnType<typeof openFirebase>>>;
const slots = ["icon", "splash"] as const;
const asset = z.union([
  z.enum(["keep", "remove"]),
  z
    .string()
    .max(2800000)
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/),
]);
const input = z
  .object({
    revision: z.number().int().nonnegative(),
    status: z.enum(["Draft", "Configuration Saved"]),
    config: draftSchema,
    assets: z.object({ icon: asset, splash: asset }).strict(),
  })
  .strict();
const idSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
class ProjectError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
function owned(snap: DocumentSnapshot, uid: string) {
  if (!snap.exists || snap.get("ownerId") !== uid)
    throw new ProjectError(404, "Application not found.");
  return snap.data()!;
}
function assetPath(d: DocumentData, slot: AssetSlot) {
  return (slot === "icon" ? d.iconPath : d.splashPath) as
    string | null | undefined;
}
function summary(id: string, d: DocumentData): SavedProject {
  const config = d.configuration ?? {
    ...defaultConfig,
    websiteUrl: d.websiteUrl ?? "",
    name: d.name ?? "",
    packageId: d.packageId ?? "",
    theme: {
      ...defaultConfig.theme,
      primary: d.customization?.themeColor ?? defaultConfig.theme.primary,
    },
    splash: {
      ...defaultConfig.splash,
      background: d.splash?.backgroundColor ?? defaultConfig.splash.background,
    },
  };
  return {
    id,
    config,
    status: d.status ?? "Draft",
    revision: d.revision ?? 0,
    hasIcon: !!d.iconPath,
    hasSplash: !!d.splashPath,
  };
}
export async function cleanPng(encoded: string, slot: AssetSlot) {
  const bytes = Buffer.from(
    encoded.slice("data:image/png;base64,".length),
    "base64",
  );
  if (
    bytes.length > 2097152 ||
    bytes.length < 32 ||
    !bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
    !bytes.subarray(-12).equals(Buffer.from("0000000049454e44ae426082", "hex"))
  )
    throw new ProjectError(400, "Use a valid PNG image of up to 2 MiB.");
  try {
    const image = sharp(bytes, {
      limitInputPixels: 16777216,
      failOn: "warning",
    });
    const meta = await image.metadata();
    if (meta.format !== "png" || (meta.pages ?? 1) !== 1) throw Error();
    if (meta.hasAlpha && (await image.stats()).channels.at(-1)?.max === 0)
      throw new ProjectError(400, "Choose artwork with visible pixels.");
    return await image
      .resize({
        width: slot === "icon" ? 512 : 1536,
        height: slot === "icon" ? 512 : 1536,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
  } catch (error) {
    if (error instanceof ProjectError) throw error;
    throw new ProjectError(
      400,
      "The PNG could not be decoded. Use a static image of up to 16 megapixels.",
    );
  }
}
export function projectsRouter({ database, bucket }: Services) {
  const r = express.Router();
  function requireStorage() {
    if (
      process.env.FIREBASE_AUTH_EMULATOR_HOST &&
      !process.env.FIREBASE_STORAGE_EMULATOR_HOST
    )
      throw new ProjectError(
        503,
        "Start the Storage emulator to access project artwork.",
      );
  }
  r.use(async (_req, res, next) => {
    const user = await database
      .collection("users")
      .doc(res.locals.identity.uid)
      .get();
    if (user.get("accountStatus") !== "active")
      throw new ProjectError(403, "An active account is required.");
    next();
  });
  const inspecting = new Set<string>();
  r.post("/inspect", express.json({ limit: "4kb" }), async (req, res) => {
    const { url } = z.object({ url: websiteSchema }).strict().parse(req.body);
    const uid: string = res.locals.identity.uid;
    if (inspecting.has(uid) || inspecting.size >= 16)
      throw new ProjectError(
        429,
        "An inspection is already running. Try again shortly.",
      );
    inspecting.add(uid);
    try {
      res.json({ ok: true, data: await inspectWebsite(url) });
    } catch {
      throw new ProjectError(
        422,
        "Public metadata could not be retrieved. You can continue with a valid website URL.",
      );
    } finally {
      inspecting.delete(uid);
    }
  });
  r.param("id", (_req, _res, next, id) => {
    if (!idSchema.safeParse(id).success)
      next(new ProjectError(400, "Invalid project identifier."));
    else next();
  });
  const apps = database.collection("applications"),
    claims = database.collection("packageIdentifiers"),
    deleted = database.collection("deletedApplications");
  r.get("/:id", async (req, res) => {
    const d = owned(
      await apps.doc(req.params.id).get(),
      res.locals.identity.uid,
    );
    res.json({ ok: true, data: summary(req.params.id, d) });
  });
  r.get("/:id/assets/:slot", async (req, res) => {
    const { id } = req.params,
      uid = res.locals.identity.uid,
      slot = z.enum(slots).parse(req.params.slot);
    const d = owned(await apps.doc(id).get(), uid),
      path = assetPath(d, slot);
    if (!path?.startsWith(`customers/${uid}/applications/${id}/${slot}/`))
      throw new ProjectError(404, "Asset not found.");
    requireStorage();
    const [bytes] = await bucket.file(path).download();
    res.type("image/png").send(bytes);
  });
  r.put("/:id", express.json({ limit: "6mb" }), async (req, res) => {
    const payload = input.parse(req.body),
      config =
        payload.status === "Draft"
          ? payload.config
          : configSchema.parse(payload.config);
    const uid: string = res.locals.identity.uid,
      id = req.params.id,
      ref = apps.doc(id);
    const check = (snap: DocumentSnapshot) => {
      if (snap.exists) owned(snap, uid);
      if (snap.get("activeBuild"))
        throw new ProjectError(
          409,
          "Finish or cancel the active build before editing.",
        );
      if (
        (snap.get("revision") ?? 0) !== payload.revision ||
        snap.get("status") === "Deleting"
      )
        throw new ProjectError(
          409,
          "The project changed. Reopen it before saving.",
        );
    };
    check(await ref.get());
    const prefix = `customers/${uid}/applications/${id}/`,
      added: Partial<Record<AssetSlot, string>> = {};
    const obsolete: string[] = [];
    try {
      for (const slot of slots) {
        const choice = payload.assets[slot];
        if (choice === "keep" || choice === "remove") continue;
        requireStorage();
        const png = await cleanPng(choice, slot),
          path = prefix + slot + "/" + randomUUID() + ".png";
        added[slot] = path;
        await bucket.file(path).save(png, {
          resumable: false,
          metadata: {
            contentType: "image/png",
            cacheControl: "private, no-store",
          },
        });
      }
      const result = await database.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        check(snap);
        if (!snap.exists && (await tx.get(deleted.doc(id))).exists)
          throw new ProjectError(409, "This application was deleted.");
        const previous = snap.data() ?? {};
        if (config.packageId) {
          const claim = await tx.get(claims.doc(config.packageId));
          const legacy = await tx.get(
            apps.where("packageId", "==", config.packageId).limit(2),
          );
          if (
            (claim.exists && claim.get("applicationId") !== id) ||
            legacy.docs.some((doc) => doc.id !== id)
          )
            throw new ProjectError(
              409,
              "This package identifier is already used by another project.",
            );
        }
        if (previous.packageId && previous.packageId !== config.packageId) {
          const old = await tx.get(claims.doc(previous.packageId));
          if (old.get("applicationId") === id) tx.delete(old.ref);
        }
        if (config.packageId)
          tx.set(claims.doc(config.packageId), { applicationId: id });
        const paths: Record<string, string | null> = {};
        obsolete.length = 0;
        for (const slot of slots) {
          const old = assetPath(previous, slot) ?? null;
          const next =
            added[slot] ?? (payload.assets[slot] === "keep" ? old : null);
          paths[slot + "Path"] = next;
          if (old && old !== next && old.startsWith(prefix)) obsolete.push(old);
        }
        const record = {
          ownerId: uid,
          name: config.name,
          websiteUrl: config.websiteUrl,
          packageId: config.packageId,
          configuration: config,
          ...paths,
          status: payload.status,
          revision: payload.revision + 1,
          updatedAt: FieldValue.serverTimestamp(),
        };
        tx.set(
          ref,
          {
            ...record,
            ...(!snap.exists
              ? {
                  createdAt: FieldValue.serverTimestamp(),
                  buildStatus: "unbuilt",
                }
              : {}),
          },
          { merge: true },
        );
        return summary(id, record);
      });
      await Promise.allSettled(
        obsolete.map((path) =>
          bucket.file(path).delete({ ignoreNotFound: true }),
        ),
      );
      res.json({ ok: true, data: result });
    } catch (error) {
      // A lost commit response can follow a successful write. Preserve referenced assets.
      if (Object.keys(added).length) {
        const actual = await ref.get();
        await Promise.allSettled(
          slots
            .filter(
              (s) => added[s] && added[s] !== assetPath(actual.data() ?? {}, s),
            )
            .map((s) =>
              bucket.file(added[s]!).delete({ ignoreNotFound: true }),
            ),
        );
      }
      throw error;
    }
  });
  r.delete("/:id", express.json({ limit: "1kb" }), async (req, res) => {
    const id = req.params.id,
      uid = res.locals.identity.uid,
      ref = apps.doc(id);
    const { revision } = z
      .object({ revision: z.number().int().nonnegative() })
      .strict()
      .parse(req.body);
    await database.runTransaction(async (tx) => {
      const d = owned(await tx.get(ref), uid);
      if (d.activeBuild)
        throw new ProjectError(
          409,
          "Finish or cancel the active build before deleting.",
        );
      if ((d.revision ?? 0) !== revision)
        throw new ProjectError(
          409,
          "The project changed. Reopen it before deleting.",
        );
      tx.update(ref, { status: "Deleting" });
    });
    requireStorage();
    await bucket.deleteFiles({
      prefix: `customers/${uid}/applications/${id}/`,
      force: true,
    });

    await database.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const d = owned(snap, uid);
      if (d.packageId) {
        const claim = await tx.get(claims.doc(d.packageId));
        if (claim.get("applicationId") === id) tx.delete(claim.ref);
      }
      tx.set(deleted.doc(id), { deletedAt: FieldValue.serverTimestamp() });
      tx.delete(database.collection("publishing").doc(id));
      tx.delete(ref);
    });
    res.json({ ok: true, data: null });
  });
  const errors: ErrorRequestHandler = (err, _req, res, next) => {
    if (err instanceof ProjectError) {
      res.status(err.status).json({
        ok: false,
        error: { code: "PROJECT_REQUEST", message: err.message },
      });
    } else if (err instanceof z.ZodError) {
      res.status(400).json({
        ok: false,
        error: { code: "VALIDATION", message: err.issues[0].message },
      });
    } else next(err);
  };
  r.use(errors);
  return r;
}
