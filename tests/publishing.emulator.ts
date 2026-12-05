import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { checks } from "@appdock/contracts/quality";
import {
  attestations,
  privacyPrompts,
  initialDraft,
} from "@appdock/contracts/publishing";

test("publishing ownership, progress, files and release transitions on isolated emulator records", async () => {
  for (const key of [
    "FIREBASE_AUTH_EMULATOR_HOST",
    "FIRESTORE_EMULATOR_HOST",
    "FIREBASE_STORAGE_EMULATOR_HOST",
  ])
    assert.match(process.env[key] ?? "", /^127\.0\.0\.1:\d+$/);
  const origin = process.env.APPDOCK_TEST_ORIGIN!;
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  const base = origin + "/api/customer/",
    app = initializeApp({
      projectId: "demo-appdock",
      storageBucket: "demo-appdock.appspot.com",
    }),
    db = getFirestore(app),
    bucket = getStorage(app).bucket();
  async function account() {
    const r = await fetch(
      "http://" +
        process.env.FIREBASE_AUTH_EMULATOR_HOST +
        "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo",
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
    const { idToken, localId } = await r.json();
    assert.equal(r.status, 200);
    const res = await fetch(base + "profile", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + idToken,
      },
      body: JSON.stringify({
        fullName: "Publishing Test",
        acceptedTermsAndPrivacy: true,
      }),
    });
    assert.equal(res.status, 200);
    return { token: idToken, uid: localId };
  }
  const a = await account(),
    b = await account(),
    id = randomUUID(),
    buildId = randomUUID();
  const call = (suffix = "", method = "GET", body?: object, token = a.token) =>
    fetch(base + "publishing/" + id + suffix, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: body && JSON.stringify(body),
    });
  const get = async () => {
    const r = await call();
    assert.equal(r.status, 200);
    return (await r.json()).data;
  };
  const cfg = {
    ownerId: a.uid,
    revision: 1,
    name: "Publishing fixture",
    packageId: "io.appdock.fixture",
    status: "Configuration Saved",
  };
  const record = db.collection("applications").doc(id),
    build = db.collection("builds").doc(buildId);
  await record.set(cfg);
  assert.equal((await call("", "GET", undefined, b.token)).status, 404);
  assert.equal((await get()).status, "Not Started");
  const d = initialDraft("Fixture", "https://example.org");
  d.short = "For test use";
  d.full = "Full listing.";
  d.category = "Education";
  d.email = "test@example.org";
  d.policyUrl = "https://example.org/privacy";
  d.access = "open";
  d.tablet = "unneeded";
  for (const key of Object.keys(privacyPrompts) as (keyof typeof d.privacy)[])
    d.privacy[key] = "Test response for " + key;
  for (const key of Object.keys(attestations) as (keyof typeof d.manual)[])
    d.manual[key] = true;
  assert.equal(
    (
      await call("", "PUT", {
        revision: 0,
        draft: { ...d, title: "x".repeat(31) },
      })
    ).status,
    400,
  );
  assert.equal((await call("", "PUT", { revision: 0, draft: d })).status, 200);
  assert.equal((await call("", "PUT", { revision: 0, draft: d })).status, 409);
  assert.deepEqual((await get()).draft, d);
  let rev = 1;
  async function asset(slot: string, method: string, bytes?: Buffer) {
    return fetch(base + "publishing/" + id + "/assets/" + slot, {
      method,
      headers: {
        "Content-Type": "image/png",
        "If-Match": String(rev),
        Authorization: "Bearer " + a.token,
      },
      body: bytes ? new Uint8Array(bytes) : undefined,
    });
  }
  const image = (w: number, h: number, alpha = false) =>
    sharp({
      create: {
        width: w,
        height: h,
        channels: alpha ? 4 : 3,
        background: "#776699",
      },
    })
      .png()
      .toBuffer();
  assert.equal((await asset("icon", "PUT", await image(300, 300))).status, 400);
  for (const [slot, w, h, alpha] of [
    ["icon", 512, 512, true],
    ["feature", 1024, 500, false],
    ["phone-1", 600, 1000, false],
    ["phone-2", 600, 1000, false],
    ["phone-2", 600, 1000, false],
  ] as const) {
    assert.equal(
      (await asset(slot, "PUT", await image(w, h, alpha))).status,
      200,
    );
    rev++;
  }
  assert.equal(
    (await call("/assets/icon")).headers.get("content-type")?.split(";")[0],
    "image/png",
  );
  assert.equal(
    (await call("/assets/icon", "GET", undefined, b.token)).status,
    404,
  );
  assert.equal((await asset("phone-2", "DELETE")).status, 200);
  rev++;
  assert.equal((await call("/assets/phone-2")).status, 404);
  assert.equal(
    (await asset("phone-2", "PUT", await image(500, 850))).status,
    200,
  );
  rev++;
  // This record uses synthetic QA observations. It exercises state transitions only.
  const bytes = await readFile(process.env.APPDOCK_TEST_AAB!),
    key =
      "customers/" +
      a.uid +
      "/applications/" +
      id +
      "/builds/" +
      buildId +
      "/" +
      randomUUID() +
      ".aab",
    file = bucket.file(key);
  await file.save(bytes, { resumable: false });
  const results = Object.fromEntries(
    Object.keys(checks).map((k) => [k, "Passed"]),
  );
  await build.set({
    ownerId: a.uid,
    applicationId: id,
    type: "aab",
    version: 1,
    status: "completed",
    configuration: { packageId: cfg.packageId },
    revision: 1,
    outputPath: key,
    expiresAt: Timestamp.fromMillis(Date.now() + 3600000),
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    certificate: "a".repeat(64),
    qaStatus: "Failed",
    qaTestedAt: Timestamp.now(),
    qaResults: { ...results, website: "Failed" },
  });
  const decision = (action: string) =>
    call("/decision", "POST", { revision: rev, buildId, action });
  assert.equal((await decision("review")).status, 409);
  assert.equal((await get()).release.aab.downloadable, true);
  await build.update({ qaStatus: "Passed", qaResults: results });
  assert.equal((await get()).status, "Ready for Review");
  assert.equal((await decision("published")).status, 409);
  assert.equal((await decision("review")).status, 200);
  rev++;
  assert.equal((await get()).status, "Ready for Publishing");
  assert.equal((await decision("published")).status, 200);
  rev++;
  assert.equal((await get()).status, "Published");
  await record.update({ revision: 2 });
  assert.equal((await get()).status, "Preparation Required");
  await file.save(Buffer.alloc(bytes.length));
  assert.equal((await get()).release.aab.downloadable, false);
  await build.update({ expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
  assert.equal((await get()).release.aab.downloadable, false);
  await bucket.deleteFiles({
    prefix: "customers/" + a.uid + "/applications/" + id + "/",
  });
  await Promise.all([
    record.delete(),
    build.delete(),
    db.collection("publishing").doc(id).delete(),
  ]);
});
