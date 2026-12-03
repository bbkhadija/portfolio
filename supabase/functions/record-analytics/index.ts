import { createClient } from "npm:@supabase/supabase-js@2";
import { hashVisitorId, type AnalyticsInsert } from "./core.ts";
import { createRecordAnalyticsHandler } from "./handler.ts";

function allowedOriginsFromEnvironment(value: string | undefined): Set<string> {
  if (!value) return new Set();

  const entries = value.split(",").map((origin) => origin.trim());
  if (entries.some((origin) => !origin)) return new Set();

  const origins = new Set<string>();
  for (const entry of entries) {
    try {
      const url = new URL(entry);
      const isLocalHttp =
        url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
      if (
        (url.protocol !== "https:" && !isLocalHttp) ||
        url.origin !== entry ||
        url.username ||
        url.password
      ) {
        return new Set();
      }
      origins.add(url.origin);
    } catch {
      return new Set();
    }
  }
  return origins;
}

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const hashSecret = Deno.env.get("ANALYTICS_HASH_SECRET") ?? "";
const allowedOrigins = allowedOriginsFromEnvironment(Deno.env.get("ANALYTICS_ALLOWED_ORIGINS"));
const isConfigured =
  Boolean(supabaseUrl && serviceRoleKey) &&
  new TextEncoder().encode(hashSecret).byteLength >= 32 &&
  allowedOrigins.size > 0;
const service =
  supabaseUrl && serviceRoleKey
    ? createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

if (!isConfigured) {
  console.error("Analytics endpoint is missing server configuration.");
}

Deno.serve(
  createRecordAnalyticsHandler({
    allowedOrigins,
    isConfigured,
    hashVisitorId: (visitorId) => hashVisitorId(visitorId, hashSecret),
    async insertEvent(event: AnalyticsInsert) {
      if (!service) throw new Error("Analytics database client is unavailable.");
      const { error } = await service.from("analytics_events").insert(event);
      if (error) {
        console.error("Analytics event insert failed", error.code ?? "unknown");
        throw new Error("Analytics event insert failed.");
      }
    },
  }),
);
