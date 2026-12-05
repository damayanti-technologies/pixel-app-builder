import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

export function initFirebase(env: ImportMetaEnv) {
  if (
    env.VITE_FIREBASE_ENABLED === undefined ||
    env.VITE_FIREBASE_ENABLED === "false"
  )
    return null;
  if (env.VITE_FIREBASE_ENABLED !== "true")
    throw new Error("Invalid Firebase mode.");
  const config = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    appId: env.VITE_FIREBASE_APP_ID,
  };
  if (Object.values(config).some((value) => !value?.trim()))
    throw new Error("Firebase web configuration is incomplete.");
  const app = initializeApp(config);
  const auth = getAuth(app);
  if (env.DEV && env.VITE_AUTH_EMULATOR_URL) {
    if (
      !config.projectId.startsWith("demo-") ||
      !/^http:\/\/127\.0\.0\.1:\d+$/.test(env.VITE_AUTH_EMULATOR_URL)
    )
      throw new Error("Invalid emulator configuration.");
    connectAuthEmulator(auth, env.VITE_AUTH_EMULATOR_URL, {
      disableWarnings: true,
    });
  }
  return {
    auth,
    database: getFirestore(app),
    storage: getStorage(app),
  };
}
