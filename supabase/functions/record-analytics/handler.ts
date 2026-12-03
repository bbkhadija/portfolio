import {
  AnalyticsInputError,
  toAnalyticsInsert,
  validateAnalyticsEvent,
  type AnalyticsInsert,
} from "./core.ts";

const MAX_BODY_BYTES = 8 * 1024;
const JSON_CONTENT_TYPE = "application/json";

type HandlerDependencies = {
  allowedOrigins: ReadonlySet<string>;
  isConfigured: boolean;
  hashVisitorId: (visitorId: string) => Promise<string>;
  insertEvent: (event: AnalyticsInsert) => Promise<void>;
};

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
}

function jsonResponse(status: number, body: Record<string, unknown>, origin?: string): Response {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  if (origin) {
    for (const [name, value] of Object.entries(corsHeaders(origin))) {
      headers.set(name, value);
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}

type BodyResult = { ok: true; text: string } | { ok: false; status: 400 | 413 };

async function readBoundedBody(request: Request): Promise<BodyResult> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) return { ok: false, status: 400 };
    if (Number(contentLength) > MAX_BODY_BYTES) return { ok: false, status: 413 };
  }

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400 };

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }

    const body = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(body) };
  } catch {
    return { ok: false, status: 400 };
  } finally {
    reader.releaseLock();
  }
}

export function createRecordAnalyticsHandler(dependencies: HandlerDependencies) {
  return async (request: Request): Promise<Response> => {
    const originHeader = request.headers.get("origin");
    const origin =
      originHeader && dependencies.allowedOrigins.has(originHeader) ? originHeader : undefined;

    if (request.method !== "POST" && request.method !== "OPTIONS") {
      return jsonResponse(405, { error: "Method not allowed." }, origin);
    }
    if (!origin) return jsonResponse(403, { error: "Origin not allowed." });

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (!dependencies.isConfigured) {
      return jsonResponse(503, { error: "Analytics service unavailable." }, origin);
    }

    const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
    if (contentType !== JSON_CONTENT_TYPE) {
      return jsonResponse(415, { error: "Expected a JSON request." }, origin);
    }

    const bodyResult = await readBoundedBody(request);
    if (!bodyResult.ok) {
      const error = bodyResult.status === 413 ? "Request body too large." : "Invalid request body.";
      return jsonResponse(bodyResult.status, { error }, origin);
    }

    let body: unknown;
    try {
      body = JSON.parse(bodyResult.text);
    } catch {
      return jsonResponse(400, { error: "Invalid request body." }, origin);
    }

    let event: ReturnType<typeof validateAnalyticsEvent>;
    try {
      event = validateAnalyticsEvent(body);
    } catch (error) {
      if (error instanceof AnalyticsInputError) {
        return jsonResponse(400, { error: "Invalid analytics event." }, origin);
      }
      console.error("Analytics event validation failed.");
      return jsonResponse(503, { error: "Analytics service unavailable." }, origin);
    }

    try {
      const visitorHash = await dependencies.hashVisitorId(event.visitor_id);
      const insert = toAnalyticsInsert(event, visitorHash);
      await dependencies.insertEvent(insert);
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    } catch {
      console.error("Analytics event processing failed.");
      return jsonResponse(503, { error: "Analytics service unavailable." }, origin);
    }
  };
}
