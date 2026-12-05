/** Dates use ISO 8601 UTC strings on the wire. File references are storage object paths. */
export interface User {
  uid: string;
  fullName: string;
  email: string;
  accountStatus: "active" | "disabled";
  createdAt: string;
  updatedAt: string;
}

export type BuildStatus =
  | "queued"
  | "running"
  | "failed"
  | "succeeded"
  | "preparing"
  | "building"
  | "signing"
  | "completed"
  | "cancelled";
export interface Application {
  id: string;
  ownerId: string;
  name: string;
  websiteUrl: string;
  packageId: string;
  iconPath: string | null;
  splash: { imagePath: string | null; backgroundColor: string };
  customization: { themeColor: string; externalLinks: "browser" | "webview" };
  buildStatus: BuildStatus | "unbuilt";
  createdAt: string;
  updatedAt: string;
}
export interface Build {
  id: string;
  applicationId: string;
  type: "apk" | "aab";
  status: BuildStatus;
  logsPath: string | null;
  outputPath: string | null;
  createdAt: string;
}
export interface Subscription {
  id: string;
  userId: string;
  plan: string;
  status: "active" | "pending" | "cancelled" | "expired";
  paymentReference: string | null;
}
export interface Health {
  service: "appdock-api";
  firebase: "disabled" | "initialized";
}
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export interface ProjectSummary {
  packageId: string;
  hasIcon: boolean;
  id: string;
  name: string;
  websiteUrl: string;
  status: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface BuildSummary {
  qaStatus?: string;
  applicationId: string;
  error?: string;
  managed?: boolean;
  downloadable?: boolean;
  id: string;
  applicationName: string;
  type: string;
  status: string;
  createdAt: string;
}
export interface CustomerActivity {
  applications: ProjectSummary[];
  builds: BuildSummary[];
}

export interface ReleaseDetails {
  quality: import("./quality.js").QualityReport;
  id: string;
  applicationId: string;
  applicationName: string;
  type: "apk" | "aab";
  status: string;
  createdAt: string;
  completedAt: string | null;
  version: number;
  error: string | null;
  logs: { at: string; message: string }[];
  downloadable: boolean;
  size: number | null;
  sha256: string | null;
  expiresAt: string | null;
}
