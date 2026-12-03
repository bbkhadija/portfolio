import { useCallback, useEffect, useRef, useState } from "react";
import { renewProjectDraftAssetLease, type ProjectDraftAssetLease } from "@/lib/projectDrafts";
import { isValidProjectDraftAssetPath } from "@/lib/storage";
import { getSupabase } from "@/lib/supabase";

const RENEW_BEFORE_EXPIRY_MS = 12 * 60 * 60 * 1000;
const RETRY_INTERVAL_MS = 5 * 60 * 1000;

type LeaseRenewedHandler = (lease: ProjectDraftAssetLease, expiresAt: string) => void;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Une erreur inattendue est survenue.";
}

export function useProjectDraftAssetLeaseRenewal(
  leases: ProjectDraftAssetLease[],
  draftId: string,
  onLeaseRenewed: LeaseRenewedHandler,
) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [userId, setUserId] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);
  const timers = useRef(new Set<number>());
  const controllers = useRef(new Set<AbortController>());

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null;
      if (userIdRef.current === nextUserId) return;

      userIdRef.current = nextUserId;
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current.clear();
      controllers.current.forEach((controller) => controller.abort());
      controllers.current.clear();
      setErrors({});
      setUserId(nextUserId);
    });

    return () => data.subscription.unsubscribe();
  }, []);

  const requestRenewal = useCallback((lease: ProjectDraftAssetLease, signal: AbortSignal) => {
    return renewProjectDraftAssetLease(lease, signal);
  }, []);

  const clearError = useCallback((storagePath: string) => {
    setErrors((current) => {
      const next = { ...current };
      delete next[storagePath];
      return next;
    });
  }, []);

  const retry = useCallback(
    async (lease: ProjectDraftAssetLease) => {
      if (
        !userId ||
        lease.draft_id !== draftId ||
        !isValidProjectDraftAssetPath(lease.storage_path, userId, draftId)
      ) {
        throw new Error(
          "Cette réservation ne correspond plus à la session et au brouillon actifs.",
        );
      }

      const controller = new AbortController();
      controllers.current.add(controller);
      try {
        const expiresAt = await requestRenewal(lease, controller.signal);
        onLeaseRenewed(lease, expiresAt);
        clearError(lease.storage_path);
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrors((current) => ({
            ...current,
            [lease.storage_path]: errorMessage(error),
          }));
        }
        throw error;
      } finally {
        controllers.current.delete(controller);
      }
    },
    [clearError, draftId, onLeaseRenewed, requestRenewal, userId],
  );

  useEffect(() => {
    if (!userId || leases.length === 0) return;

    let active = true;
    const activeTimers = timers.current;
    const activeControllers = controllers.current;
    setErrors({});

    const scheduleRenewal = (lease: ProjectDraftAssetLease, delay: number) => {
      let timer = 0;
      timer = window.setTimeout(
        () => {
          activeTimers.delete(timer);
          void renewAutomatically(lease);
        },
        Math.max(1000, delay),
      );
      activeTimers.add(timer);
    };

    const renewAutomatically = async (lease: ProjectDraftAssetLease) => {
      const controller = new AbortController();
      controllers.current.add(controller);
      try {
        const expiresAt = await requestRenewal(lease, controller.signal);
        if (!active) return;
        onLeaseRenewed(lease, expiresAt);
        clearError(lease.storage_path);
      } catch (error) {
        if (!active || controller.signal.aborted) return;
        setErrors((current) => ({
          ...current,
          [lease.storage_path]: errorMessage(error),
        }));
        const remaining = Date.parse(lease.expires_at) - Date.now();
        if (remaining > 0) {
          scheduleRenewal(lease, Math.min(RETRY_INTERVAL_MS, remaining));
        }
      } finally {
        controllers.current.delete(controller);
      }
    };

    for (const lease of leases) {
      if (
        lease.draft_id !== draftId ||
        !isValidProjectDraftAssetPath(lease.storage_path, userId, draftId)
      ) {
        continue;
      }
      const remaining = Date.parse(lease.expires_at) - Date.now();
      if (Number.isFinite(remaining)) {
        scheduleRenewal(lease, remaining - RENEW_BEFORE_EXPIRY_MS);
      }
    }

    return () => {
      active = false;
      activeTimers.forEach((timer) => window.clearTimeout(timer));
      activeTimers.clear();
      activeControllers.forEach((controller) => controller.abort());
      activeControllers.clear();
    };
  }, [clearError, draftId, leases, onLeaseRenewed, requestRenewal, userId]);

  return { errors, retry };
}
