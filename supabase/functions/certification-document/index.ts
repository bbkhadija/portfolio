import { createClient } from "npm:@supabase/supabase-js@2";
import { createCertificationDocumentHandler } from "./handler.ts";

const BUCKET = "certification-documents";
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const publicKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const publicClient =
  supabaseUrl && publicKey
    ? createClient(supabaseUrl, publicKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;
const service =
  supabaseUrl && serviceRoleKey
    ? createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

if (!publicClient || !service) {
  console.error("Certification document service is missing server configuration.");
}

Deno.serve(
  createCertificationDocumentHandler({
    async loadCertification(id) {
      if (!publicClient) throw new Error("Missing server-side Supabase configuration.");
      // Public-key reads remain subject to the existing published-row RLS policy.
      const { data, error } = await publicClient
        .from("certifications")
        .select("published,document_path")
        .eq("id", id)
        .eq("published", true)
        .maybeSingle();
      if (error) {
        console.error("Certification lookup failed", error.code);
        throw new Error("Certification lookup failed.");
      }
      return data;
    },
    async createSignedUrl(path, expiresIn, downloadName) {
      if (!service) throw new Error("Missing server-side Supabase configuration.");
      const { data, error } = await service.storage
        .from(BUCKET)
        .createSignedUrl(path, expiresIn, { download: downloadName ?? false });
      if (error || !data?.signedUrl) {
        console.error("Certification signed URL creation failed", error?.name ?? "UnknownError");
        throw new Error("Signed URL creation failed.");
      }
      return data.signedUrl;
    },
  }),
);
