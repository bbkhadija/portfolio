export const PROJECT_DRAFT_ASSETS_BUCKET = "project-draft-assets";
export const MINIMUM_FILE_AGE_MS = 24 * 60 * 60 * 1000;
export const STORAGE_PAGE_SIZE = 100;
const MAX_RETURNED_RESULTS = 2000;
const UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const CANDIDATE_PATH = new RegExp(
  `^${UUID_PATTERN}/${UUID_PATTERN}/[0-9]+-[a-z0-9]{6}\\.[a-z0-9]{1,10}$`,
);

export type StorageListEntry = {
  name: string;
  id: string | null;
  created_at: string | null;
};

export type CleanupEvent = {
  runId: string;
  storagePath: string;
  detectedAt: string;
  reason: string;
  mode: "dry_run" | "live";
  result: string;
  adminId: string;
};

export type ReferenceCheck = {
  coverReferenced: boolean;
  galleryReferenced: boolean;
  activeLease: boolean;
  error: string | null;
};

export type ClaimResult = {
  status: "claimed" | "protected" | "already_claimed" | "invalid_path" | "error";
  claimToken: string | null;
  reason: string | null;
  error: string | null;
};

export type ClaimValidation = {
  safe: boolean;
  reason: string | null;
  error: string | null;
};

export type CleanupClaim = {
  storagePath: string;
  claimToken: string;
  state: "claimed" | "deleting";
  claimedAt: string;
};

export type ClaimRecoveryResult = {
  status:
    | "released"
    | "finalized"
    | "recover_delete"
    | "protected"
    | "in_progress"
    | "already_finalized"
    | "error";
  recoveryToken: string | null;
  reason: string | null;
  error: string | null;
};

export type ObjectInfo = {
  exists: boolean;
  createdAt: string | null;
  error: string | null;
};

export interface CleanupAdapter {
  ensureCoordinationReady(): Promise<string | null>;
  list(
    prefix: string,
    limit: number,
    offset: number,
  ): Promise<{ items: StorageListEntry[]; error: string | null }>;
  inspectReferences(storagePath: string): Promise<ReferenceCheck>;
  claim(storagePath: string, adminId: string): Promise<ClaimResult>;
  validateClaim(storagePath: string, claimToken: string, adminId: string): Promise<ClaimValidation>;
  beginDelete(storagePath: string, claimToken: string, adminId: string): Promise<ClaimValidation>;
  completeDelete(storagePath: string, claimToken: string, adminId: string): Promise<string | null>;
  listClaimsForRecovery(
    adminId: string,
    afterPath: string | null,
  ): Promise<{ claims: CleanupClaim[]; error: string | null }>;
  recoverClaim(
    storagePath: string,
    claimToken: string,
    adminId: string,
    objectInfo: ObjectInfo,
  ): Promise<ClaimRecoveryResult>;
  completeRecovery(
    storagePath: string,
    claimToken: string,
    recoveryToken: string,
    adminId: string,
  ): Promise<string | null>;
  getObjectInfo(storagePath: string): Promise<ObjectInfo>;
  remove(storagePath: string): Promise<string | null>;
  releaseClaim(storagePath: string, claimToken: string, adminId: string): Promise<string | null>;
  writeAudit(event: CleanupEvent): Promise<string | null>;
  log(event: CleanupEvent): void;
}

export type CleanupReport = {
  bucket: typeof PROJECT_DRAFT_ASSETS_BUCKET;
  dryRun: boolean;
  scanned: number;
  resultCounts: Record<string, number>;
  results: Array<Pick<CleanupEvent, "storagePath" | "reason" | "result">>;
  resultsTruncated: boolean;
};

export function isCleanupCandidatePath(path: string): boolean {
  return CANDIDATE_PATH.test(path) && !path.includes("\\");
}

function isUuid(value: string): boolean {
  return new RegExp(`^${UUID_PATTERN}$`).test(value);
}

function referenceReason(check: ReferenceCheck): string | null {
  if (check.coverReferenced) return "referenced_by_draft_cover";
  if (check.galleryReferenced) return "referenced_by_private_gallery";
  if (check.activeLease) return "active_lease";
  return null;
}

