import { describe, expect, it, vi } from "vitest";
import {
  PROJECT_DRAFT_ASSETS_BUCKET,
  runProjectDraftAssetCleanup,
  type ClaimRecoveryResult,
  type CleanupAdapter,
  type CleanupClaim,
  type ReferenceCheck,
  type StorageListEntry,
} from "../../supabase/functions/cleanup-project-draft-assets/core.ts";
import { createPrivateDraftAssetStorageAdapter } from "../../supabase/functions/cleanup-project-draft-assets/storage-adapter.ts";
import { createCleanupHandler } from "../../supabase/functions/cleanup-project-draft-assets/handler.ts";

const adminId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const draftId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const oldPath = `${adminId}/${draftId}/1764000000000-abcdef.png`;
const secondOldPath = `${adminId}/${draftId}/1764000000001-123abc.webp`;
const fixedNow = Date.parse("2026-12-02T12:00:00.000Z");
const oldCreatedAt = new Date(fixedNow - 25 * 60 * 60 * 1000).toISOString();
const recentCreatedAt = new Date(fixedNow - 23 * 60 * 60 * 1000).toISOString();
const abandonedClaim: CleanupClaim = {
  storagePath: oldPath,
  claimToken: "claim-token",
  state: "claimed",
  claimedAt: oldCreatedAt,
};
const interruptedDeleteClaim: CleanupClaim = {
  ...abandonedClaim,
  state: "deleting",
};

function foldersWithFiles(files: StorageListEntry[]) {
  return (prefix: string): StorageListEntry[] => {
    if (prefix === "") return [{ name: adminId, id: null, created_at: null }];
    if (prefix === adminId) return [{ name: draftId, id: null, created_at: null }];
    if (prefix === `${adminId}/${draftId}`) return files;
    return [];
  };
}

