import { z } from "zod";
export const categories = [
  "Business",
  "Education",
  "Lifestyle",
  "News",
  "Shopping",
  "Travel",
  "Other",
] as const;
export const color = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "Choose a six-digit hex color.");
export function normalizeWebsite(input: string) {
  const raw = input.trim();
  if (
    !/^https?:\/\/[^/]/i.test(raw) ||
    /[\s\\\u0000-\u001f]/u.test(raw) ||
    raw.length > 2048
  )
    throw new Error("Enter a complete HTTP or HTTPS website URL.");
  const u = new URL(raw);
  if (
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/i.test(
      u.hostname,
    )
  )
    throw new Error("Use a public domain name.");
  if (
    u.username ||
    u.password ||
    u.port ||
    u.hostname.endsWith(".local") ||
    u.hostname.endsWith(".localhost") ||
    u.hostname.endsWith(".internal")
  )
    throw new Error(
      "Use a public domain on a standard web port, without credentials.",
    );
  return u.href;
}
export const websiteSchema = z.string().transform((v, ctx) => {
  try {
    return normalizeWebsite(v);
  } catch {
    ctx.addIssue({
      code: "custom",
      message:
        "Enter a public HTTP or HTTPS website address without credentials or a custom port.",
    });
    return z.NEVER;
  }
});
export const nameSchema = z
  .string()
  .trim()
  .min(1, "Enter an application name.")
  .max(60, "Use 60 characters or fewer.")
  .regex(/^[^\p{Cc}\p{Cf}]+$/u, "Remove control characters from the name.");
const keywords = new Set(
  "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null".split(
    " ",
  ),
);
export const packageSchema = z
  .string()
  .max(150)
  .regex(
    /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/,
    "Use lowercase reverse-domain segments, for example com.example.myapp.",
  )
  .refine(
    (s) => s.split(".").every((v) => !keywords.has(v)),
    "Package segments cannot be Java keywords.",
  );
export const themeSchema = z
  .object({
    primary: color,
    secondary: color,
    background: color,
    statusBar: color,
    navigationBar: color,
  })
  .strict();
export const splashSchema = z
  .object({
    background: color,
    showName: z.boolean(),
    alignment: z.enum(["top", "center", "bottom"]),
  })
  .strict();
export const webViewSchema = z
  .object({
    externalLinks: z.enum(["block", "browser", "webview"]),
    navigation: z.enum(["system", "toolbar"]),
    backButton: z.enum(["history", "confirmExit"]),
    pullToRefresh: z.boolean(),
    loadingIndicator: z.boolean(),
    errorPage: z.enum(["message", "retry"]),
    fullScreen: z.boolean(),
  })
  .strict();
export const detailsSchema = z.object({
  name: nameSchema,
  packageId: packageSchema,
  description: z.string().trim().max(240, "Use 240 characters or fewer."),
  category: z.enum(categories),
});
export const draftSchema = detailsSchema
  .extend({
    websiteUrl: websiteSchema,
    name: z.union([z.literal(""), nameSchema]),
    packageId: z.union([z.literal(""), packageSchema]),
    theme: themeSchema,
    splash: splashSchema,
    webView: webViewSchema,
  })
  .strict();
export const configSchema = draftSchema.extend({
  name: nameSchema,
  packageId: packageSchema,
});
export type Configuration = z.infer<typeof configSchema>;
export const defaultConfig: Configuration = {
  websiteUrl: "",
  name: "",
  packageId: "",
  description: "",
  category: "Other",
  theme: {
    primary: "#7043c6",
    secondary: "#aa8dd4",
    background: "#faf8fc",
    statusBar: "#332044",
    navigationBar: "#251e33",
  },
  splash: { background: "#f2ecfa", showName: true, alignment: "center" },
  webView: {
    externalLinks: "browser",
    navigation: "system",
    backButton: "history",
    pullToRefresh: false,
    loadingIndicator: true,
    errorPage: "retry",
    fullScreen: false,
  },
};
export type AssetSlot = "icon" | "splash";
export type SavedProject = {
  id: string;
  config: Configuration;
  revision: number;
  status: string;
  hasIcon: boolean;
  hasSplash: boolean;
};
export type WebsiteInfo = {
  title: string;
  description: string;
  favicon: string;
  url: string;
  available: boolean;
  embeddable: boolean;
};
