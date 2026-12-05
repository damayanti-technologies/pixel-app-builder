import { publishingRouter } from "./publishing.js";
import { projectsRouter } from "./projects.js";
import { buildRequests } from "./builds.js";
import express from "express";
import { z } from "zod";
import { Timestamp } from "firebase-admin/firestore";
import type { DocumentSnapshot } from "firebase-admin/firestore";
import type { DecodedIdToken } from "firebase-admin/auth";
import type { CustomerActivity, User } from "@appdock/contracts";
import type { openFirebase } from "./firebase.js";

type Services = Awaited<ReturnType<typeof openFirebase>>;
const name = z.string().trim().min(1).max(100);
const create = z
  .object({ fullName: name, acceptedTermsAndPrivacy: z.literal(true) })
  .strict();
const edit = z.object({ fullName: name }).strict();
function date(value: unknown) {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  return typeof value === "string" && Number.isFinite(Date.parse(value))
    ? new Date(value).toISOString()
    : "";
}
function profile(snapshot: DocumentSnapshot): User | null {
  const data = snapshot.data();
  if (!data) return null;
  return {
    uid: snapshot.id,
    fullName: data.fullName,
    email: data.email,
    accountStatus: data.accountStatus,
    createdAt: date(data.createdAt),
    updatedAt: date(data.updatedAt),
  };
}
class AccessDenied extends Error {}
export function customerRouter(services: Services) {
  const router = express.Router();
  router.use(async (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    const token = /^Bearer (\S+)$/i.exec(req.get("Authorization") ?? "")?.[1];
    if (!token) {
      res.status(401).json({
        ok: false,
        error: { code: "UNAUTHORIZED", message: "Please sign in." },
      });
      return;
    }
    if (!services) {
      res.status(503).json({
        ok: false,
        error: {
          code: "UNAVAILABLE",
          message: "Account services are not configured.",
        },
      });
      return;
    }
    try {
      res.locals.identity = await services.auth.verifyIdToken(token, true);
    } catch {
      res.status(401).json({
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Your session could not be verified. Please sign in again.",
        },
      });
      return;
    }
    next();
  });
  if (!services) return router;
  const { database } = services;
  router.use("/publishing", publishingRouter(services));
  router.use("/builds", buildRequests(services));
  router.use("/applications", projectsRouter(services));
  router.use(express.json({ limit: "4kb" }));
  router.all("/profile", async (req, res) => {
    const identity: DecodedIdToken = res.locals.identity;
    const ref = database.collection("users").doc(identity.uid);
    if (!["GET", "PUT", "PATCH"].includes(req.method)) {
      res.sendStatus(405);
      return;
    }
    const existingOrUpdated = await database
      .runTransaction(async (tx) => {
        const current = await tx.get(ref);
        if (current.exists && current.get("accountStatus") !== "active")
          throw new AccessDenied();
        if (req.method === "GET") return profile(current);
        const now = Timestamp.now();
        if (req.method === "PUT") {
          const input = create.parse(req.body);
          if (current.exists) return profile(current);
          if (!identity.email) throw new AccessDenied();
          const data = {
            uid: identity.uid,
            fullName: input.fullName,
            email: identity.email,
            accountStatus: "active" as const,
            createdAt: now,
            updatedAt: now,
            termsAcceptedAt: now,
          };
          tx.create(ref, data);
          return {
            uid: data.uid,
            fullName: data.fullName,
            email: data.email,
            accountStatus: data.accountStatus,
            createdAt: date(now),
            updatedAt: date(now),
          };
        }
        const { fullName } = edit.parse(req.body);
        if (!current.exists) throw new AccessDenied();
        tx.update(ref, { fullName, updatedAt: now });
        return { ...profile(current), fullName, updatedAt: date(now) };
      })
      .catch((error) => {
        if (error instanceof AccessDenied) {
          res.status(403).json({
            ok: false,
            error: {
              code: "FORBIDDEN",
              message: "Your account cannot access this resource.",
            },
          });
          return;
        }
        throw error;
      });
    if (!res.headersSent) res.json({ ok: true, data: existingOrUpdated });
  });
  router.get("/activity", async (_req, res) => {
    const uid = res.locals.identity.uid;
    const owner = await database.collection("users").doc(uid).get();
    if (owner.get("accountStatus") !== "active") {
      res.status(403).json({
        ok: false,
        error: {
          code: "FORBIDDEN",
          message: "An active customer profile is required.",
        },
      });
      return;
    }
    const projects = await database
      .collection("applications")
      .where("ownerId", "==", uid)
      .get();
    const applications = projects.docs
      .map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          name: String(d.name || "Untitled draft"),
          hasIcon: !!d.iconPath,
          packageId: d.packageId || "",
          websiteUrl: String(d.websiteUrl),
          status: String(d.status ?? d.buildStatus ?? "unbuilt"),
          archived: d.status === "archived",
          createdAt: date(d.createdAt),
          updatedAt: date(d.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const names = new Map(applications.map((p) => [p.id, p.name]));
    const builds: CustomerActivity["builds"] = [];
    for (let start = 0; start < applications.length; start += 30) {
      const batch = applications.slice(start, start + 30).map((p) => p.id);
      const records = await database
        .collection("builds")
        .where("applicationId", "in", batch)
        .get();
      for (const record of records.docs) {
        const d = record.data();
        if (d.ownerId && d.ownerId !== uid) continue;
        builds.push({
          id: record.id,
          applicationId: d.applicationId,
          error: d.error || undefined,
          applicationName: d.applicationName ?? names.get(d.applicationId)!,
          downloadable:
            d.status === "completed" && d.expiresAt?.toMillis() > Date.now(),
          managed: !!d.ownerId && d.ownerId === uid,
          type: String(d.type),
          qaStatus: d.qaStatus ?? "Not Started",
          status: String(d.status),
          createdAt: date(d.createdAt),
        });
      }
    }
    builds.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({
      ok: true,
      data: { applications, builds } satisfies CustomerActivity,
    });
  });
  return router;
}
