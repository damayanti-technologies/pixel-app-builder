import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import type { Config } from "./config.js";

export async function openFirebase(config: Config) {
  if (config.FIREBASE_ENABLED === "false") return null;
  const credential = applicationDefault();
  const emulator =
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||
    process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  if (emulator) {
    const local = [
      process.env.FIREBASE_AUTH_EMULATOR_HOST,
      process.env.FIRESTORE_EMULATOR_HOST,
    ].every((host) => /^127\.0\.0\.1:\d+$/.test(host ?? ""));
    if (
      process.env.NODE_ENV !== "development" ||
      !config.FIREBASE_PROJECT_ID?.startsWith("demo-") ||
      (process.env.FIREBASE_STORAGE_EMULATOR_HOST &&
        !/^127\.0\.0\.1:\d+$/.test(
          process.env.FIREBASE_STORAGE_EMULATOR_HOST,
        )) ||
      !local
    )
      throw new Error("Invalid local emulator configuration.");
  } else await credential.getAccessToken();
  const app = initializeApp({
    credential,
    projectId: config.FIREBASE_PROJECT_ID,
    storageBucket: config.FIREBASE_STORAGE_BUCKET,
  });
  return {
    auth: getAuth(app),
    database: getFirestore(app),
    bucket: getStorage(app).bucket(),
  };
}
