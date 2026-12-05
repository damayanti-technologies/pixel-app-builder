/** Integration check against the local demo emulators and the configured test API. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

const authUrl =
  "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key";
const store =
  "http://127.0.0.1:8180/v1/projects/demo-appdock/databases/(default)/documents";
const api =
  (process.env.APPDOCK_TEST_ORIGIN ?? "http://127.0.0.1:4013") +
  "/api/customer";
if (new URL(api).hostname !== "127.0.0.1")
  throw Error("Use a loopback emulator API.");
async function json(url: string, method = "GET", token = "", data?: unknown) {
  const res = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
  });
  return { status: res.status, body: await res.json() };
}
async function register() {
  const { body, status } = await json(authUrl, "POST", "", {
    email: randomUUID() + "@example.test",
    password: randomUUID(),
    returnSecureToken: true,
  });
  assert.equal(status, 200);
  return { uid: body.localId as string, token: body.idToken as string };
}
test("local emulator customer ownership, field permissions and real record summaries", async () => {
  const a = await register(),
    b = await register();
  assert.equal((await json(api + "/activity")).status, 401);
  assert.equal((await json(api + "/activity", "GET", "invalid")).status, 401);
  const initial = { fullName: "Test Customer", acceptedTermsAndPrivacy: true };
  for (const user of [a, b]) {
    assert.equal(
      (await json(api + "/profile", "PUT", user.token, initial)).body.data.uid,
      user.uid,
    );
    assert.equal(
      (
        await json(api + "/profile", "PUT", user.token, {
          ...initial,
          fullName: "Duplicate",
        })
      ).body.data.fullName,
      initial.fullName,
    );
  }
  assert.equal(
    (
      await json(api + "/profile", "PATCH", b.token, {
        uid: a.uid,
        fullName: "Other user",
      })
    ).status,
    400,
  );
  assert.equal(
    (await json(store + "/users/" + a.uid, "GET", a.token)).status,
    200,
  );
  assert.equal(
    (await json(store + "/users/" + a.uid, "GET", b.token)).status,
    403,
  );
  assert.equal(
    (
      await json(
        store + "/users/" + a.uid + "?updateMask.fieldPaths=accountStatus",
        "PATCH",
        a.token,
        { fields: { accountStatus: { stringValue: "disabled" } } },
      )
    ).status,
    403,
  );
  const project = randomUUID(),
    build = randomUUID(),
    now = new Date().toISOString();
  // The emulator recognizes the owner token for fixture setup only.
  assert.equal(
    (
      await json(store + "/applications/" + project, "PATCH", "owner", {
        fields: {
          ownerId: { stringValue: a.uid },
          name: { stringValue: "Test Project" },
          websiteUrl: { stringValue: "https://example.test" },
          createdAt: { timestampValue: now },
          updatedAt: { timestampValue: now },
        },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await json(store + "/builds/" + build, "PATCH", "owner", {
        fields: {
          applicationId: { stringValue: project },
          type: { stringValue: "apk" },
          status: { stringValue: "succeeded" },
          createdAt: { timestampValue: now },
        },
      })
    ).status,
    200,
  );
  const owned = (await json(api + "/activity", "GET", a.token)).body.data;
  assert.equal(owned.applications[0].id, project);
  assert.equal(owned.builds[0].id, build);
  assert.deepEqual(
    (await json(api + "/activity?uid=" + a.uid, "GET", b.token)).body.data,
    { applications: [], builds: [] },
  );
  assert.equal(
    (await json(store + "/applications/" + project, "GET", b.token)).status,
    403,
  );
  assert.equal(
    (
      await json(
        store + "/users/" + a.uid + "?updateMask.fieldPaths=accountStatus",
        "PATCH",
        "owner",
        { fields: { accountStatus: { stringValue: "disabled" } } },
      )
    ).status,
    200,
  );
  assert.equal((await json(api + "/activity", "GET", a.token)).status, 403);
});
