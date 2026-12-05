import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { defaultConfig } from "@appdock/contracts/settings";

// Use a disposable, idle emulator project with the worker stopped.
const origin = process.env.APPDOCK_TEST_ORIGIN ?? "http://127.0.0.1:4015";
if (new URL(origin).hostname !== "127.0.0.1")
  throw Error("Use loopback emulators for the build tests.");
async function api(
  route: string,
  token: string,
  method = "GET",
  body?: unknown,
  lease?: string,
) {
  return fetch(origin + "/api/" + route, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      ...(lease ? { "X-Build-Lease": lease } : {}),
    },
    body: (body && JSON.stringify(body)) || undefined,
  });
}
async function register() {
  const response = await fetch(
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
  const { idToken } = await response.json();
  assert.ok(idToken);
  assert.equal(
    (
      await api("customer/profile", idToken, "PUT", {
        fullName: "Build test",
        acceptedTermsAndPrivacy: true,
      })
    ).status,
    200,
  );
  return idToken as string;
}
test("build authorization, immutable configuration, lease fencing, retry and limits", async () => {
  const secret = (
    await readFile(process.env.APPDOCK_WORKER_TOKEN_FILE!, "utf8")
  ).trim();
  const [owner, other] = await Promise.all([register(), register()]);
  const id = randomUUID(),
    url = "customer/applications/" + id,
    requested = { applicationId: id, type: "apk" };
  const queue = (who = owner, data = requested) =>
    api("customer/builds", who, "POST", data);
  const claim = () => api("worker/claim", secret, "POST");
  const config = {
    ...defaultConfig,
    name: "Release test",
    packageId: "io.appdock.test.p" + id.replaceAll("-", ""),
    websiteUrl: "http://example.com/",
  };
  const assets = { icon: "keep", splash: "keep" };
  const save = (revision: number, status: string) =>
    api(url, owner, "PUT", { revision, status, config, assets });
  assert.equal((await queue("invalid")).status, 401);
  assert.equal((await api("worker/claim", owner, "POST")).status, 401);
  assert.ok((await save(0, "Draft")).ok);
  assert.equal((await queue()).status, 409);
  assert.ok((await save(1, "Configuration Saved")).ok);
  assert.equal((await queue()).status, 400);
  config.websiteUrl = "https://example.com/";
  assert.ok((await save(2, "Configuration Saved")).ok);
  assert.equal((await queue(other)).status, 404);
  assert.equal((await queue(owner, { ...requested, type: "jar" })).status, 400);
  const first = await queue();
  assert.equal(first.status, 202);
  const build = (await first.json()).data.id,
    path = "customer/builds/" + build;
  assert.equal((await queue()).status, 409);
  assert.equal((await save(3, "Draft")).status, 409);
  assert.equal((await api(url, owner, "DELETE", { revision: 3 })).status, 409);
  assert.equal((await api(path, other)).status, 404);
  assert.equal((await api(path + "/download", owner)).status, 410);
  const job = (await (await claim()).json()).data;
  assert.equal(job.id, build);
  assert.equal(job.configuration.websiteUrl, config.websiteUrl);
  const event = (stage: string, lease: string) =>
    api("worker/" + build + "/progress", secret, "POST", { stage }, lease);
  assert.equal((await event("building", randomUUID())).status, 409);
  assert.equal((await event("signing", job.lease)).status, 409);
  assert.equal((await event("building", job.lease)).status, 200);
  assert.equal((await api(path + "/cancel", other, "POST", {})).status, 404);
  assert.equal((await api(path + "/cancel", owner, "POST", {})).status, 200);
  assert.equal((await event("signing", job.lease)).status, 409);
  assert.equal((await api(path + "/download", owner)).status, 410);
  assert.equal(
    (await (await api(path, owner)).json()).data.status,
    "cancelled",
  );
  const second = (await (await queue()).json()).data.id;
  const retry = (await (await claim()).json()).data;
  assert.equal(retry.id, second);
  assert.equal(retry.version, 2);
  assert.equal(
    (
      await api(
        "worker/" + second + "/progress",
        secret,
        "POST",
        { stage: "failed", reason: "Invalid application artwork." },
        retry.lease,
      )
    ).status,
    200,
  );
  const failed = (await (await api("customer/builds/" + second, owner)).json())
    .data;
  assert.equal(failed.status, "failed");
  assert.equal(failed.downloadable, false);
  for (let n = 0; n < 4; n++) {
    const resp = await queue();
    assert.equal(resp.status, 202);
    const item = (await resp.json()).data.id;
    assert.ok(
      (await api("customer/builds/" + item + "/cancel", owner, "POST", {})).ok,
    );
  }
  assert.equal((await queue()).status, 429);
});
