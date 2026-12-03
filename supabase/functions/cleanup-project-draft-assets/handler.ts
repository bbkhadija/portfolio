import { runProjectDraftAssetCleanup, type CleanupAdapter } from "./core.ts";

type AuthenticationResult =
  { ok: true; adminId: string } | { ok: false; error: string; status: number };

export function createCleanupHandler(dependencies: {
  authenticate: (request: Request) => Promise<AuthenticationResult>;
  createAdapter: () => Promise<CleanupAdapter>;
  cleanupEnabled: boolean;
  newRunId?: () => string;
}) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };

  const jsonResponse = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        ...corsHeaders,
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    });

  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== "POST") {
      return jsonResponse(405, { error: "Method not allowed" });
    }

    let authentication: AuthenticationResult;
    try {
      authentication = await dependencies.authenticate(request);
    } catch {
      return jsonResponse(503, { error: "Authentication service unavailable" });
    }
    if (!authentication.ok) {
      return jsonResponse(authentication.status, { error: authentication.error });
    }

    let body: Record<string, unknown> = {};
    try {
      const text = await request.text();
      if (text.length > 1024) return jsonResponse(413, { error: "Request body too large" });
      if (text.trim()) {
        const parsed: unknown = JSON.parse(text);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          return jsonResponse(400, { error: "Invalid request body" });
        }
        body = parsed as Record<string, unknown>;
      }
    } catch {
      return jsonResponse(400, { error: "Invalid request body" });
    }

    const keys = Object.keys(body);
    if (keys.some((key) => key !== "dry_run")) {
      return jsonResponse(400, { error: "Only dry_run is accepted" });
    }
    if (body["dry_run"] !== undefined && typeof body["dry_run"] !== "boolean") {
      return jsonResponse(400, { error: "dry_run must be a boolean" });
    }

    const dryRun = body["dry_run"] !== false;
    if (!dryRun && !dependencies.cleanupEnabled) {
      return jsonResponse(403, { error: "Live cleanup is disabled on this server" });
    }

    try {
      const adapter = await dependencies.createAdapter();
      const report = await runProjectDraftAssetCleanup({
        adapter,
        adminId: authentication.adminId,
        dryRun,
        runId: (dependencies.newRunId ?? (() => crypto.randomUUID()))(),
      });
      return jsonResponse(200, report);
    } catch {
      return jsonResponse(503, { error: "Project draft asset cleanup is unavailable" });
    }
  };
}
