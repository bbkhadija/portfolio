import { PROJECT_DRAFT_ASSETS_BUCKET, type ObjectInfo, type StorageListEntry } from "./core.ts";

type StorageError = {
  code?: string;
  status?: number;
  statusCode?: string;
} | null;

type StorageBucketApi = {
  list: (
    prefix: string,
    options: {
      limit: number;
      offset: number;
      sortBy: { column: "name"; order: "asc" };
    },
  ) => Promise<{ data: Array<StorageListEntry> | null; error: StorageError }>;
  info: (path: string) => Promise<{
    data: { createdAt?: string | null; created_at?: string | null } | null;
    error: StorageError;
  }>;
  remove: (paths: string[]) => Promise<{
    data: Array<{ name: string }> | null;
    error: StorageError;
  }>;
};

type StorageApiClient = {
  from: (bucket: typeof PROJECT_DRAFT_ASSETS_BUCKET) => StorageBucketApi;
};

function errorCode(error: StorageError): string | null {
  if (!error) return null;
  return (
    error.code ?? error.statusCode ?? (error.status ? `http_${error.status}` : "storage_error")
  );
}

function isMissingObject(error: StorageError): boolean {
  return Boolean(
    error && (error.code === "NoSuchKey" || (error.status === 404 && error.code === undefined)),
  );
}

export function createPrivateDraftAssetStorageAdapter(storage: StorageApiClient) {
  return {
    async list(prefix: string, limit: number, offset: number) {
      const { data, error } = await storage.from(PROJECT_DRAFT_ASSETS_BUCKET).list(prefix, {
        limit,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      return {
        items: data ?? [],
        error: errorCode(error),
      };
    },
    async getObjectInfo(path: string): Promise<ObjectInfo> {
      const { data, error } = await storage.from(PROJECT_DRAFT_ASSETS_BUCKET).info(path);
      if (isMissingObject(error)) {
        return { exists: false, createdAt: null, error: null };
      }
      if (error) {
        return { exists: false, createdAt: null, error: errorCode(error) };
      }
      if (!data) {
        return { exists: false, createdAt: null, error: "storage_info_missing_data" };
      }
      return {
        exists: true,
        createdAt: data.createdAt ?? data.created_at ?? null,
        error: null,
      };
    },
    async remove(path: string): Promise<string | null> {
      const { data, error } = await storage.from(PROJECT_DRAFT_ASSETS_BUCKET).remove([path]);
      if (error) return errorCode(error);
      if (!data?.some((removedFile) => removedFile.name === path)) {
        return "storage_delete_not_confirmed";
      }
      return null;
    },
  };
}
