const VISITOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VISITOR_HASH = /^[0-9a-f]{64}$/;
const REFERRER_HOST =
  /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;
const PROJECT_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PAGE_RESET_PATH = "/reinitialiser-mot-de-passe";

export type AnalyticsEventType = "page_view" | "click";
export type AnalyticsDeviceType = "mobile" | "tablet" | "desktop" | "unknown";
export type AnalyticsClickTarget = "cv" | "linkedin" | "email" | "project";

export type AnalyticsInsert = {
  event_type: AnalyticsEventType;
  visitor_hash: string;
  page_path: string;
  referrer_host: string | null;
  device_type: AnalyticsDeviceType;
  click_target: AnalyticsClickTarget | null;
  click_target_id: string | null;
};

type ValidatedAnalyticsEvent = {
  event_type: AnalyticsEventType;
  visitor_id: string;
  page_path: string;
  referrer_host: string | null;
  device_type: AnalyticsDeviceType;
  click_target: AnalyticsClickTarget | null;
  click_target_id: string | null;
};

type AnalyticsPayloadRecord = Record<string, unknown> & {
  event_type?: unknown;
  visitor_id?: unknown;
  page_path?: unknown;
  referrer_host?: unknown;
  device_type?: unknown;
  click_target?: unknown;
  click_target_id?: unknown;
};

export class AnalyticsInputError extends Error {
  constructor() {
    super("Invalid analytics event.");
    this.name = "AnalyticsInputError";
  }
}

function isRecord(value: unknown): value is AnalyticsPayloadRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPublicPagePath(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    Array.from(value).length < 1 ||
    Array.from(value).length > 2048 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[?#\s\\]/u.test(value)
  ) {
    return false;
  }

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(value);
  } catch {
    return false;
  }

  if (
    !decodedPath.startsWith("/") ||
    decodedPath.startsWith("//") ||
    /[?#\s\\]/u.test(decodedPath)
  ) {
    return false;
  }

  let normalizedPath: string;
  try {
    normalizedPath = new URL(decodedPath, "https://analytics.invalid").pathname.toLowerCase();
  } catch {
    return false;
  }

  return !normalizedPath.startsWith("/admin") && normalizedPath !== PAGE_RESET_PATH;
}

function isReferrerHost(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value === value.toLowerCase() &&
    Array.from(value).length >= 1 &&
    Array.from(value).length <= 253 &&
    REFERRER_HOST.test(value) &&
    !/^[0-9.]+$/.test(value)
  );
}

export function validateAnalyticsEvent(value: unknown): ValidatedAnalyticsEvent {
  if (!isRecord(value)) throw new AnalyticsInputError();

  const eventType = value.event_type;
  if (eventType !== "page_view" && eventType !== "click") {
    throw new AnalyticsInputError();
  }

  const allowedFields = new Set([
    "event_type",
    "visitor_id",
    "page_path",
    "referrer_host",
    "device_type",
    ...(eventType === "click" ? ["click_target", "click_target_id"] : []),
  ]);
  if (Object.keys(value).some((key) => !allowedFields.has(key))) {
    throw new AnalyticsInputError();
  }

  if (
    typeof value.visitor_id !== "string" ||
    !VISITOR_ID.test(value.visitor_id) ||
    !isPublicPagePath(value.page_path) ||
    (value.device_type !== "mobile" &&
      value.device_type !== "tablet" &&
      value.device_type !== "desktop" &&
      value.device_type !== "unknown")
  ) {
    throw new AnalyticsInputError();
  }

  let referrerHost: string | null = null;
  if (value.referrer_host !== undefined && value.referrer_host !== null) {
    if (!isReferrerHost(value.referrer_host)) throw new AnalyticsInputError();
    referrerHost = value.referrer_host;
  }

  if (eventType === "page_view") {
    return {
      event_type: "page_view",
      visitor_id: value.visitor_id.toLowerCase(),
      page_path: value.page_path,
      referrer_host: referrerHost,
      device_type: value.device_type,
      click_target: null,
      click_target_id: null,
    };
  }

  const clickTarget = value.click_target;
  if (
    clickTarget !== "cv" &&
    clickTarget !== "linkedin" &&
    clickTarget !== "email" &&
    clickTarget !== "project"
  ) {
    throw new AnalyticsInputError();
  }

  let clickTargetId: string | null = null;
  if (clickTarget === "project") {
    if (typeof value.click_target_id !== "string" || !PROJECT_SLUG.test(value.click_target_id)) {
      throw new AnalyticsInputError();
    }
    clickTargetId = value.click_target_id;
  } else if (value.click_target_id !== undefined) {
    throw new AnalyticsInputError();
  }

  return {
    event_type: "click",
    visitor_id: value.visitor_id.toLowerCase(),
    page_path: value.page_path,
    referrer_host: referrerHost,
    device_type: value.device_type,
    click_target: clickTarget,
    click_target_id: clickTargetId,
  };
}

export async function hashVisitorId(visitorId: string, secret: string): Promise<string> {
  const secretBytes = new TextEncoder().encode(secret);
  if (secretBytes.byteLength < 32) {
    throw new Error("Analytics hash secret is not configured securely.");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const message = new TextEncoder().encode(`portfolio-analytics:visitor:${visitorId}`);
  const signature = await crypto.subtle.sign("HMAC", key, message);
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export function toAnalyticsInsert(
  event: ValidatedAnalyticsEvent,
  visitorHash: string,
): AnalyticsInsert {
  if (!VISITOR_HASH.test(visitorHash)) {
    throw new Error("Analytics visitor hash is invalid.");
  }

  return {
    event_type: event.event_type,
    visitor_hash: visitorHash,
    page_path: event.page_path,
    referrer_host: event.referrer_host,
    device_type: event.device_type,
    click_target: event.click_target,
    click_target_id: event.click_target_id,
  };
}
