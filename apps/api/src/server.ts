import { readConfig } from "./config.js";
import { createApi } from "./app.js";
import { openFirebase } from "./firebase.js";

async function start() {
  const config = readConfig(process.env);
  const firebase = await openFirebase(config).catch(() => {
    throw new Error(
      "Firebase initialization failed. Check Application Default Credentials, project and bucket settings.",
    );
  });
  const server = createApi(
    config,
    firebase ? "initialized" : "disabled",
    firebase,
  ).listen(config.PORT, () => {
    console.info(JSON.stringify({ event: "listening", port: config.PORT }));
  });
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => server.close());
}
start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
