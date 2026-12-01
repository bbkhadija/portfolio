import { createClient } from "npm:@supabase/supabase-js@2";

const PROFILE_ID = 1;
const SETTINGS_ID = 1;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type PhoneSettings = { show_phone: boolean };
type ProfilePhone = { phone: string | null };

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

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Public contact phone is missing server configuration");
    return jsonResponse(500, { error: "Contact service unavailable" });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: settings, error: settingsError } = await supabase
      .from("site_settings")
      .select("show_phone")
      .eq("id", SETTINGS_ID)
      .maybeSingle();
    if (settingsError) {
      console.error("Public contact phone could not read visibility setting", settingsError.code);
      return jsonResponse(500, { error: "Contact service unavailable" });
    }

    const phoneSettings = settings as PhoneSettings | null;
    if (!phoneSettings) {
      console.error("Public contact phone could not find site settings");
      return jsonResponse(500, { error: "Contact service unavailable" });
    }

    if (!phoneSettings.show_phone) {
      return jsonResponse(200, { phone: null });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("phone")
      .eq("id", PROFILE_ID)
      .maybeSingle();
    if (profileError) {
      console.error("Public contact phone could not read profile", profileError.code);
      return jsonResponse(500, { error: "Contact service unavailable" });
    }

    const phone = (profile as ProfilePhone | null)?.phone?.trim();
    if (!phone) {
      console.error("Public contact phone is enabled but no profile phone is configured");
      return jsonResponse(503, { error: "Contact phone unavailable" });
    }

    return jsonResponse(200, { phone });
  } catch (error) {
    console.error(
      "Public contact phone request failed",
      error instanceof Error ? error.name : "UnknownError",
    );
    return jsonResponse(500, { error: "Contact service unavailable" });
  }
});
