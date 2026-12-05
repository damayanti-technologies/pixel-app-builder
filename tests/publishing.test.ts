import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { validateGraphic } from "../apps/api/src/publishing.js";
import {
  initialDraft,
  draftSchema,
  checklist,
  policyDraft,
  qaIssues,
} from "@appdock/contracts/publishing";
test("partial listings, Unicode limits, customer statements and tablet requirements", () => {
  const d = initialDraft("Test", "https://example.org");
  d.title = "😀".repeat(30);
  assert.ok(draftSchema.safeParse(d).success);
  for (const [k, n] of [
    ["title", 31],
    ["short", 81],
    ["full", 4001],
  ] as const)
    assert.equal(
      draftSchema.safeParse({ ...d, [k]: "x".repeat(n) }).success,
      false,
    );
  assert.equal(
    draftSchema.safeParse({ ...d, policyUrl: "javascript:alert(1)" }).success,
    false,
  );
  assert.ok(!policyDraft(d).includes("Retention"));
  d.privacy.retention = "Customer supplied retention period.";
  assert.ok(policyDraft(d).includes(d.privacy.retention));
  d.tablet = "required";
  assert.equal(
    checklist(d, {}).filter((x) => x.label.includes("inch tablet") && !x.done)
      .length,
    2,
  );
  assert.ok(qaIssues("Passed", {}).length);
});
test("decode store graphics and reject invalid format, dimensions and transparency", async () => {
  const image = (w: number, h: number, alpha: boolean) =>
    sharp({
      create: {
        width: w,
        height: h,
        channels: alpha ? 4 : 3,
        background: "#8855bb",
      },
    })
      .png()
      .toBuffer();
  assert.equal(
    (await validateGraphic(await image(512, 512, true), "icon")).width,
    512,
  );
  assert.equal(
    (await validateGraphic(await image(1024, 500, false), "feature")).height,
    500,
  );
  assert.equal(
    (await validateGraphic(await image(400, 800, false), "phone-1")).width,
    400,
  );
  await assert.rejects(validateGraphic(await image(512, 512, false), "icon"));
  await assert.rejects(
    validateGraphic(await image(512, 500, false), "feature"),
  );
  await assert.rejects(
    validateGraphic(await image(320, 1000, false), "phone-1"),
  );
  await assert.rejects(validateGraphic(Buffer.from("bad"), "icon"));
});
