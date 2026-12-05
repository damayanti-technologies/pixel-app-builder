import { z } from "zod";
import { checks, qualityStatus, type Results } from "./quality.js";
export const playDocs = {
  setup:
    "https://support.google.com/googleplay/android-developer/answer/9859152",
  assets:
    "https://support.google.com/googleplay/android-developer/answer/9866151",
  safety:
    "https://support.google.com/googleplay/android-developer/answer/10787469",
  declarations:
    "https://support.google.com/googleplay/android-developer/answer/9859455",
  testing:
    "https://support.google.com/googleplay/android-developer/answer/14151465",
  signing:
    "https://support.google.com/googleplay/android-developer/answer/9842756",
  release:
    "https://support.google.com/googleplay/android-developer/answer/9859348",
  console: "https://play.google.com/console/",
};
export const listingLimits = { title: 30, short: 80, full: 4000 } as const;
export const assetLimits = {
  iconBytes: 1024 * 1024,
  otherBytes: 8 * 1024 * 1024,
  icon: 512,
  featureWidth: 1024,
  featureHeight: 500,
  screenMin: 320,
  screenMax: 3840,
  screenRatio: 2.3,
  perDevice: 8,
};
export const privacyPrompts = {
  collection: [
    "Data collected and purposes",
    "Include information entered on the website and data the app or its SDKs collect automatically.",
  ],
  accounts: [
    "User accounts",
    "Explain what account information you use and why, including sign-in providers.",
  ],
  analytics: [
    "Analytics and tracking",
    "Identify analytics tools, cookies and identifiers, and how visitors can control them.",
  ],
  ads: [
    "Advertising",
    "Describe advertising services, identifiers and consent choices.",
  ],
  services: [
    "Third-party services",
    "List service providers, the data they receive and their purpose.",
  ],
  sharing: [
    "Data sharing",
    "Explain which information is shared, with whom and for what reason.",
  ],
  retention: [
    "Retention",
    "Explain how long information is held or how you determine that period.",
  ],
  deletion: [
    "Account and data deletion",
    "Describe how users can request deletion, including any public request URL.",
  ],
  security: [
    "Security practices",
    "Describe the protections actually used when transferring and storing data.",
  ],
} as const;
export type PrivacyKey = keyof typeof privacyPrompts;
export const attestations = {
  developer: [
    "Developer account",
    "Access your own verified Play Console developer account.",
  ],
  dataSafety: [
    "Data safety",
    "Review website, WebView, libraries and SDK behavior and complete the Data safety form in Play Console.",
  ],
  rating: [
    "Content rating",
    "Answer the IARC questionnaire using the content people can actually access.",
  ],
  audience: [
    "Target audience",
    "Choose the real age groups and review Families requirements if children are included.",
  ],
  ads: [
    "Ads declaration",
    "Check the website and SDKs for ads, then complete the declaration in Play Console.",
  ],
  access: [
    "App access",
    "Identify restricted areas and prepare reviewer access, including sign-in or location steps. Enter any test credentials only in Play Console.",
  ],
  permissions: [
    "Permissions and restricted content",
    "Compare your manifest, content and features with the sensitive-permissions and restricted-content policies.",
  ],
  testing: [
    "Testing and production access",
    "Complete the testing and production-access steps shown for your developer account.",
  ],
  declarations: [
    "Other applicable declarations",
    "Review the App content page for account deletion, financial or health features, news and other declarations applicable to your app.",
  ],
  signing: [
    "Play App Signing",
    "Check the package and upload certificate against your intended Play app. Retain access to the upload key for future updates.",
  ],
  policy: [
    "Privacy policy review",
    "Review the draft against actual practices and publish the final policy at an accessible public URL.",
  ],
} as const;
export type ManualKey = keyof typeof attestations;
export const countChars = (s: string) => Array.from(s).length;
const limited = (n: number) =>
  z
    .string()
    .trim()
    .refine((v) => countChars(v) <= n, `Use ${n} characters or fewer.`);
const url = z.union([
  z.literal(""),
  z
    .string()
    .trim()
    .max(2048)
    .refine((s) => {
      try {
        const u = new URL(s);
        return (
          u.protocol === "https:" &&
          !u.username &&
          !u.password &&
          u.hostname.includes(".")
        );
      } catch {
        return false;
      }
    }, "Enter a complete HTTPS URL."),
]);
const strMap = <K extends string>(keys: K[], limit: number) =>
  z
    .object(
      Object.fromEntries(keys.map((k) => [k, limited(limit)])) as Record<
        K,
        ReturnType<typeof limited>
      >,
    )
    .strict();
const privacyKeys = Object.keys(privacyPrompts) as PrivacyKey[];
const manualKeys = Object.keys(attestations) as ManualKey[];
export const draftSchema = z
  .object({
    title: limited(listingLimits.title),
    short: limited(listingLimits.short),
    full: limited(listingLimits.full),
    category: limited(100),
    email: z.union([z.literal(""), z.email().max(254)]),
    website: url,
    policyUrl: url,
    support: limited(1500),
    privacy: strMap(privacyKeys, 1500),
    manual: z
      .object(
        Object.fromEntries(manualKeys.map((k) => [k, z.boolean()])) as Record<
          ManualKey,
          z.ZodBoolean
        >,
      )
      .strict(),
    tablet: z.enum([
      "undecided",
      "required",
      "required7",
      "required10",
      "unneeded",
    ]),
    access: z.enum(["undecided", "open", "restricted"]),
    accessNotes: limited(1200),
    consoleRef: limited(160),
    notes: limited(3000),
  })
  .strict();
