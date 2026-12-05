// Disposable Firebase emulators only. Run with both background workers stopped.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
const exec = promisify(execFile);
test("owner-scoped QA, actual signed APK inspection, checksum failure and expired lease", async () => {
  const origin = process.env.APPDOCK_TEST_ORIGIN ?? "http://127.0.0.1:4018";
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  for (const key of [
    "FIRESTORE_EMULATOR_HOST",
    "FIREBASE_STORAGE_EMULATOR_HOST",
    "FIREBASE_AUTH_EMULATOR_HOST",
  ])
    assert.match(process.env[key] ?? "", /^127\.0\.0\.1:\d+$/);
  assert.equal(process.env.APPDOCK_WORKER_API, origin + "/api/worker/");
  const file = process.env.APPDOCK_QA_FIXTURE!;
  assert.ok(file, "Set APPDOCK_QA_FIXTURE to an AppDock sample APK.");
  const bytes = await readFile(file),
    cfg = JSON.parse(
      (await exec("unzip", ["-p", file, "assets/app.json"])).stdout,
    );
  const badging = (
    await exec(process.env.ANDROID_HOME + "/build-tools/35.0.0/aapt2", [
      "dump",
      "badging",
      file,
    ])
  ).stdout;
  const version = Number(/versionCode='(\d+)'/.exec(badging)?.[1]);
  assert.ok(version > 0);
  const app = initializeApp({
      projectId: "demo-appdock",
      storageBucket: "demo-appdock.appspot.com",
    }),
    db = getFirestore(app),
    bucket = getStorage(app).bucket();
  const call = (
    route: string,
    token: string,
    method = "GET",
    body?: object,
    lease?: string,
  ) =>
    fetch(origin + "/api/" + route, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        ...(lease ? { "x-build-lease": lease } : {}),
      },
      body: body && JSON.stringify(body),
    });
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
    const a = await r.json();
    assert.ok(
      (
        await call("customer/profile", a.idToken, "PUT", {
          fullName: "Quality test",
          acceptedTermsAndPrivacy: true,
        })
      ).ok,
    );
    return a;
  }
  const [owner, other] = await Promise.all([account(), account()]),
    id = db.collection("builds").doc(),
    project = db.collection("applications").doc(),
    stamp = Timestamp.now(),
    route = "customer/builds/" + id.id;
  const storagePath =
    "customers/" +
    owner.localId +
    "/applications/" +
    project.id +
    "/builds/" +
    id.id +
    "/test.apk";
  const secret = (
    await readFile(process.env.APPDOCK_QA_TOKEN_FILE!, "utf8")
  ).trim();
  const checked = async () =>
    (await (await call(route, owner.idToken)).json()).data;
  const queue = () => call(route + "/qa", owner.idToken, "POST", {});
  const run = () =>
    exec(process.execPath, ["worker/quality.mjs", "--once"], {
      timeout: 180000,
    });
  try {
    await project.set({ ownerId: owner.localId, name: cfg.name });
    await bucket.file(storagePath).save(bytes);
    await id.set({
      ownerId: owner.localId,
      applicationId: project.id,
      applicationName: cfg.name,
      configuration: cfg,
      type: "apk",
      version,
      status: "completed",
      createdAt: stamp,
      finishedAt: stamp,
      expiresAt: Timestamp.fromMillis(Date.now() + 3600000),
      size: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      outputPath: storagePath,
    });
    assert.equal((await checked()).quality.status, "Not Started");
    assert.equal((await call(route, other.idToken)).status, 404);
    assert.equal(
      (await call(route + "/qa", other.idToken, "POST", {})).status,
      404,
    );
    assert.equal(
      (await call(route + "/qa", "invalid", "POST", {})).status,
      401,
    );
    assert.equal(
      (await call("worker/qa/claim", owner.idToken, "POST")).status,
      401,
    );
    assert.equal((await call("worker/claim", secret, "POST")).status, 401);
    const buildToken = (
      await readFile(process.env.APPDOCK_WORKER_TOKEN_FILE!, "utf8")
    ).trim();
    assert.equal(
      (await call("worker/qa/claim", buildToken, "POST")).status,
      401,
    );
    assert.equal((await queue()).status, 202);
    assert.equal((await queue()).status, 409);
    await run();
    const first = await checked();
    assert.equal(first.status, "completed");
    for (const k of [
      "archive",
      "metadata",
      "artwork",
      "signature",
      "manifest",
      "webview",
      "contents",
      "embedded",
    ])
      assert.equal(first.quality.results[k], "Passed", k);
    assert.equal(first.quality.results.config, "Not Tested");
    assert.notEqual(first.quality.status, "Passed");
    assert.equal(first.quality.results.navigation, undefined);
    assert.equal((await queue()).status, 429);
    await id.update({ qaRequestedAt: stampFromPast(), sha256: "0".repeat(64) });
    assert.equal((await queue()).status, 202);
    await run();
    const failed = await checked();
    assert.equal(failed.quality.results.archive, "Failed");
    assert.equal(failed.quality.status, "Failed");
    assert.equal(failed.status, "completed");
    await id.update({ qaRequestedAt: stampFromPast() });
    assert.equal((await queue()).status, 202);
    const job = (await (await call("worker/qa/claim", secret, "POST")).json())
      .data;
    assert.equal(job.id, id.id);
    const reportRoute = "worker/qa/" + id.id + "/result";
    assert.equal(
      (
        await call(
          reportRoute,
          secret,
          "POST",
          { results: {}, interrupted: true },
          "wrong",
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await call(
          reportRoute,
          secret,
          "POST",
          { results: { unrecognized: "Passed" }, interrupted: false },
          job.lease,
        )
      ).status,
      400,
    );
    await db
      .collection("qualityQueue")
      .doc(id.id)
      .update({ dueAt: stampFromPast() });
    await call("worker/qa/claim", secret, "POST");
    assert.equal((await checked()).quality.status, "Partially Tested");
    assert.equal(
      (
        await call(
          reportRoute,
          secret,
          "POST",
          { results: {}, interrupted: true },
          job.lease,
        )
      ).status,
      409,
    );
  } finally {
    await bucket.file(storagePath).delete({ ignoreNotFound: true });
    const runs = await db
      .collection("qualityRuns")
      .where("buildId", "==", id.id)
      .get();
    await Promise.all(runs.docs.map((r) => r.ref.delete()));
    await db.collection("qualityQueue").doc(id.id).delete();
    await id.delete();
    await project.delete();
  }
});
function stampFromPast() {
  return Timestamp.fromMillis(Date.now() - 120000);
}
