import { requireSupabase } from "./supabase";

const VISITOR_STORAGE_KEY = "portfolio.analytics.visitor-id";
const VISITOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REFERRER_HOST =
  /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;
const PROJECT_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PAGE_RESET_PATH = "/reinitialiser-mot-de-passe";

export type AnalyticsDeviceType = "mobile" | "tablet" | "desktop" | "unknown";
export type AnalyticsClickTarget = "cv" | "linkedin" | "email" | "project";

type AnalyticsBaseEvent = {
  visitor_id: string;
  page_path: string;
  referrer_host: string | null;
  device_type: AnalyticsDeviceType;
};

export type AnalyticsRequest =
  | (AnalyticsBaseEvent & { event_type: "page_view" })
  | (AnalyticsBaseEvent & {
      event_type: "click";
      click_target: "cv" | "linkedin" | "email";
    })
  | (AnalyticsBaseEvent & {
      event_type: "click";
      click_target: "project";
      click_target_id: string;
    });

type AnalyticsClientDependencies = {
  isBrowser: () => boolean;
  getStorage: () => Pick<Storage, "getItem" | "setItem">;
  randomUUID: () => string;
  getDeviceType: () => AnalyticsDeviceType;
  getReferrerHost: () => string | null;
  invoke: (event: AnalyticsRequest) => Promise<void>;
};

function isPublicPagePath(path: string): boolean {
  if (
    Array.from(path).length < 1 ||
    Array.from(path).length > 2048 ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    /[?#\s\\]/u.test(path)
  ) {
    return false;
  }

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(path);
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

  try {
    const url = new URL(decodedPath, "https://analytics.invalid");
    const normalizedPath = url.pathname.toLowerCase();
    return (
      url.origin === "https://analytics.invalid" &&
      !url.search &&
      !url.hash &&
      !normalizedPath.startsWith("/admin") &&
      normalizedPath !== PAGE_RESET_PATH
    );
  } catch {
    return false;
  }
}

function isReferrerHost(value: string): boolean {
  return (
    value === value.toLowerCase() &&
    Array.from(value).length <= 253 &&
    REFERRER_HOST.test(value) &&
    !/^[0-9.]+$/.test(value)
  );
}

function browserDeviceType(): AnalyticsDeviceType {
  const userAgent = window.navigator.userAgent;
  if (!userAgent) return "unknown";
  if (/(ipad|tablet|playbook|silk)|(android(?!.*mobile))/i.test(userAgent)) return "tablet";
  if (/(mobi|iphone|ipod|android)/i.test(userAgent)) return "mobile";
  return "desktop";
}

function browserReferrerHost(): string | null {
  const referrer = document.referrer;
  if (!referrer) return null;

  try {
    const hostname = new URL(referrer).hostname.toLowerCase();
    return isReferrerHost(hostname) ? hostname : null;
  } catch {
    return null;
  }
}

function browserRandomUUID(): string {
  if (typeof window.crypto.randomUUID !== "function") {
    throw new Error("Secure visitor ID generation is unavailable.");
  }
  return window.crypto.randomUUID();
}

async function invokeAnalytics(event: AnalyticsRequest): Promise<void> {
  const { error } = await requireSupabase().functions.invoke("record-analytics", {
    body: event,
  });
  if (error) throw new Error("Analytics event could not be recorded.");
}

export function createAnalyticsClient(dependencies: AnalyticsClientDependencies) {
  let visitorId: string | null = null;
  let lastPageViewKey: string | null = null;

  function getVisitorId(): string {
    if (visitorId) return visitorId;

    try {
      const storage = dependencies.getStorage();
      const storedId = storage.getItem(VISITOR_STORAGE_KEY);
      if (storedId && VISITOR_ID.test(storedId)) {
        visitorId = storedId.toLowerCase();
        if (visitorId !== storedId) storage.setItem(VISITOR_STORAGE_KEY, visitorId);
        return visitorId;
      }

      const generatedId = dependencies.randomUUID();
      if (!VISITOR_ID.test(generatedId)) {
        throw new Error("Generated visitor ID is invalid.");
      }
      visitorId = generatedId.toLowerCase();
      storage.setItem(VISITOR_STORAGE_KEY, visitorId);
      return visitorId;
    } catch {
      throw new Error("Analytics visitor storage is unavailable.");
    }
  }

  function createBaseEvent(pagePath: string): AnalyticsBaseEvent {
    return {
      visitor_id: getVisitorId(),
      page_path: pagePath,
      referrer_host: dependencies.getReferrerHost(),
      device_type: dependencies.getDeviceType(),
    };
  }

  async function recordPageView(pagePath: string, navigationId: string): Promise<boolean> {
    if (!dependencies.isBrowser() || !isPublicPagePath(pagePath)) return false;
    if (!navigationId.trim()) throw new Error("A navigation ID is required for analytics.");

    const pageViewKey = `${navigationId}\u0000${pagePath}`;
    if (lastPageViewKey === pageViewKey) return false;
    lastPageViewKey = pageViewKey;

    await dependencies.invoke({
      event_type: "page_view",
      ...createBaseEvent(pagePath),
    });
    return true;
  }

  async function recordClick(
    target: AnalyticsClickTarget,
    pagePath: string,
    projectSlug?: string,
  ): Promise<boolean> {
    if (!dependencies.isBrowser() || !isPublicPagePath(pagePath)) return false;
    if (target !== "cv" && target !== "linkedin" && target !== "email" && target !== "project") {
      throw new Error("Analytics click target is invalid.");
    }

    const baseEvent = createBaseEvent(pagePath);
    if (target === "project") {
      if (!projectSlug || !PROJECT_SLUG.test(projectSlug)) {
        throw new Error("Analytics project click requires a valid project slug.");
      }
      await dependencies.invoke({
        event_type: "click",
        ...baseEvent,
        click_target: target,
        click_target_id: projectSlug,
      });
      return true;
    }

    if (projectSlug !== undefined) {
      throw new Error("Only project clicks can include a project slug.");
    }
    await dependencies.invoke({
      event_type: "click",
      ...baseEvent,
      click_target: target,
    });
    return true;
  }

  return { recordPageView, recordClick };
}

const analyticsClient = createAnalyticsClient({
  isBrowser: () => typeof window !== "undefined",
  getStorage: () => window.localStorage,
  randomUUID: browserRandomUUID,
  getDeviceType: browserDeviceType,
  getReferrerHost: browserReferrerHost,
  invoke: invokeAnalytics,
});

export const recordPageView = analyticsClient.recordPageView;
export const recordAnalyticsClick = analyticsClient.recordClick;

export function trackAnalyticsClick(target: AnalyticsClickTarget, projectSlug?: string): void {
  if (typeof window === "undefined") return;

  void recordAnalyticsClick(target, window.location.pathname, projectSlug).catch(() => {
    console.error("Analytics click collection failed.");
  });
}
