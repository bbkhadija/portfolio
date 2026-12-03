import { useCallback, useEffect, useState } from "react";
import {
  createProjectDraftAssetPreview,
  PROJECT_DRAFT_PREVIEW_RENEWAL_MARGIN_MS,
} from "@/lib/storage";

type PreviewState = {
  path: string;
  url: string;
};

type ErrorState = {
  path: string;
  message: string;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Une erreur inattendue est survenue.";
}

export function useProjectDraftPreview(path: string | null) {
  const [previewState, setPreviewState] = useState<PreviewState | null>(null);
  const [errorState, setErrorState] = useState<ErrorState | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!path) return;

    let active = true;
    let renewalTimer: number | undefined;

    const refresh = async () => {
      setIsRefreshing(true);
      try {
        const preview = await createProjectDraftAssetPreview(path);
        if (!active) return;

        setPreviewState({ path, url: preview.url });
        setErrorState(null);
        renewalTimer = window.setTimeout(
          () => void refresh(),
          Math.max(0, preview.expiresAt - Date.now() - PROJECT_DRAFT_PREVIEW_RENEWAL_MARGIN_MS),
        );
      } catch (error) {
        if (active) setErrorState({ path, message: errorMessage(error) });
      } finally {
        if (active) setIsRefreshing(false);
      }
    };

    void refresh();

    return () => {
      active = false;
      if (renewalTimer !== undefined) window.clearTimeout(renewalTimer);
    };
  }, [path, retryCount]);

  const retry = useCallback(() => {
    setRetryCount((count) => count + 1);
  }, []);

  return {
    url: previewState?.path === path ? previewState.url : null,
    error: errorState?.path === path ? errorState.message : null,
    isRefreshing,
    retry,
  };
}
