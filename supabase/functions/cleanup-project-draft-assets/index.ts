import { createClient } from "npm:@supabase/supabase-js@2";
import { createCleanupHandler } from "./handler.ts";
import {
  type ClaimResult,
  type ClaimRecoveryResult,
  type CleanupAdapter,
  type CleanupClaim,
  type ClaimValidation,
  isCleanupCandidatePath,
} from "./core.ts";
import { createPrivateDraftAssetStorageAdapter } from "./storage-adapter.ts";

function getBearerToken(request: Request): string | null {
  const match = request.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function authenticateAdmin(
  request: Request,
): Promise<{ ok: true; adminId: string } | { ok: false; error: string; status: number }> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!supabaseUrl || !anonKey) {
    return { ok: false, error: "Cleanup authentication is unavailable", status: 503 };
  }

  const token = getBearerToken(request);
  if (!token) return { ok: false, error: "Authentication required", status: 401 };

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) {
    return { ok: false, error: "Authentication required", status: 401 };
  }

  const { data: isAdmin, error: roleError } = await userClient.rpc("is_admin");
  if (roleError) {
    console.error("Cleanup could not verify administrator status", roleError.code);
    return { ok: false, error: "Administrator verification unavailable", status: 503 };
  }
  if (isAdmin !== true) {
    return { ok: false, error: "Administrator access required", status: 403 };
  }

  return { ok: true, adminId: authData.user.id };
}

function readClaimResult(value: unknown): ClaimResult {
  if (!isRecord(value)) {
    return {
      status: "error",
      claimToken: null,
      reason: null,
      error: "invalid_claim_response",
    };
  }
  const status = value.status;
  const allowedStatuses = ["claimed", "protected", "already_claimed", "invalid_path"];
  if (typeof status !== "string" || !allowedStatuses.includes(status)) {
    return {
      status: "error",
      claimToken: null,
      reason: null,
      error: "invalid_claim_status",
    };
  }
  return {
    status: status as ClaimResult["status"],
    claimToken: typeof value.claim_token === "string" ? value.claim_token : null,
    reason: typeof value.reason === "string" ? value.reason : null,
    error: null,
  };
}

function readClaimValidation(value: unknown): ClaimValidation {
  if (!isRecord(value)) {
    return { safe: false, reason: null, error: "invalid_validation_response" };
  }
  return {
    safe: value.status === "safe",
    reason: typeof value.reason === "string" ? value.reason : null,
    error: typeof value.status === "string" ? null : "invalid_validation_status",
  };
}

function readClaimRecovery(value: unknown): ClaimRecoveryResult {
  const statuses = [
    "released",
    "finalized",
    "recover_delete",
    "protected",
    "in_progress",
    "already_finalized",
  ];
  if (!isRecord(value) || typeof value.status !== "string" || !statuses.includes(value.status)) {
    return {
      status: "error",
      recoveryToken: null,
      reason: null,
      error: "invalid_recovery_response",
    };
  }
  return {
    status: value.status as Exclude<ClaimRecoveryResult["status"], "error">,
    recoveryToken: typeof value.recovery_token === "string" ? value.recovery_token : null,
    reason: typeof value.reason === "string" ? value.reason : null,
    error: null,
  };
}

function readClaimPage(
  value: unknown,
  adminId: string,
): { claims: CleanupClaim[]; error: string | null } {
  if (!Array.isArray(value)) return { claims: [], error: "invalid_claim_page" };

  const claims: CleanupClaim[] = [];
  for (const entry of value) {
    if (
      !isRecord(entry) ||
      typeof entry.storage_path !== "string" ||
      !isCleanupCandidatePath(entry.storage_path) ||
      entry.storage_path.split("/", 1)[0] !== adminId ||
      typeof entry.claim_token !== "string" ||
      (entry.claim_state !== "claimed" && entry.claim_state !== "deleting") ||
      typeof entry.claimed_at !== "string"
    ) {
      return { claims: [], error: "invalid_claim_record" };
    }
    claims.push({
      storagePath: entry.storage_path,
      claimToken: entry.claim_token,
      state: entry.claim_state,
      claimedAt: entry.claimed_at,
    });
  }
  return { claims, error: null };
}