function createFakeAdapter(
  options: {
    files?: StorageListEntry[];
    inspect?: ReferenceCheck;
    inspectError?: string;
    claim?: {
      status: "claimed" | "protected" | "already_claimed" | "invalid_path" | "error";
      claimToken: string | null;
      reason: string | null;
      error: string | null;
    };
    validation?: { safe: boolean; reason: string | null; error: string | null };
    info?: { exists: boolean; createdAt: string | null; error: string | null };
    removeError?: string | null;
    storageInfoError?: string | null;
    recoveryClaims?: CleanupClaim[];
    recoveryListError?: string | null;
    recoveryResult?: ClaimRecoveryResult;
    recoveryError?: string | null;
    beginDelete?: { safe: boolean; reason: string | null; error: string | null };
    completeDeleteError?: string | null;
    completeRecoveryError?: string | null;
    onClaim?: () => void;
  } = {},
) {
  const files = options.files ?? [
    { name: oldPath.split("/").pop()!, id: "storage-object-1", created_at: oldCreatedAt },
  ];
  let objectExists = options.info?.exists ?? true;
  let recoveryLeaseActive = false;
  const recoveryClaims = [...(options.recoveryClaims ?? [])];
  const claimStates = new Map<string, "claimed" | "deleting" | "deleted">(
    recoveryClaims.map((claim) => [claim.storagePath, claim.state]),
  );
  const listForPrefix = foldersWithFiles(files);
  const calls = {
    removed: [] as string[],
    released: [] as string[],
    audit: [] as string[],
    inspected: [] as string[],
    claimCalls: [] as string[],
    listOffsets: [] as number[],
    recoveryListed: [] as string[],
    recoveryCalled: [] as string[],
    deleteBegun: [] as string[],
    deleteCompleted: [] as string[],
    recoveryCompleted: [] as string[],
  };
  const adapter: CleanupAdapter = {
    ensureCoordinationReady: async () => null,
    list: async (prefix, limit, offset) => {
      calls.listOffsets.push(offset);
      return {
        items: listForPrefix(prefix).slice(offset, offset + limit),
        error: null,
      };
    },
    inspectReferences: async (path) => {
      calls.inspected.push(path);
      if (options.inspectError) {
        return {
          coverReferenced: false,
          galleryReferenced: false,
          activeLease: false,
          error: options.inspectError,
        };
      }
      return (
        options.inspect ?? {
          coverReferenced: false,
          galleryReferenced: false,
          activeLease: false,
          error: null,
        }
      );
    },
    claim: async (path) => {
      calls.claimCalls.push(path);
      options.onClaim?.();
      if (options.claim) return options.claim;
      if (claimStates.has(path)) {
        return {
          status: "already_claimed",
          claimToken: null,
          reason: "cleanup_claim_exists",
          error: null,
        };
      }
      claimStates.set(path, "claimed");
      recoveryClaims.push({
        storagePath: path,
        claimToken: "claim-token",
        state: "claimed",
        claimedAt: oldCreatedAt,
      });
      return {
        status: "claimed",
        claimToken: "claim-token",
        reason: null,
        error: null,
      };
    },
    validateClaim: async () => options.validation ?? { safe: true, reason: null, error: null },
    beginDelete: async (path) => {
      calls.deleteBegun.push(path);
      const result = options.beginDelete ?? { safe: true, reason: null, error: null };
      if (result.safe) {
        const claim = recoveryClaims.find((candidate) => candidate.storagePath === path);
        if (claim) claim.state = "deleting";
        claimStates.set(path, "deleting");
      }
      return result;
    },
    completeDelete: async (path) => {
      calls.deleteCompleted.push(path);
      if (options.completeDeleteError) return options.completeDeleteError;
      claimStates.set(path, "deleted");
      recoveryClaims.splice(
        0,
        recoveryClaims.length,
        ...recoveryClaims.filter((claim) => claim.storagePath !== path),
      );
      return null;
    },
    listClaimsForRecovery: async (_adminId, afterPath) => {
      calls.recoveryListed.push(afterPath ?? "");
      if (options.recoveryListError) {
        return { claims: [], error: options.recoveryListError };
      }
      return {
        claims: recoveryClaims.filter((claim) => !afterPath || claim.storagePath > afterPath),
        error: null,
      };
    },
    recoverClaim: async (path, claimToken, _adminId, info) => {
      calls.recoveryCalled.push(path);
      if (options.recoveryError) {
        return {
          status: "error",
          recoveryToken: null,
          reason: null,
          error: options.recoveryError,
        };
      }
      if (options.recoveryResult) return options.recoveryResult;
      const claim = recoveryClaims.find(
        (candidate) => candidate.storagePath === path && candidate.claimToken === claimToken,
      );
      if (!claim) {
        return {
          status: "error",
          recoveryToken: null,
          reason: "claim_not_found",
          error: "claim_not_found",
        };
      }
      if (claim.state === "claimed") {
        if (info.exists) {
          recoveryClaims.splice(recoveryClaims.indexOf(claim), 1);
          claimStates.delete(path);
          return {
            status: "released",
            recoveryToken: null,
            reason: null,
            error: null,
          };
        }
        recoveryClaims.splice(recoveryClaims.indexOf(claim), 1);
        claimStates.set(path, "deleted");
        return {
          status: "finalized",
          recoveryToken: null,
          reason: "object_absent",
          error: null,
        };
      }
      if (!info.exists) {
        recoveryClaims.splice(recoveryClaims.indexOf(claim), 1);
        claimStates.set(path, "deleted");
        return {
          status: "finalized",
          recoveryToken: null,
          reason: "object_absent",
          error: null,
        };
      }
      if (recoveryLeaseActive) {
        return {
          status: "in_progress",
          recoveryToken: null,
          reason: "recovery_lease_active",
          error: null,
        };
      }
      recoveryLeaseActive = true;
      return {
        status: "recover_delete",
        recoveryToken: "recovery-token",
        reason: null,
        error: null,
      };
    },
    completeRecovery: async (path) => {
      calls.recoveryCompleted.push(path);
      if (options.completeRecoveryError) return options.completeRecoveryError;
      recoveryClaims.splice(
        0,
        recoveryClaims.length,
        ...recoveryClaims.filter((claim) => claim.storagePath !== path),
      );
      claimStates.set(path, "deleted");
      return null;
    },
    getObjectInfo: async () =>
      options.storageInfoError
        ? { exists: false, createdAt: null, error: options.storageInfoError }
        : options.info?.error
          ? { exists: false, createdAt: null, error: options.info.error }
          : {
              exists: objectExists,
              createdAt: options.info?.createdAt ?? oldCreatedAt,
              error: null,
            },
    remove: async (path) => {
      calls.removed.push(path);
      if (options.removeError) return options.removeError;
      objectExists = false;
      return null;
    },
    releaseClaim: async (path) => {
      calls.released.push(path);
      if (claimStates.get(path) !== "claimed") return "claim_not_releasable";
      claimStates.delete(path);
      recoveryClaims.splice(
        0,
        recoveryClaims.length,
        ...recoveryClaims.filter((claim) => claim.storagePath !== path),
      );
      return null;
    },
    writeAudit: async (event) => {
      calls.audit.push(event.result);
      return null;
    },
    log: vi.fn(),
  };
  return {
    adapter,
    calls,
    setRecoveryLeaseActive: (active: boolean) => {
      recoveryLeaseActive = active;
    },
  };
}

