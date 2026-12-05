import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readConfig } from "../apps/api/src/config.js";
import { createApi } from "../apps/api/src/app.js";
import { openFirebase } from "../apps/api/src/firebase.js";
import { initFirebase } from "../apps/web/src/lib/firebase.js";

test("local mode starts without cloud credentials", async () => {
  assert.equal(await openFirebase(readConfig({})), null);
  assert.equal(initFirebase({}), null);
});
test("incomplete or invalid settings fail early", () => {
  for (const env of [
    { PORT: "0" },
    { WEB_ORIGIN: "*" },
    { FIREBASE_ENABLED: "true" },
    { FIREBASE_ENABLED: "yes" },
  ]) {
    assert.throws(() => readConfig(env));
  }
  assert.throws(
    () => initFirebase({ VITE_FIREBASE_ENABLED: "true" }),
    /incomplete/,
  );
  assert.throws(() => initFirebase({ VITE_FIREBASE_ENABLED: "yes" }), /mode/);
});
test("API health, validation, errors and security headers", async (t) => {
  const config = readConfig({});
  const server = createApi(config, "disabled").listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = "http://127.0.0.1:" + address.port;
  const health = await fetch(base + "/api/health", {
    headers: { origin: config.WEB_ORIGIN },
  });
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), {
    ok: true,
    data: { service: "appdock-api", firebase: "disabled" },
  });
  assert.equal(
    health.headers.get("access-control-allow-origin"),
    config.WEB_ORIGIN,
  );
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.ok(health.headers.get("x-request-id"));
  for (const [path, status, code] of [
    ["/api/health?extra=secret", 400, "INVALID_REQUEST"],
    ["/api/missing", 404, "NOT_FOUND"],
  ] as const) {
    const res = await fetch(base + path);
    assert.equal(res.status, status);
    const body = await res.json();
    assert.equal(body.error.code, code);
    assert.doesNotMatch(JSON.stringify(body), /secret|stack/);
  }
});
