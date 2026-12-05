import type { ApiResult, Health } from "@appdock/contracts";

export async function fetchHealth(signal: AbortSignal): Promise<Health> {
  const response = await fetch("/api/health", { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Service unavailable");
  const body: ApiResult<Health> = await response.json();
  if (
    !body.ok ||
    body.data?.service !== "appdock-api" ||
    !["initialized", "disabled"].includes(body.data.firebase)
  ) {
    throw new Error("Unexpected health response");
  }
  return body.data;
}