async function run(adapter: CleanupAdapter, dryRun = true) {
  return runProjectDraftAssetCleanup({
    adapter,
    adminId,
    dryRun,
    runId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    now: () => fixedNow,
  });
}

describe("private project draft asset cleanup", () => {
  it("protects a file referenced as a draft cover", async () => {
    const { adapter, calls } = createFakeAdapter({
      inspect: {
        coverReferenced: true,
        galleryReferenced: false,
        activeLease: false,
        error: null,
      },
    });

    const report = await run(adapter);

    expect(report.results[0]).toMatchObject({
      storagePath: oldPath,
      reason: "referenced_by_draft_cover",
      result: "protected",
    });
    expect(calls.removed).toEqual([]);
  });

  it("protects a file referenced by a private gallery image", async () => {
    const { adapter, calls } = createFakeAdapter({
      inspect: {
        coverReferenced: false,
        galleryReferenced: true,
        activeLease: false,
        error: null,
      },
    });

    const report = await run(adapter);

    expect(report.results[0]?.reason).toBe("referenced_by_private_gallery");
    expect(calls.removed).toEqual([]);
  });

  it("protects a file with an active lease", async () => {
    const { adapter, calls } = createFakeAdapter({
      inspect: {
        coverReferenced: false,
        galleryReferenced: false,
        activeLease: true,
        error: null,
      },
    });

    const report = await run(adapter);

    expect(report.results[0]?.reason).toBe("active_lease");
    expect(calls.removed).toEqual([]);
  });

  it("protects an expired-lease file that is still younger than 24 hours", async () => {
    const recentFile = {
      name: oldPath.split("/").pop()!,
      id: "recent-storage-object",
      created_at: recentCreatedAt,
    };
    const { adapter, calls } = createFakeAdapter({ files: [recentFile] });

    const report = await run(adapter);

    expect(report.results[0]).toMatchObject({
      reason: "younger_than_24_hours",
      result: "protected",
    });
    expect(calls.inspected).toEqual([]);
    expect(calls.removed).toEqual([]);
  });

  it("reports an old unreferenced file as a dry-run candidate", async () => {
    const { adapter, calls } = createFakeAdapter();

    const report = await run(adapter);

    expect(report).toMatchObject({
      bucket: PROJECT_DRAFT_ASSETS_BUCKET,
      dryRun: true,
      scanned: 1,
      resultCounts: { candidate: 1 },
    });
    expect(report.results[0]).toMatchObject({
      storagePath: oldPath,
      reason: "old_unreferenced_without_active_lease",
      result: "candidate",
    });
    expect(calls.removed).toEqual([]);
    expect(calls.audit).toEqual([]);
  });

  it("deletes only after claiming and rechecking an old unreferenced file", async () => {
    const { adapter, calls } = createFakeAdapter();

    const report = await run(adapter, false);

    expect(report.resultCounts["deleted"]).toBe(1);
    expect(calls.claimCalls).toEqual([oldPath]);
    expect(calls.inspected).toEqual([oldPath, oldPath]);
    expect(calls.removed).toEqual([oldPath]);
    expect(calls.released).toEqual([]);
    expect(calls.audit).toEqual(["delete_started", "deleted"]);
  });

  it("retains a newly created claim when the final Storage age check fails", async () => {
    const { adapter, calls } = createFakeAdapter({
      info: { exists: false, createdAt: null, error: "storage_unavailable" },
    });

    const report = await run(adapter, false);

    expect(report.results[0]?.result).toBe("skipped_error");
    expect(calls.claimCalls).toEqual([oldPath]);
    expect(calls.released).toEqual([]);
    expect(calls.deleteBegun).toEqual([]);
    expect(calls.removed).toEqual([]);
  });

  it("ignores malformed paths", async () => {
    const malformed = {
      name: "not-a-valid-image.png",
      id: "malformed-storage-object",
      created_at: oldCreatedAt,
    };
    const { adapter, calls } = createFakeAdapter({ files: [malformed] });

    const report = await run(adapter);

    expect(report.results[0]).toMatchObject({
      reason: "malformed_or_unexpected_path",
      result: "ignored",
    });
    expect(calls.inspected).toEqual([]);
    expect(calls.removed).toEqual([]);
  });

  it("does not traverse another administrator's storage folder", async () => {
    const foreignAdminId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const { adapter, calls } = createFakeAdapter();
    const originalList = adapter.list;
    const prefixes: string[] = [];
    adapter.list = async (prefix, limit, offset) => {
      prefixes.push(prefix);
      if (prefix === "") {
        return {
          items: [
            { name: foreignAdminId, id: null, created_at: null },
            { name: adminId, id: null, created_at: null },
          ].slice(offset, offset + limit),
          error: null,
        };
      }
      if (prefix === foreignAdminId) {
        return {
          items: [{ name: draftId, id: null, created_at: null }],
          error: null,
        };
      }
      return originalList(prefix, limit, offset);
    };

    const report = await run(adapter);

    expect(report.scanned).toBe(1);
    expect(prefixes).not.toContain(foreignAdminId);
    expect(calls.removed).toEqual([]);
  });

  it("refuses a non-administrator before creating a service adapter", async () => {
    const createAdapter = vi.fn();
    const handler = createCleanupHandler({
      authenticate: async () => ({
        ok: false,
        status: 403,
        error: "Administrator access required",
      }),
      createAdapter,
      cleanupEnabled: true,
      newRunId: () => "run-id",
    });

    const response = await handler(
      new Request("https://example.test/functions/v1/cleanup-project-draft-assets", {
        method: "POST",
        body: "{}",
      }),
    );

    expect(response.status).toBe(403);
    expect(createAdapter).not.toHaveBeenCalled();
  });

  it("refuses an anonymous request before creating a service adapter", async () => {
    const createAdapter = vi.fn();
    const handler = createCleanupHandler({
      authenticate: async () => ({ ok: false, status: 401, error: "Authentication required" }),
      createAdapter,
      cleanupEnabled: true,
      newRunId: () => "run-id",
    });

    const response = await handler(
      new Request("https://example.test/functions/v1/cleanup-project-draft-assets", {
        method: "POST",
        body: "{}",
      }),
    );

    expect(response.status).toBe(401);
    expect(createAdapter).not.toHaveBeenCalled();
  });

  it("does not delete after a database reference query error", async () => {
    const { adapter, calls } = createFakeAdapter({ inspectError: "database_unavailable" });

    const report = await run(adapter, false);

    expect(report.results[0]?.result).toBe("skipped_error");
    expect(calls.claimCalls).toEqual([]);
    expect(calls.removed).toEqual([]);
  });

  it("stops after a Storage delete error and retains the cleanup claim", async () => {
    const files = [
      { name: oldPath.split("/").pop()!, id: "object-1", created_at: oldCreatedAt },
      { name: secondOldPath.split("/").pop()!, id: "object-2", created_at: oldCreatedAt },
    ];
    const { adapter, calls } = createFakeAdapter({
      files,
      removeError: "storage_delete_failed",
    });

    const report = await run(adapter, false);

    expect(report.resultCounts["skipped_error"]).toBe(1);
    expect(calls.removed).toEqual([oldPath]);
    expect(calls.released).toEqual([]);
    expect(calls.deleteBegun).toEqual([oldPath]);
    expect(report.results[1]?.result).toBe("skipped");
  });

  it("requires both explicit live mode and the server-side enable flag", async () => {
    const createAdapter = vi.fn();
    const handler = createCleanupHandler({
      authenticate: async () => ({ ok: true, adminId }),
      createAdapter,
      cleanupEnabled: false,
      newRunId: () => "run-id",
    });

    const response = await handler(
      new Request("https://example.test/functions/v1/cleanup-project-draft-assets", {
        method: "POST",
        body: JSON.stringify({ dry_run: false }),
      }),
    );

    expect(response.status).toBe(403);
    expect(createAdapter).not.toHaveBeenCalled();
  });

  it("defaults the request to dry-run mode", async () => {
    const { adapter, calls } = createFakeAdapter();
    const handler = createCleanupHandler({
      authenticate: async () => ({ ok: true, adminId }),
      createAdapter: async () => adapter,
      cleanupEnabled: true,
      newRunId: () => "run-id",
    });

    const response = await handler(
      new Request("https://example.test/functions/v1/cleanup-project-draft-assets", {
        method: "POST",
        body: "{}",
      }),
    );
    const report = await response.json();

    expect(response.status).toBe(200);
    expect(report.dryRun).toBe(true);
    expect(calls.removed).toEqual([]);
    expect(calls.audit).toEqual([]);
    expect(calls.recoveryListed).toEqual([]);
  });

  it("never accepts a client-supplied bucket or path", async () => {
    const createAdapter = vi.fn();
    const handler = createCleanupHandler({
      authenticate: async () => ({ ok: true, adminId }),
      createAdapter,
      cleanupEnabled: false,
      newRunId: () => "run-id",
    });

    const response = await handler(
      new Request("https://example.test/functions/v1/cleanup-project-draft-assets", {
        method: "POST",
        body: JSON.stringify({ dry_run: true, bucket: "portfolio-images", path: oldPath }),
      }),
    );

    expect(response.status).toBe(400);
    expect(createAdapter).not.toHaveBeenCalled();
  });

  it("does not delete when a concurrent reference wins the atomic claim race", async () => {
    let concurrentCoverReferenceCreated = false;
    const { adapter, calls } = createFakeAdapter({
      onClaim: () => {
        concurrentCoverReferenceCreated = true;
      },
      claim: {
        status: "protected",
        claimToken: null,
        reason: "referenced_by_draft_cover",
        error: null,
      },
    });

    const report = await run(adapter, false);

    expect(calls.claimCalls).toEqual([oldPath]);
    expect(concurrentCoverReferenceCreated).toBe(true);
    expect(calls.removed).toEqual([]);
    expect(report.results[0]?.reason).toBe("referenced_by_draft_cover");
  });

  it("binds every Storage operation to the private draft-assets bucket", async () => {
    const bucketCalls: string[] = [];
    const fakeBucket = {
      list: vi.fn(async () => ({ data: [], error: null })),
      info: vi.fn(async () => ({ data: { created_at: oldCreatedAt }, error: null })),
      remove: vi.fn(async (paths: string[]) => ({
        data: paths.map((name) => ({ name })),
        error: null,
      })),
    };
    const storage = createPrivateDraftAssetStorageAdapter({
      from: (bucket) => {
        bucketCalls.push(bucket);
        return fakeBucket;
      },
    });

    await storage.list("", 100, 0);
    expect(await storage.getObjectInfo(oldPath)).toMatchObject({
      exists: true,
      createdAt: oldCreatedAt,
      error: null,
    });
    await storage.remove(oldPath);

    expect(bucketCalls).toEqual([
      "project-draft-assets",
      "project-draft-assets",
      "project-draft-assets",
    ]);
    expect(bucketCalls).not.toContain("portfolio-images");
  });

  it("distinguishes a confirmed missing Storage object from an unavailable Storage service", async () => {
    const makeStorage = (infoResult: {
      data: { createdAt?: string | null } | null;
      error: { code?: string; status?: number } | null;
    }) =>
      createPrivateDraftAssetStorageAdapter({
        from: () => ({
          list: async () => ({ data: [], error: null }),
          info: async () => infoResult,
          remove: async () => ({ data: [], error: null }),
        }),
      });

    const missing = await makeStorage({
      data: null,
      error: { status: 404 },
    }).getObjectInfo(oldPath);
    expect(missing).toEqual({ exists: false, createdAt: null, error: null });

    const missingByStorageCode = await makeStorage({
      data: null,
      error: { code: "NoSuchKey", status: 404 },
    }).getObjectInfo(oldPath);
    expect(missingByStorageCode).toEqual({ exists: false, createdAt: null, error: null });

    const unavailable = await makeStorage({
      data: null,
      error: { status: 503 },
    }).getObjectInfo(oldPath);
    expect(unavailable).toMatchObject({ exists: false, error: "http_503" });

    const accessDenied = await makeStorage({
      data: null,
      error: { code: "AccessDenied", status: 404 },
    }).getObjectInfo(oldPath);
    expect(accessDenied).toMatchObject({ exists: false, error: "AccessDenied" });

    const ambiguous = await makeStorage({
      data: null,
      error: null,
    }).getObjectInfo(oldPath);
    expect(ambiguous).toEqual({
      exists: false,
      createdAt: null,
      error: "storage_info_missing_data",
    });
  });

  it("paginates through nested user and draft folders", async () => {
    const files = Array.from({ length: 101 }, (_, index) => ({
      name: `${1764000000000 + index}-abcdef.png`,
      id: `storage-object-${index}`,
      created_at: oldCreatedAt,
    }));
    const { adapter, calls } = createFakeAdapter({ files });

    const report = await run(adapter);

    expect(report.scanned).toBe(101);
    expect(calls.listOffsets).toContain(100);
    expect(report.resultCounts["candidate"]).toBe(101);
  });

  it("releases an abandoned pre-delete claim only after checks, then rechecks before deletion", async () => {
    const { adapter, calls } = createFakeAdapter({ recoveryClaims: [abandonedClaim] });

    const report = await run(adapter, false);

    expect(calls.recoveryCalled).toEqual([oldPath]);
    expect(calls.claimCalls).toEqual([oldPath]);
    expect(calls.deleteBegun).toEqual([oldPath]);
    expect(calls.removed).toEqual([oldPath]);
    expect(calls.deleteCompleted).toEqual([oldPath]);
    expect(report.resultCounts["deleted"]).toBe(1);
  });

  it("recovers an interrupted deletion of a present, old, unreferenced file", async () => {
    const { adapter, calls } = createFakeAdapter({ recoveryClaims: [interruptedDeleteClaim] });

    const report = await run(adapter, false);

    expect(calls.removed).toEqual([oldPath]);
    expect(calls.recoveryCompleted).toEqual([oldPath]);
    expect(calls.deleteCompleted).toEqual([]);
    expect(
      report.results.find((result) => result.reason === "abandoned_delete_recovered"),
    ).toMatchObject({
      storagePath: oldPath,
      reason: "abandoned_delete_recovered",
      result: "deleted_and_tombstoned",
    });
  });

  it.each([
    ["cover", { coverReferenced: true, galleryReferenced: false, activeLease: false }],
    ["gallery", { coverReferenced: false, galleryReferenced: true, activeLease: false }],
    ["active lease", { coverReferenced: false, galleryReferenced: false, activeLease: true }],
  ])(
    "retains a claim protected by a %s reference or lease during recovery",
    async (_label, checks) => {
      const { adapter, calls } = createFakeAdapter({
        recoveryClaims: [interruptedDeleteClaim],
        recoveryResult: {
          status: "protected",
          recoveryToken: null,
          reason: "protected_reference_or_lease",
          error: null,
        },
        inspect: { ...checks, error: null },
      });

      await run(adapter, false);

      expect(calls.recoveryCalled).toEqual([oldPath]);
      expect(calls.removed).toEqual([]);
      expect(calls.deleteBegun).toEqual([]);
    },
  );

  it("tombstones an interrupted deletion when Storage confirms the object is already absent", async () => {
    const { adapter, calls } = createFakeAdapter({
      info: { exists: false, createdAt: null, error: null },
      recoveryClaims: [interruptedDeleteClaim],
    });

    const report = await run(adapter, false);

    expect(calls.recoveryCalled).toEqual([oldPath]);
    expect(calls.removed).toEqual([]);
    expect(calls.recoveryCompleted).toEqual([]);
    expect(
      report.results.find((result) => result.reason === "missing_object_claim_tombstoned"),
    ).toMatchObject({
      reason: "missing_object_claim_tombstoned",
      result: "recovered",
    });
  });

  it("recovers a removal completed before the cleanup claim could be finalized", async () => {
    const { adapter, calls } = createFakeAdapter({
      completeDeleteError: "database_unavailable",
    });

    const interrupted = await run(adapter, false);
    expect(
      interrupted.results.find(
        (result) => result.reason === "delete_claim_finalize_failed_claim_retained",
      )?.result,
    ).toBe("skipped_error");
    expect(calls.removed).toEqual([oldPath]);
    expect(calls.released).toEqual([]);

    const resumed = await run(adapter, false);
    expect(
      resumed.results.find((result) => result.reason === "missing_object_claim_tombstoned")?.result,
    ).toBe("recovered");
    expect(calls.removed).toEqual([oldPath]);
    expect(calls.released).toEqual([]);
  });

  it("retains claims when Storage existence cannot be checked", async () => {
    const { adapter, calls } = createFakeAdapter({
      storageInfoError: "storage_unavailable",
      recoveryClaims: [interruptedDeleteClaim],
    });

    const report = await run(adapter, false);

    expect(report.results[0]?.result).toBe("skipped_error");
    expect(calls.recoveryCalled).toEqual([]);
    expect(calls.removed).toEqual([]);
  });

  it("retains claims and stops when the coordinated reference check fails", async () => {
    const { adapter, calls } = createFakeAdapter({
      recoveryClaims: [interruptedDeleteClaim],
      recoveryError: "database_unavailable",
    });

    const report = await run(adapter, false);

    expect(report.results[1]?.result).toBe("skipped_error");
    expect(calls.removed).toEqual([]);
    expect(calls.deleteBegun).toEqual([]);
  });

  it("serializes concurrent recovery attempts for the same claim", async () => {
    const { adapter, calls } = createFakeAdapter({
      files: [],
      recoveryClaims: [interruptedDeleteClaim],
    });

    const [first, second] = await Promise.all([run(adapter, false), run(adapter, false)]);

    expect(calls.removed).toEqual([oldPath]);
    expect(calls.recoveryCompleted).toEqual([oldPath]);
    expect(
      (first.resultCounts["deleted_and_tombstoned"] ?? 0) +
        (second.resultCounts["deleted_and_tombstoned"] ?? 0),
    ).toBe(1);
  });

  it("never releases a claim while a deletion or recovery is still in progress", async () => {
    const { adapter, calls } = createFakeAdapter({
      recoveryClaims: [interruptedDeleteClaim],
      recoveryResult: {
        status: "in_progress",
        recoveryToken: null,
        reason: "recovery_lease_active",
        error: null,
      },
    });

    await run(adapter, false);

    expect(calls.released).toEqual([]);
    expect(calls.removed).toEqual([]);
    expect(calls.recoveryCompleted).toEqual([]);
  });

  it("retries a failed recovery only after its recovery lease expires", async () => {
    const { adapter, calls, setRecoveryLeaseActive } = createFakeAdapter({
      recoveryClaims: [interruptedDeleteClaim],
    });
    const regularRemove = adapter.remove;
    let removeAttempts = 0;
    adapter.remove = async (path) => {
      removeAttempts += 1;
      if (removeAttempts === 1) {
        calls.removed.push(path);
        return "temporary_storage_failure";
      }
      return regularRemove(path);
    };

    const first = await run(adapter, false);
    expect(
      first.results.find(
        (result) => result.reason === "recovery_storage_delete_failed_claim_retained",
      )?.result,
    ).toBe("skipped_error");
    expect(calls.recoveryCompleted).toEqual([]);

    const blockedRetry = await run(adapter, false);
    expect(
      blockedRetry.results.find((result) => result.reason === "claim_recovery_in_progress"),
    ).toBeDefined();
    expect(removeAttempts).toBe(1);

    setRecoveryLeaseActive(false);
    const resumed = await run(adapter, false);
    expect(
      resumed.results.find((result) => result.reason === "abandoned_delete_recovered")?.result,
    ).toBe("deleted_and_tombstoned");
    expect(calls.recoveryCompleted).toEqual([oldPath]);
    expect(removeAttempts).toBe(2);
  });
});