export type Draft = z.infer<typeof draftSchema>;
export function initialDraft(name = "", website = ""): Draft {
  return draftSchema.parse({
    title: Array.from(name).slice(0, 30).join(""),
    short: "",
    full: "",
    category: "",
    email: "",
    website: url.safeParse(website).success ? website : "",
    policyUrl: "",
    support: "",
    privacy: Object.fromEntries(privacyKeys.map((k) => [k, ""])),
    manual: Object.fromEntries(manualKeys.map((k) => [k, false])),
    tablet: "undecided",
    access: "undecided",
    accessNotes: "",
    consoleRef: "",
    notes: "",
  });
}
export function policyDraft(d: Draft) {
  return [
    "Privacy policy draft — customer review required",
    d.title,
    ...privacyKeys
      .filter((k) => d.privacy[k])
      .map((k) => privacyPrompts[k][0] + "\n" + d.privacy[k]),
    ...(d.email ? ["Contact\n" + d.email] : []),
  ]
    .filter(Boolean)
    .join("\n\n");
}
export type Slot =
  | "icon"
  | "feature"
  | `phone-${number}`
  | `tablet7-${number}`
  | `tablet10-${number}`;
export const slotSchema = z
  .string()
  .regex(/^(icon|feature|(phone|tablet7|tablet10)-[1-8])$/);
export interface Asset {
  key: string;
  width: number;
  height: number;
  bytes: number;
  mime: string;
}
export type Assets = Partial<Record<Slot, Asset>>;
export interface Requirement {
  label: string;
  done: boolean;
  source: "AppDock check" | "Customer entry" | "Customer confirmation";
  hint: string;
}
export function checklist(d: Draft, assets: Assets): Requirement[] {
  const list: Requirement[] = [];
  function add(
    label: string,
    done: boolean,
    hint: string,
    source: Requirement["source"] = "Customer entry",
  ) {
    list.push({ label, done, hint, source });
  }
  for (const [key, label] of [
    ["title", "App title"],
    ["short", "Short description"],
    ["full", "Full description"],
    ["category", "App category"],
    ["email", "Contact email"],
    ["policyUrl", "Public privacy policy URL"],
  ] as const)
    add(label, !!d[key], `Complete ${label.toLowerCase()} in Store Listing.`);
  add("Store icon", !!assets.icon, "Upload a 512 × 512 icon.", "AppDock check");
  add(
    "Feature graphic",
    !!assets.feature,
    "Upload a 1024 × 500 feature graphic.",
    "AppDock check",
  );
  const slots = Object.keys(assets);
  add(
    "Phone screenshots",
    slots.some((s) => s.startsWith("phone-")),
    "Add a real phone screenshot for this phone app.",
    "AppDock check",
  );
  add(
    "Two screenshots across device types",
    slots.filter((s) => s.includes("-")).length >= 2,
    "Add at least two screenshots in Store Assets.",
    "AppDock check",
  );
  add(
    "Tablet requirements reviewed",
    d.tablet !== "undecided",
    "Indicate whether tablet screenshots apply in Store Assets.",
    "Customer confirmation",
  );
  for (const size of ["7", "10"])
    if (d.tablet === "required" || d.tablet === "required" + size)
      add(
        size + "-inch tablet screenshots",
        slots.some((s) => s.startsWith("tablet" + size + "-")),
        "Add a real screenshot for the selected tablet size.",
        "AppDock check",
      );
  add(
    "Privacy inventory",
    privacyKeys.every((k) => !!d.privacy[k]),
    "Describe each practice, including anything you have verified does not apply.",
  );
  add(
    "Reviewer access details",
    d.access === "open" || (d.access === "restricted" && !!d.accessNotes),
    "Choose an access level and prepare instructions for restricted areas.",
  );
  for (const k of manualKeys)
    add(
      attestations[k][0],
      d.manual[k],
      attestations[k][1],
      "Customer confirmation",
    );
  return list;
}
export interface BuildCard {
  id: string;
  type: string;
  version: number;
  status: string;
  qa: string;
  packageId: string;
  downloadable: boolean;
  issues: string[];
}
export interface ReleaseEvidence {
  apk: BuildCard | null;
  aab: BuildCard | null;
  issues: string[];
  warnings: string[];
}
export function qaIssues(status: string, results: Results): string[] {
  const actual = qualityStatus(results);
  if (
    (status === "Passed" && actual === "Passed") ||
    (status === "Passed with Warnings" && actual === "Passed with Warnings")
  )
    return [];
  const failed = (Object.keys(checks) as (keyof typeof checks)[])
    .filter((id) => results[id] === "Failed")
    .map((id) => checks[id][1]);
  return [
    "Resolve the AAB quality report (" + status + ") before release.",
    ...failed.map((s) => "Failed check: " + s),
  ];
}
export interface PublishingView {
  applicationId: string;
  name: string;
  packageId: string;
  revision: number;
  draft: Draft;
  assets: Assets;
  requirements: Requirement[];
  release: ReleaseEvidence;
  status: string;
  confirmed: { version: number; buildId: string; at: string } | null;
}
