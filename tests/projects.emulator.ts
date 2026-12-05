import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { defaultConfig } from "@appdock/contracts/settings";
const root =
  (process.env.APPDOCK_TEST_ORIGIN ?? "http://127.0.0.1:4013") +
  "/api/customer/";
if (new URL(root).hostname !== "127.0.0.1")
  throw Error("Use a loopback emulator API.");
async function call(
  path: string,
  method: string,
  token: string,
  data?: unknown,
) {
  const res = await fetch(root + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  return { status: res.status, ...(await res.json()) };
}
async function register() {
  const auth = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: randomUUID() + "@example.test",
        password: randomUUID(),
        returnSecureToken: true,
      }),
    },
  );
  const { idToken } = await auth.json();
  assert.equal(
    (
      await call("profile", "PUT", idToken, {
        fullName: "Editor test",
        acceptedTermsAndPrivacy: true,
      })
    ).status,
    200,
  );
  return idToken as string;
}
test("owner-scoped config, reservations, revisions, private images and cleanup", async () => {
  const a = await register(),
    b = await register(),
    id = randomUUID(),
    path = "applications/" + id,
    other = "applications/" + randomUUID(),
    image =
      "data:image/png;base64," +
      (await readFile("apps/web/public/favicon.png")).toString("base64");
  const payload = {
    config: {
      ...defaultConfig,
      websiteUrl: "https://example.com",
      name: "Editor test",
      packageId: "com.example.a" + id.replaceAll("-", ""),
    },
    assets: { icon: image, splash: image },
    status: "Configuration Saved",
    revision: 0,
  };
  const create = await call(path, "PUT", a, payload);
  assert.equal(create.status, 200, JSON.stringify(create));
  assert.ok(create.data.hasIcon && create.data.hasSplash);
  const uid = (await call("profile", "GET", a)).data.uid;
  const prefix = "customers/" + uid + "/applications/" + id + "/";
  const bucketUrl = "http://127.0.0.1:9199/v0/b/demo-appdock.appspot.com/o";
  const list = async () => {
    const r = await fetch(bucketUrl + "?prefix=" + encodeURIComponent(prefix), {
      headers: { Authorization: "Bearer owner" },
    });
    assert.ok(r.ok);
    return (await r.json()).items ?? [];
  };
  const files = await list();
  assert.equal(files.length, 2);
  const direct = await fetch(
    bucketUrl + "/" + encodeURIComponent(files[0].name) + "?alt=media",
    { headers: { Authorization: "Firebase " + b } },
  );
  assert.ok([401, 403].includes(direct.status));
  assert.equal((await call(path, "GET", b)).status, 404);
  assert.equal((await call(path, "PUT", b, payload)).status, 404);
  assert.equal((await call(path, "DELETE", b, { revision: 1 })).status, 404);
  for (const slot of ["icon", "splash"]) {
    for (const [token, status] of [
      [a, 200],
      [b, 404],
    ] as const) {
      const r = await fetch(root + path + "/assets/" + slot, {
        headers: { Authorization: "Bearer " + token },
      });
      assert.equal(r.status, status);
      if (r.ok) assert.equal(r.headers.get("content-type"), "image/png");
    }
  }
  const keep = { ...payload, assets: { icon: "keep", splash: "keep" } };
  assert.equal((await call(other, "PUT", b, keep)).status, 409);
  assert.equal((await call(path, "PUT", a, keep)).status, 409);
  assert.equal(
    (
      await call(path, "PUT", a, {
        ...keep,
        revision: 1,
        assets: { icon: "remove", splash: "keep" },
        config: { ...payload.config, name: "Edited" },
      })
    ).data.hasIcon,
    false,
  );
  assert.equal((await list()).length, 1);
  assert.equal((await call(path, "DELETE", a, { revision: 2 })).status, 200);
  assert.equal((await call(path, "GET", a)).status, 404);
  assert.equal((await list()).length, 0);
  assert.equal((await call(other, "PUT", b, keep)).status, 200);
  assert.equal((await call(other, "DELETE", b, { revision: 1 })).status, 200);
});
