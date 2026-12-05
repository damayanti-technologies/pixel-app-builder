// These fixed messages are safe to display to customers. Tool output stays in the sandbox.
export const checks = {
  connection: [
    "Website",
    "Mobile HTTPS page response",
    "Check the site's TLS certificate, DNS, availability and access for Android WebView visitors.",
  ],
  tls: [
    "Website",
    "TLS certificate and hostname",
    "Check the certificate chain and expiry on each HTTPS hop. Retest from a worker with public HTTPS access.",
  ],
  redirects: [
    "Website",
    "Same-origin HTTPS redirects",
    "Use the final public HTTPS address. Remove redirect loops, private destinations and cross-origin redirects.",
  ],
  viewport: [
    "Website",
    "Mobile viewport declaration",
    "Set a device-width viewport and verify the layout on a phone.",
  ],
  framing: [
    "Website",
    "Browser preview framing policy",
    "Check the preview separately. Frame restrictions can block previews while top-level WebView navigation still works.",
  ],
  links: [
    "Website",
    "Navigation destinations in sampled HTML",
    "Replace unsupported or internal destinations with public HTTPS links.",
  ],
  config: [
    "Configuration",
    "Saved settings and package reservation",
    "Save a valid configuration with a unique package identifier, then build again.",
  ],
  embedded: [
    "Configuration",
    "Packaged settings match saved revision",
    "Rebuild from the correct saved configuration.",
  ],
  artwork: [
    "Configuration",
    "Packaged launcher and splash artwork",
    "Re-upload valid PNG artwork and rebuild. Verify the adaptive icon and all five launcher sizes.",
  ],
  archive: [
    "Artifact",
    "Archive integrity and recorded SHA-256",
    "Generate a fresh signed release and verify its stored checksum.",
  ],
  compile: [
    "Artifact",
    "Completed Gradle release",
    "Open the build log and correct the reported build error.",
  ],
  metadata: [
    "Artifact",
    "Android label, package, version and SDKs",
    "Check the app name, package and configured toolchain, then rebuild.",
  ],
  signature: [
    "Security",
    "Signature and certificate validity",
    "Check release signing configuration and certificate dates, then rebuild.",
  ],
  continuity: [
    "Security",
    "Signer matches the build certificate",
    "Generate a new release with the configured application key to record its certificate.",
  ],
  manifest: [
    "Security",
    "Permissions, exported components and cleartext policy",
    "Review the Android manifest. Only Internet access and the launcher activity are expected.",
  ],
  webview: [
    "Security",
    "Reviewed WebView executable",
    "Review changes to the native WebView shell and register its verified DEX fingerprint.",
  ],
  contents: [
    "Security",
    "Packaged files and credential indicators",
    "Review unexpected code, files, and embedded credential markers. Remove private material and rebuild.",
  ],
  launch: [
    "Runtime",
    "Installation, launch and process stability",
    "Run the APK on a disposable Android emulator using the device smoke-test command.",
  ],
  navigation: [
    "Runtime",
    "First page, internal links, Back and external links",
    "Verify these flows with the configured site on Android.",
  ],
  offline: [
    "Runtime",
    "Offline error and network recovery",
    "Disconnect the test device, open a page, reconnect and retry.",
  ],
  input: [
    "Runtime",
    "Orientation, keyboard and form input",
    "Rotate the test device and enter text in a form. The template does not implement a file chooser.",
  ],
  performance: [
    "Runtime",
    "Memory, responsiveness and device coverage",
    "Profile a release on the supported screen sizes and Android versions.",
  ],
} as const;
export type CheckId = keyof typeof checks;
export type Outcome = "Passed" | "Failed" | "Warning" | "Not Tested";
export type Results = Partial<Record<CheckId, Outcome>>;
export type QualityReport = {
  status: string;
  testedAt: string | null;
  results: Results;
  reason?: string;
  preflight?: string;
  deviceReview?: DeviceReview;
};
export function qualityStatus(results: Results) {
  const values = Object.keys(checks).map(
    (id) => results[id as CheckId] ?? "Not Tested",
  );
  if (values.includes("Failed")) return "Failed";
  if (values.includes("Not Tested")) return "Partially Tested";
  if (
    (Object.keys(checks) as CheckId[]).some(
      (id) =>
        results[id] === "Warning" &&
        !["viewport", "links", "framing"].includes(id),
    )
  )
    return "Partially Tested";
  if (values.includes("Warning")) return "Passed with Warnings";
  return "Passed";
}

// Operator-recorded observations from disposable devices. Bind evidence to exact release bytes.
import { z } from "zod";
export const deviceCases = [
  "launch",
  "navigation",
  "offline",
  "input",
  "performance",
] as const;
const deviceResult = z.enum(["Passed", "Failed", "Warning", "Not Tested"]);
export const deviceReviewSchema = z
  .object({
    buildId: z.string().regex(/^[A-Za-z0-9]{20}$/),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    testedAt: z.iso.datetime(),
    evidenceId: z.string().regex(/^[A-Z0-9_-]{3,60}$/i),
    devices: z
      .array(
        z
          .object({
            api: z.number().int().min(26).max(100),
            widthDp: z.number().int().min(200).max(4000),
          })
          .strict(),
      )
      .min(1)
      .max(6),
    observations: z.partialRecord(z.enum(deviceCases), deviceResult),
  })
  .strict()
  .refine(
    (d) => Date.parse(d.testedAt) <= Date.now() + 60000,
    "Test time is in the future.",
  )
  .refine(
    (d) =>
      d.observations.performance !== "Passed" ||
      (new Set(d.devices.map((v) => v.api)).size >= 2 &&
        new Set(d.devices.map((v) => v.widthDp)).size >= 2),
    "Coverage requires multiple Android versions and screen widths.",
  );
export type DeviceReview = z.infer<typeof deviceReviewSchema>;
