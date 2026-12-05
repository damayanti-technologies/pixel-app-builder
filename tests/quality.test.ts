import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checks,
  qualityStatus,
  deviceReviewSchema,
  type Results,
} from "@appdock/contracts/quality";
import { websiteQuality } from "../apps/api/src/website.js";

test("missing evidence, warnings and failures cannot receive full QA approval", () => {
  const all = Object.fromEntries(
    Object.keys(checks).map((k) => [k, "Passed"]),
  ) as Results;
  assert.equal(qualityStatus({}), "Partially Tested");
  assert.equal(qualityStatus(all), "Passed");
  assert.equal(
    qualityStatus({ ...all, viewport: "Warning" }),
    "Passed with Warnings",
  );
  assert.equal(
    qualityStatus({ ...all, offline: "Not Tested", viewport: "Warning" }),
    "Partially Tested",
  );
  assert.equal(qualityStatus({ archive: "Failed" }), "Failed");
});
test("mobile HTML and preview headers are inspected separately from device rendering", async () => {
  const r = await websiteQuality(
    "https://example.com/",
    async (url, _signal, agent) => {
      assert.match(agent!, /wv/);
      if (url.pathname === "/")
        return { status: 302, headers: { location: "/start" }, html: "" };
      return {
        status: 200,
        headers: { "content-security-policy": "frame-ancestors 'none'" },
        html: '<meta name="viewport" content="width=device-width"><a href="/shop">Shop</a>',
      };
    },
  );
  assert.deepEqual(r, {
    tls: "Passed",
    connection: "Passed",
    redirects: "Passed",
    viewport: "Passed",
    links: "Passed",
    framing: "Warning",
  });
  assert.equal(r.launch, undefined);
});
test("redirect loops, excessive hops and unsupported destinations stop before another fetch", async () => {
  for (const dest of [
    "/",
    "http://example.com/",
    "https://elsewhere.example/",
    "file:///page",
  ]) {
    let n = 0;
    const r = await websiteQuality("https://example.com/", async () => {
      n++;
      return { status: 301, headers: { location: dest }, html: "" };
    });
    assert.equal(r.redirects, "Failed");
    assert.equal(n, 1);
  }
  let n = 0;
  const r = await websiteQuality("https://example.com/", async () => ({
    status: 302,
    headers: { location: "/p" + ++n },
    html: "",
  }));
  assert.equal(n, 5);
  assert.equal(r.redirects, "Failed");
});
test("TLS failure, denied mobile requests and unavailable egress do not pass", async () => {
  const tls = await websiteQuality("https://example.com", async () => {
    throw Object.assign(Error("validation"), { code: "CERT_HAS_EXPIRED" });
  });
  assert.equal(tls.tls, "Failed");
  const denied = await websiteQuality("https://example.com", async () => ({
    status: 403,
    html: "",
    headers: {},
  }));
  assert.equal(denied.connection, "Failed");
  assert.equal(denied.viewport, undefined);
  const offline = await websiteQuality("https://example.com", async () => {
    throw Error("Unavailable");
  });
  assert.equal(offline.tls, "Not Tested");
});

test("device review requires version and screen coverage and preserves evidence gaps", () => {
  const data = {
    buildId: "a".repeat(20),
    sha256: "1".repeat(64),
    testedAt: new Date().toISOString(),
    evidenceId: "LAB-22",
    devices: [{ api: 35, widthDp: 360 }],
    observations: { performance: "Passed" },
  };
  assert.equal(deviceReviewSchema.safeParse(data).success, false);
  assert.equal(
    deviceReviewSchema.safeParse({
      ...data,
      devices: [...data.devices, { api: 36, widthDp: 600 }],
    }).success,
    true,
  );
  assert.equal(
    deviceReviewSchema.safeParse({
      ...data,
      observations: { input: "Not Tested" },
    }).success,
    true,
  );
  const full = Object.fromEntries(
    Object.keys(checks).map((k) => [k, "Passed"]),
  ) as Results;
  assert.equal(
    qualityStatus({ ...full, signature: "Warning" }),
    "Partially Tested",
  );
});
