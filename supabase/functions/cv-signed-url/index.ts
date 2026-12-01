import { createClient } from "npm:@supabase/supabase-js@2";

const PROFILE_ID = 1;
const CV_BUCKET = "cv";
const SIGNED_URL_TTL_SECONDS = 300;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type ProfileCv = {
  cv_visible: boolean;
  cv_path: string | null;
  cv_path_en?: string | null;
};

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function getBearerToken(request: Request): string | null {
  const authorization = request.headers.get("Authorization");
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  let language: "fr" | "en" = "fr";
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || !("language" in body)) {
      return jsonResponse(400, { error: "Invalid language" });
    }
    const requestedLanguage = (body as { language?: unknown }).language;
    if (requestedLanguage !== "fr" && requestedLanguage !== "en") {
      return jsonResponse(400, { error: "Invalid language" });
    }
    language = requestedLanguage;
  } catch {
    return jsonResponse(400, { error: "Invalid request body" });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("CV signing is missing server configuration");
    return jsonResponse(500, { error: "CV service unavailable" });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    let isAdmin = false;
    const token = getBearerToken(request);

    if (token) {
      const { data: authData, error: authError } = await supabase.auth.getUser(token);
      if (!authError && authData.user) {
        const { data: adminRole, error: roleError } = await supabase
          .from("user_roles")
          .select("user_id")
          .eq("user_id", authData.user.id)
          .eq("role", "admin")
          .maybeSingle();

        if (roleError) {
          console.error("CV signing could not verify the administrator role", roleError.code);
          return jsonResponse(500, { error: "CV service unavailable" });
        }

        isAdmin = Boolean(adminRole);
      }
    }

    let { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select(language === "en" ? "cv_visible, cv_path, cv_path_en" : "cv_visible, cv_path")
      .eq("id", PROFILE_ID)
      .maybeSingle();

    if (language === "en" && ["42703", "PGRST204"].includes(profileError?.code ?? "")) {
      console.warn("English CV column is not available yet; using the French CV.");
      const legacyProfile = await supabase
        .from("profiles")
        .select("cv_visible, cv_path")
        .eq("id", PROFILE_ID)
        .maybeSingle();
      profile = legacyProfile.data;
      profileError = legacyProfile.error;
    }

    if (profileError) {
      console.error("CV signing could not read profile settings", profileError.code);
      return jsonResponse(500, { error: "CV service unavailable" });
    }

    const cv = profile as ProfileCv | null;
    const cvPath = language === "en" ? cv?.cv_path_en : cv?.cv_path;
    if (!cvPath || (!cv?.cv_visible && !isAdmin)) {
      return jsonResponse(404, { error: "CV unavailable" });
    }

    if (!cvPath.startsWith("cv/") || cvPath.split("/").includes("..")) {
      console.error("CV signing found an invalid stored path");
      return jsonResponse(404, { error: "CV unavailable" });
    }

    const { data: signedFile, error: signingError } = await supabase.storage
      .from(CV_BUCKET)
      .createSignedUrl(cvPath, SIGNED_URL_TTL_SECONDS);

    if (signingError || !signedFile?.signedUrl) {
      console.error("CV signing failed", signingError?.name ?? "UnknownError");
      return jsonResponse(500, { error: "CV service unavailable" });
    }

    return jsonResponse(200, {
      url: signedFile.signedUrl,
      expiresIn: SIGNED_URL_TTL_SECONDS,
    });
  } catch (error) {
    console.error("CV signing failed", error instanceof Error ? error.name : "UnknownError");
    return jsonResponse(500, { error: "CV service unavailable" });
  }
});
