import type { User as AuthUser } from "firebase/auth";
import type { ApiResult } from "@appdock/contracts";
export async function customerRequest<T>(
  user: AuthUser,
  path:
    | "profile"
    | "activity"
    | "builds"
    | `builds/${string}`
    | `publishing/${string}`
    | `applications/${string}`,
  method = "GET",
  data?: object,
): Promise<T> {
  const token = await user.getIdToken();
  const res = await fetch("/api/customer/" + path, {
    method,
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + token,
      ...(data ? { "Content-Type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(data && method === "PUT" ? 60000 : 15000),
  });
  const result: ApiResult<T> = await res.json().catch(() => {
    throw new Error(
      "The API could not complete this request. Please try again.",
    );
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}
export function errorText(error: unknown) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : "";
  switch (code) {
    case "auth/email-already-in-use":
      return "This email could not be registered. Try signing in or resetting your password.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/weak-password":
    case "auth/password-does-not-meet-requirements":
      return "Choose a stronger password that meets the project’s password policy.";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "The email or password is incorrect.";
    case "auth/too-many-requests":
      return "Too many attempts. Please try again later.";
    case "auth/network-request-failed":
      return "Check your connection and try again.";
    default:
      return "The request could not be completed. Please try again.";
  }
}
export const formatDate = (value: string) =>
  value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
        new Date(value),
      )
    : "Unavailable";