async function createServiceAdapter(): Promise<CleanupAdapter> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing server-side Supabase configuration");
  }

  const service = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const storage = createPrivateDraftAssetStorageAdapter(service.storage);

  return {
    async ensureCoordinationReady() {
      const { data, error } = await service.rpc("project_draft_asset_cleanup_ready");
      if (error || data !== true) return error?.code ?? "cleanup_coordination_unavailable";
      return null;
    },
    list: storage.list,
    async inspectReferences(storagePath) {
      const [coverResult, galleryResult, leaseResult] = await Promise.all([
        service.from("project_drafts").select("id").eq("cover_private_path", storagePath).limit(1),
        service.from("project_draft_images").select("id").eq("private_path", storagePath).limit(1),
        service
          .from("project_draft_asset_leases")
          .select("storage_path")
          .eq("storage_path", storagePath)
          .gt("expires_at", new Date().toISOString())
          .limit(1),
      ]);
      const queryError = coverResult.error ?? galleryResult.error ?? leaseResult.error;
      if (queryError) {
        return {
          coverReferenced: false,
          galleryReferenced: false,
          activeLease: false,
          error: queryError.code ?? "reference_query_failed",
        };
      }
      return {
        coverReferenced: (coverResult.data ?? []).length > 0,
        galleryReferenced: (galleryResult.data ?? []).length > 0,
        activeLease: (leaseResult.data ?? []).length > 0,
        error: null,
      };
    },
    async claim(storagePath, adminId) {
      const { data, error } = await service.rpc("claim_project_draft_asset_cleanup", {
        p_storage_path: storagePath,
        p_admin_id: adminId,
      });
      return error
        ? {
            status: "error",
            claimToken: null,
            reason: null,
            error: error.code ?? "cleanup_claim_failed",
          }
        : readClaimResult(data);
    },
    async validateClaim(storagePath, claimToken, adminId) {
      const { data, error } = await service.rpc("validate_project_draft_asset_cleanup_claim", {
        p_storage_path: storagePath,
        p_claim_token: claimToken,
        p_admin_id: adminId,
      });
      if (error)
        return { safe: false, reason: null, error: error.code ?? "claim_validation_failed" };
      return readClaimValidation(data);
    },
    async beginDelete(storagePath, claimToken, adminId) {
      const { data, error } = await service.rpc("begin_project_draft_asset_cleanup_delete", {
        p_storage_path: storagePath,
        p_claim_token: claimToken,
        p_admin_id: adminId,
      });
      if (error)
        return { safe: false, reason: null, error: error.code ?? "delete_claim_start_failed" };
      return readClaimValidation(data);
    },
    async completeDelete(storagePath, claimToken, adminId) {
      const { data, error } = await service.rpc("complete_project_draft_asset_cleanup_delete", {
        p_storage_path: storagePath,
        p_claim_token: claimToken,
        p_admin_id: adminId,
      });
      if (error) return error.code ?? "delete_claim_finalize_failed";
      return data === true ? null : "delete_claim_finalize_not_confirmed";
    },
    async listClaimsForRecovery(adminId, afterPath) {
      const { data, error } = await service.rpc("list_project_draft_asset_cleanup_claims", {
        p_admin_id: adminId,
        p_after_path: afterPath,
        p_limit: 100,
      });
      if (error) return { claims: [], error: error.code ?? "claim_recovery_listing_failed" };
      return readClaimPage(data, adminId);
    },
    async recoverClaim(storagePath, claimToken, adminId, objectInfo) {
      const { data, error } = await service.rpc("recover_project_draft_asset_cleanup_claim", {
        p_storage_path: storagePath,
        p_claim_token: claimToken,
        p_admin_id: adminId,
        p_object_exists: objectInfo.exists,
        p_object_created_at: objectInfo.createdAt,
      });
      return error
        ? {
            status: "error",
            recoveryToken: null,
            reason: null,
            error: error.code ?? "claim_recovery_failed",
          }
        : readClaimRecovery(data);
    },
    async completeRecovery(storagePath, claimToken, recoveryToken, adminId) {
      const { data, error } = await service.rpc("complete_project_draft_asset_cleanup_recovery", {
        p_storage_path: storagePath,
        p_claim_token: claimToken,
        p_recovery_token: recoveryToken,
        p_admin_id: adminId,
      });
      if (error) return error.code ?? "recovery_claim_finalize_failed";
      return data === true ? null : "recovery_claim_finalize_not_confirmed";
    },
    getObjectInfo: storage.getObjectInfo,
    remove: storage.remove,
    async releaseClaim(storagePath, claimToken, adminId) {
      const { data, error } = await service.rpc("release_project_draft_asset_cleanup_claim", {
        p_storage_path: storagePath,
        p_claim_token: claimToken,
        p_admin_id: adminId,
      });
      if (error) return error.code ?? "claim_release_failed";
      return data === true ? null : "claim_release_not_confirmed";
    },
    async writeAudit(event) {
      const { error } = await service.from("project_draft_asset_cleanup_audit").insert({
        run_id: event.runId,
        storage_path: event.storagePath,
        detected_at: event.detectedAt,
        reason: event.reason,
        mode: event.mode,
        result: event.result,
        admin_id: event.adminId,
      });
      return error?.code ?? null;
    },
    log(event) {
      console.info(JSON.stringify({ event: "project_draft_asset_cleanup", ...event }));
    },
  };
}

const handler = createCleanupHandler({
  authenticate: authenticateAdmin,
  createAdapter: createServiceAdapter,
  cleanupEnabled: Deno.env.get("CLEANUP_ENABLED") === "true",
});

Deno.serve(handler);
