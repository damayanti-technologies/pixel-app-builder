import { z } from "zod";

const settings = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: z
      .string()
      .url()
      .refine((value) => {
        const url = new URL(value);
        return (
          ["http:", "https:"].includes(url.protocol) && url.origin === value
        );
      })
      .default("http://localhost:3000"),
    FIREBASE_ENABLED: z.enum(["true", "false"]).default("false"),
    FIREBASE_PROJECT_ID: z.string().trim().optional(),
    FIREBASE_STORAGE_BUCKET: z.string().trim().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.FIREBASE_ENABLED === "true") {
      for (const key of [
        "FIREBASE_PROJECT_ID",
        "FIREBASE_STORAGE_BUCKET",
      ] as const) {
        if (!env[key])
          ctx.addIssue({ code: "custom", path: [key], message: "Required" });
      }
    }
  });

export function readConfig(env: NodeJS.ProcessEnv) {
  const result = settings.safeParse(env);
  if (!result.success)
    throw new Error(
      "Invalid configuration fields: " +
        result.error.issues.map((issue) => issue.path.join(".")).join(", "),
    );
  return result.data;
}
export type Config = ReturnType<typeof readConfig>;
