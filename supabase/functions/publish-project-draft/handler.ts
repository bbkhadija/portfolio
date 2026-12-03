import { publishDraft, type PublicationAdapter } from "./core.ts";

type AuthenticationResult =
  { ok: true; adminId: string } | { ok: false; error: string; status: number };

export function createPublishProjectDraftHandler(dependencies: {
  authenticate: (request: Request) => Promise<AuthenticationResult>;
  createAdapter: () => Promise<PublicationAdapter>;
}) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  const respond = (status: number, body: Record<string, unknown>) =>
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
    if (request.method !== "POST") return respond(405, { error: "Method not allowed" });

    let authentication: AuthenticationResult;
    try {
      authentication = await dependencies.authenticate(request);
    } catch {
      return respond(503, { error: "Administrator verification is unavailable." });
    }
    if (!authentication.ok) {
      return respond(authentication.status, { error: authentication.error });
    }

    let body: unknown;
    try {
      const text = await request.text();
      if (text.length > 4096) return respond(413, { error: "Request body too large." });
      body = JSON.parse(text);
    } catch {
      return respond(400, { error: "Invalid request body." });
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body) ||
      Object.keys(body).length !== 1 ||
      typeof (body as { draft_id?: unknown }).draft_id !== "string"
    ) {
      return respond(400, { error: "Only a draft_id is accepted." });
    }

    try {
      const adapter = await dependencies.createAdapter();
      const receipt = await publishDraft(
        adapter,
        (body as { draft_id: string }).draft_id,
        authentication.adminId,
      );
      return respond(200, { receipt });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Publication failed.";
      console.error("Project draft publication failed", message);
      return respond(409, { error: message });
    }
  };
}
