// In-app update helpers for the Android APK (rolling GitHub release apk-latest).
export const UPDATE_VERSION_URL = "https://github.com/haonL-7/biotriage-assistant-app/releases/download/apk-latest/version.json";
export const UPDATE_APK_URL = "https://github.com/haonL-7/biotriage-assistant-app/releases/download/apk-latest/xingnian-android.apk";
export const UPDATE_APK_NAME = "xingnian-android.apk";
// GitHub release downloads are very slow on some networks (CN); these public mirrors prepend the same URL.
export const UPDATE_MIRRORS = ["https://ghfast.top/", "https://gh-proxy.com/"];
export function mirrorUrls(url: string): string[] { return UPDATE_MIRRORS.map((m) => m + url); }

export interface UpdateInfo { buildId: number; sha?: string; builtAt?: string; size?: number }

export function parseUpdateInfo(raw: unknown): UpdateInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const buildId = Number(r.buildId);
  if (!Number.isFinite(buildId) || buildId <= 0) return null;
  return {
    buildId,
    sha: typeof r.sha === "string" ? r.sha : undefined,
    builtAt: typeof r.builtAt === "string" ? r.builtAt : undefined,
    size: typeof r.size === "number" && Number.isFinite(r.size) ? r.size : undefined,
  };
}

/** True when the release build is newer than the build baked into the app. */
export function isNewer(info: UpdateInfo | null | undefined, currentBuildId: number): boolean {
  return !!info && Number.isFinite(info.buildId) && info.buildId > (Number(currentBuildId) || 0);
}

export function formatSize(bytes: number | undefined): string {
  const b = Number(bytes);
  if (!Number.isFinite(b) || b <= 0) return "";
  return (b / 1048576).toFixed(1) + " MB";
}
