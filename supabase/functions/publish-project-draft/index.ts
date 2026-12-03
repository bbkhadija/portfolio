import { createClient } from "npm:@supabase/supabase-js@2";
import {
  classifyDraftLoadFailure,
  PRIVATE_BUCKET,
  PUBLIC_BUCKET,
  type DraftForPublication,
  type DraftImageForPublication,
  type PrivateAssetManifestEntry,
  type PublicationAdapter,
  type PublicationReceipt,
} from "./core.ts";
import { createPublishProjectDraftHandler } from "./handler.ts";

function bearerToken(request: Request): string | null {
  return request.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? null;
}

async function authenticateAdmin(
  request: Request,
): Promise<{ ok: true; adminId: string } | { ok: false; error: string; status: number }> {
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const token = bearerToken(request);
  if (!url || !anonKey) {
    return { ok: false, error: "Authentication is unavailable.", status: 503 };
  }
  if (!token) return { ok: false, error: "Authentication required.", status: 401 };

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) {
    return { ok: false, error: "Authentication required.", status: 401 };
  }

  const { data: isAdmin, error: roleError } = await userClient.rpc("is_admin");
  if (roleError) {
    console.error("Publication administrator verification failed", roleError.code);
    return { ok: false, error: "Administrator verification is unavailable.", status: 503 };
  }
  if (isAdmin !== true) {
    return { ok: false, error: "Administrator access required.", status: 403 };
  }
  return { ok: true, adminId: userData.user.id };
}

async function createServiceAdapter(): Promise<PublicationAdapter> {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) throw new Error("Missing server-side Supabase configuration.");

  const service = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  return {
    async loadDraft(draftId) {
      const { data: draft, error: draftError } = await service
        .from("project_drafts")
        .select(
          "id,project_id,created_by,draft_version,cover_source,cover_url,cover_private_path,slug",
        )
        .eq("id", draftId)
        .single();
      if (draftError || !draft) {
        const failure = classifyDraftLoadFailure(draftError, !draft);
        console.error("Project draft load failed", {
          kind: failure.kind,
          code: failure.diagnostic.code,
          message: failure.diagnostic.message,
          details: failure.diagnostic.details,
        });
        throw new Error(failure.message);
      }

      const { data: images, error: imagesError } = await service
        .from("project_draft_images")
        .select("id,source_kind,published_image_id,private_path,external_url")
        .eq("draft_id", draftId)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });
      if (imagesError) throw new Error("The draft gallery could not be loaded.");

      return {
        draft: draft as DraftForPublication,
        images: (images ?? []) as DraftImageForPublication[],
        projectSlug: draft.slug,
      };
    },
    async copyPrivateAsset(sourcePath, targetPath) {
      const { data: blob, error: downloadError } = await service.storage
        .from(PRIVATE_BUCKET)
        .download(sourcePath);
      if (downloadError || !blob) {
        throw new Error("A private draft image could not be read; publication was not committed.");
      }
      if (!blob.type.startsWith("image/")) {
        throw new Error("A draft asset is not an image; publication was not committed.");
      }

      const { error: uploadError } = await service.storage
        .from(PUBLIC_BUCKET)
        .upload(targetPath, blob, {
          upsert: true,
          contentType: blob.type,
          cacheControl: "31536000",
        });
      if (uploadError) {
        throw new Error("A public image copy failed; retry publication to resume safely.");
      }
      const { data } = service.storage.from(PUBLIC_BUCKET).getPublicUrl(targetPath);
      return data.publicUrl;
    },
    async publish(draftId, adminId, expectedVersion, privateAssets) {
      const { data, error } = await service.rpc("publish_project_draft", {
        p_draft_id: draftId,
        p_admin_id: adminId,
        p_expected_draft_version: expectedVersion,
        p_private_assets: privateAssets as PrivateAssetManifestEntry[],
      });
      if (error || !data || typeof data !== "object") {
        console.error("Project draft publication RPC failed", error?.code ?? "empty_response");
        throw new Error("The publication transaction failed.");
      }
      return data as PublicationReceipt;
    },
  };
}

Deno.serve(
  createPublishProjectDraftHandler({
    authenticate: authenticateAdmin,
    createAdapter: createServiceAdapter,
  }),
);