export async function runProjectDraftAssetCleanup(options: {
  adapter: CleanupAdapter;
  adminId: string;
  dryRun: boolean;
  runId: string;
  now?: () => number;
}): Promise<CleanupReport> {
  const { adapter, adminId, dryRun, runId } = options;
  const now = options.now ?? Date.now;
  const mode = dryRun ? "dry_run" : "live";
  const report: CleanupReport = {
    bucket: PROJECT_DRAFT_ASSETS_BUCKET,
    dryRun,
    scanned: 0,
    resultCounts: {},
    results: [],
    resultsTruncated: false,
  };
  let haltReason: string | null = null;

  const appendResult = (storagePath: string, reason: string, result: string) => {
    report.resultCounts[result] = (report.resultCounts[result] ?? 0) + 1;
    if (report.results.length < MAX_RETURNED_RESULTS) {
      report.results.push({ storagePath, reason, result });
    } else {
      report.resultsTruncated = true;
    }
  };

  const record = async (
    storagePath: string,
    reason: string,
    result: string,
  ): Promise<string | null> => {
    const event: CleanupEvent = {
      runId,
      storagePath,
      detectedAt: new Date(now()).toISOString(),
      reason,
      mode,
      result,
      adminId,
    };
    adapter.log(event);
    const auditError = dryRun ? null : await adapter.writeAudit(event);
    if (auditError) haltReason = "audit_write_failed";
    const finalResult = auditError ? `${result}_audit_failed` : result;
    appendResult(storagePath, auditError ? "audit_write_failed" : reason, finalResult);
    return auditError;
  };

  const recordAfterHalt = (storagePath: string, reason: string) => {
    const event: CleanupEvent = {
      runId,
      storagePath,
      detectedAt: new Date(now()).toISOString(),
      reason,
      mode,
      result: "skipped",
      adminId,
    };
    adapter.log(event);
    appendResult(storagePath, reason, "skipped");
  };

  const auditStarted = async (storagePath: string): Promise<string | null> => {
    const event: CleanupEvent = {
      runId,
      storagePath,
      detectedAt: new Date(now()).toISOString(),
      reason: "candidate_claimed",
      mode,
      result: "delete_started",
      adminId,
    };
    adapter.log(event);
    const error = dryRun ? null : await adapter.writeAudit(event);
    if (error) haltReason = "audit_write_failed";
    return error;
  };

  const releaseUnusedClaim = async (
    storagePath: string,
    claimToken: string,
  ): Promise<string | null> => {
    const releaseError = await adapter.releaseClaim(storagePath, claimToken, adminId);
    if (releaseError) haltReason = "claim_release_failed";
    return releaseError;
  };

  const processFile = async (storagePath: string, listedCreatedAt: string | null) => {
    report.scanned += 1;

    if (haltReason) {
      recordAfterHalt(storagePath, `not_processed_after_${haltReason}`);
      return;
    }

    if (!isCleanupCandidatePath(storagePath)) {
      await record(storagePath, "malformed_or_unexpected_path", "ignored");
      return;
    }

    const listedCreatedAtMs = listedCreatedAt ? Date.parse(listedCreatedAt) : Number.NaN;
    if (!Number.isFinite(listedCreatedAtMs)) {
      await record(storagePath, "creation_time_missing_or_invalid", "ignored");
      return;
    }
    if (now() - listedCreatedAtMs < MINIMUM_FILE_AGE_MS) {
      await record(storagePath, "younger_than_24_hours", "protected");
      return;
    }

    const initialCheck = await adapter.inspectReferences(storagePath);
    if (initialCheck.error) {
      haltReason = "reference_or_lease_query_failed";
      await record(storagePath, "reference_or_lease_query_failed", "skipped_error");
      return;
    }
    const initialProtection = referenceReason(initialCheck);
    if (initialProtection) {
      await record(storagePath, initialProtection, "protected");
      return;
    }

    if (dryRun) {
      await record(storagePath, "old_unreferenced_without_active_lease", "candidate");
      return;
    }

    const claim = await adapter.claim(storagePath, adminId);
    if (claim.error || claim.status === "error") {
      haltReason = "cleanup_claim_failed";
      await record(storagePath, "cleanup_claim_failed", "skipped_error");
      return;
    }
    if (claim.status !== "claimed" || !claim.claimToken) {
      await record(storagePath, claim.reason ?? claim.status, "protected");
      return;
    }

    const afterClaimCheck = await adapter.inspectReferences(storagePath);
    if (afterClaimCheck.error) {
      haltReason = "post_claim_reference_check_failed";
      await record(
        storagePath,
        "post_claim_reference_check_failed_claim_retained",
        "skipped_error",
      );
      return;
    }
    const postClaimProtection = referenceReason(afterClaimCheck);
    if (postClaimProtection) {
      const releaseError = await releaseUnusedClaim(storagePath, claim.claimToken);
      await record(
        storagePath,
        postClaimProtection,
        releaseError ? "protected_claim_retained" : "protected",
      );
      return;
    }

    const validation = await adapter.validateClaim(storagePath, claim.claimToken, adminId);
    if (validation.error) {
      haltReason = "claim_validation_failed";
      await record(storagePath, "claim_validation_failed_claim_retained", "skipped_error");
      return;
    }
    if (!validation.safe) {
      const releaseError = await releaseUnusedClaim(storagePath, claim.claimToken);
      await record(
        storagePath,
        validation.reason ?? "claim_no_longer_safe",
        releaseError ? "protected_claim_retained" : "protected",
      );
      return;
    }

    const latestInfo = await adapter.getObjectInfo(storagePath);
    if (latestInfo.error) {
      haltReason = "storage_age_recheck_failed";
      await record(storagePath, "storage_age_recheck_failed_claim_retained", "skipped_error");
      return;
    }
    if (!latestInfo.exists) {
      const releaseError = await releaseUnusedClaim(storagePath, claim.claimToken);
      await record(
        storagePath,
        "object_no_longer_exists",
        releaseError ? "skipped_claim_retained" : "skipped",
      );
      return;
    }
    const latestCreatedAt = latestInfo.createdAt ? Date.parse(latestInfo.createdAt) : Number.NaN;
    if (!Number.isFinite(latestCreatedAt) || now() - latestCreatedAt < MINIMUM_FILE_AGE_MS) {
      const releaseError = await releaseUnusedClaim(storagePath, claim.claimToken);
      await record(
        storagePath,
        "latest_creation_time_not_old_enough",
        releaseError ? "protected_claim_retained" : "protected",
      );
      return;
    }

    const deletion = await adapter.beginDelete(storagePath, claim.claimToken, adminId);
    if (deletion.error) {
      haltReason = "delete_claim_start_failed";
      await record(storagePath, "delete_claim_start_failed_claim_retained", "skipped_error");
      return;
    }
    if (!deletion.safe) {
      const releaseError = await releaseUnusedClaim(storagePath, claim.claimToken);
      await record(
        storagePath,
        deletion.reason ?? "delete_claim_no_longer_safe",
        releaseError ? "protected_claim_retained" : "protected",
      );
      return;
    }

    const auditStartError = await auditStarted(storagePath);
    if (auditStartError) {
      await record(storagePath, "delete_start_audit_failed_claim_retained", "skipped_error");
      return;
    }

    const removalError = await adapter.remove(storagePath);
    if (removalError) {
      haltReason = "storage_delete_failed";
      await record(storagePath, "storage_delete_failed_claim_retained", "skipped_error");
      return;
    }

    const afterRemovalInfo = await adapter.getObjectInfo(storagePath);
    if (afterRemovalInfo.error || afterRemovalInfo.exists) {
      haltReason = afterRemovalInfo.error
        ? "storage_delete_confirmation_failed"
        : "storage_object_still_exists";
      await record(
        storagePath,
        "storage_delete_confirmation_failed_claim_retained",
        "skipped_error",
      );
      return;
    }

    const completionError = await adapter.completeDelete(storagePath, claim.claimToken, adminId);
    if (completionError) {
      haltReason = "delete_claim_finalize_failed";
      await record(storagePath, "delete_claim_finalize_failed_claim_retained", "skipped_error");
      return;
    }

    await record(storagePath, "old_unreferenced_without_active_lease", "deleted");
  };

  const recoverClaims = async (): Promise<void> => {
    let afterPath: string | null = null;
    while (!haltReason) {
      const page = await adapter.listClaimsForRecovery(adminId, afterPath);
      if (page.error) {
        haltReason = "cleanup_claim_recovery_listing_failed";
        await record("(claims)", "cleanup_claim_recovery_listing_failed", "skipped_error");
        return;
      }
      if (page.claims.length === 0) return;

      for (const claim of page.claims) {
        if (haltReason) return;

        const info = await adapter.getObjectInfo(claim.storagePath);
        if (info.error) {
          haltReason = "cleanup_claim_recovery_storage_check_failed";
          await record(
            claim.storagePath,
            "cleanup_claim_recovery_storage_check_failed_claim_retained",
            "skipped_error",
          );
          return;
        }

        if (await record(claim.storagePath, "claim_recovery_attempt", "recovery_started")) {
          return;
        }
        if (haltReason) return;

        const recovery = await adapter.recoverClaim(
          claim.storagePath,
          claim.claimToken,
          adminId,
          info,
        );
        if (recovery.error || recovery.status === "error") {
          haltReason = "cleanup_claim_recovery_failed";
          await record(
            claim.storagePath,
            "cleanup_claim_recovery_failed_claim_retained",
            "skipped_error",
          );
          return;
        }

        if (recovery.status === "recover_delete") {
          if (!recovery.recoveryToken) {
            haltReason = "cleanup_claim_recovery_token_missing";
            await record(
              claim.storagePath,
              "cleanup_claim_recovery_token_missing_claim_retained",
              "skipped_error",
            );
            return;
          }
          if (await auditStarted(claim.storagePath)) return;

          const removalError = await adapter.remove(claim.storagePath);
          if (removalError) {
            haltReason = "recovery_storage_delete_failed";
            await record(
              claim.storagePath,
              "recovery_storage_delete_failed_claim_retained",
              "skipped_error",
            );
            return;
          }

          const afterRemovalInfo = await adapter.getObjectInfo(claim.storagePath);
          if (afterRemovalInfo.error || afterRemovalInfo.exists) {
            haltReason = afterRemovalInfo.error
              ? "recovery_storage_confirmation_failed"
              : "recovery_object_still_exists";
            await record(
              claim.storagePath,
              "recovery_delete_confirmation_failed_claim_retained",
              "skipped_error",
            );
            return;
          }

          const completionError = await adapter.completeRecovery(
            claim.storagePath,
            claim.claimToken,
            recovery.recoveryToken,
            adminId,
          );
          if (completionError) {
            haltReason = "recovery_claim_finalize_failed";
            await record(
              claim.storagePath,
              "recovery_claim_finalize_failed_claim_retained",
              "skipped_error",
            );
            return;
          }
          await record(claim.storagePath, "abandoned_delete_recovered", "deleted_and_tombstoned");
          continue;
        }

        const resultByStatus: Record<
          Exclude<ClaimRecoveryResult["status"], "error" | "recover_delete">,
          {
            reason: string;
            result: string;
          }
        > = {
          released: { reason: "abandoned_pre_delete_claim_released", result: "recovered" },
          finalized: { reason: "missing_object_claim_tombstoned", result: "recovered" },
          protected: { reason: recovery.reason ?? "claim_recovery_protected", result: "protected" },
          in_progress: { reason: "claim_recovery_in_progress", result: "skipped" },
          already_finalized: { reason: "claim_already_finalized", result: "skipped" },
        };
        const recoveryResult = resultByStatus[recovery.status];
        await record(claim.storagePath, recoveryResult.reason, recoveryResult.result);
      }

      afterPath = page.claims[page.claims.length - 1]!.storagePath;
      if (page.claims.length < 100) return;
    }
  };

  const readAllEntries = async (
    prefix: string,
  ): Promise<{ items: StorageListEntry[]; complete: boolean }> => {
    const items: StorageListEntry[] = [];
    for (let offset = 0; ; offset += STORAGE_PAGE_SIZE) {
      const page = await adapter.list(prefix, STORAGE_PAGE_SIZE, offset);
      if (page.error) {
        haltReason = "storage_listing_failed";
        await record(prefix || "(bucket root)", "storage_listing_failed", "skipped_error");
        return { items: [], complete: false };
      }
      items.push(...page.items);
      if (page.items.length < STORAGE_PAGE_SIZE) return { items, complete: true };
    }
  };

  const walk = async (prefix: string, depth: number): Promise<void> => {
    if (haltReason) return;
    const listing = await readAllEntries(prefix);
    if (!listing.complete) return;

    for (const entry of listing.items) {
      if (!entry.name || entry.name.includes("/") || entry.name.includes("\\")) {
        await record(prefix || "(bucket root)", "invalid_storage_entry_name", "ignored");
        continue;
      }

      const storagePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) {
        if (depth === 0 && entry.name !== adminId) continue;
        if (depth >= 2 || !isUuid(entry.name)) {
          await record(storagePath, "malformed_or_unexpected_directory", "ignored");
          continue;
        }
        await walk(storagePath, depth + 1);
        continue;
      }

      await processFile(storagePath, entry.created_at);
    }
  };

  if (!dryRun) {
    const readinessError = await adapter.ensureCoordinationReady();
    if (readinessError) {
      throw new Error("Cleanup coordination migration is missing or unavailable.");
    }
    await recoverClaims();
  }

  await walk("", 0);
  return report;
}
