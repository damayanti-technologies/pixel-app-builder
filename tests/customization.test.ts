import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeWebsite,
  configSchema,
  defaultConfig,
  packageSchema,
} from "@appdock/contracts/settings";
import { cleanPng } from "../apps/api/src/projects.js";
import { publicAddress } from "../apps/api/src/website.js";
test("normalization, application details and safe network destinations", () => {
  assert.equal(
    normalizeWebsite(" HTTPS://Example.COM "),
    "https://example.com/",
  );
  for (const raw of [
    "garbage",
    "ftp://example.com",
    "https:///example.com",
    "http://localhost",
    "https://internal.local",
    "http://127.0.0.1",
    "https://user:pass@example.com",
    "http://example.com:3000",
  ])
    assert.throws(() => normalizeWebsite(raw));
  for (const ip of [
    "127.0.0.1",
    "192.168.1.1",
    "169.254.1.1",
    "100.64.0.1",
    "198.19.1.1",
    "::1",
  ])
    assert.equal(publicAddress(ip), false);
  assert.equal(publicAddress("8.8.8.8"), true);
  for (const pkg of [
    "Example.com",
    "com.123app",
    "com.class",
    "missing",
    "com.app-name",
  ])
    assert.equal(packageSchema.safeParse(pkg).success, false);
  const valid = {
    ...defaultConfig,
    websiteUrl: "https://example.com",
    name: "Demo",
    packageId: "com.example.app",
  };
  assert.ok(configSchema.safeParse(valid).success);
  for (const bad of [
    { name: " " },
    { name: "a".repeat(61) },
    { theme: { ...valid.theme, primary: "purple" } },
    { webView: { ...valid.webView, fileAccess: true } },
  ])
    assert.equal(configSchema.safeParse({ ...valid, ...bad }).success, false);
});
test("image decoding rejects a mislabeled upload", async () => {
  await assert.rejects(cleanPng("data:image/png;base64,aW52YWxpZA==", "icon"));
});
import { describePage } from "../apps/api/src/website.js";
test("HTML inspection extracts text and resolves metadata without executing the page", () => {
  const url = new URL("https://example.org/news/");
  const html =
    '<head><title>Field &amp; Forest</title><link rel="icon" href="../mark.png"><meta name="description" content="Travel notes"></head>';
  const info = describePage(url, 200, {}, html);
  assert.equal(info.title, "Field & Forest");
  assert.equal(info.description, "Travel notes");
  assert.equal(info.favicon, "https://example.org/mark.png");
  assert.equal(info.embeddable, true);
  assert.equal(
    describePage(url, 200, { "x-frame-options": "DENY" }, html).embeddable,
    false,
  );
  assert.equal(describePage(url, 403, {}, "").available, false);
});
