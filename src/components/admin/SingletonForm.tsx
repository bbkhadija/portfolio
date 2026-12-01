import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { requireSupabase } from "@/lib/supabase";
import { primaryBtn } from "./fields";

/** Loads and saves the single row (id = 1) of a settings-like table. */
export function useSingleton<T extends Record<string, unknown>>(table: string, publicKey: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["admin", table],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from(table).select("*").eq("id", 1).maybeSingle();
      if (error) throw new Error(error.message);
      return (data ?? { id: 1 }) as T;
    },
  });
  const [draft, setDraft] = useState<T | null>(null);
  useEffect(() => { if (query.data) setDraft(query.data); }, [query.data]);
  const save = useMutation({
    mutationFn: async (values: Partial<T>) => {
      const clean = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === "string" && v.trim() === "" ? null : v]));
      const { error } = await requireSupabase().from(table).upsert({ ...clean, id: 1 });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Modifications enregistrées."); void qc.invalidateQueries({ queryKey: ["admin", table] }); void qc.invalidateQueries({ queryKey: [publicKey] }); },
    onError: (e) => toast.error(`Enregistrement impossible : ${e.message}`),
  });
  return { draft, setDraft, save, isLoading: query.isLoading, error: query.error };
}

export function SaveBar({ pending, children }: { pending: boolean; children?: ReactNode }) {
  return (
    <div className="sticky bottom-0 -mx-5 mt-8 flex items-center justify-end gap-3 border-t border-border bg-muted/95 px-5 py-4 sm:-mx-10 sm:px-10">
      {children}
      <button type="submit" disabled={pending} className={primaryBtn}>{pending ? "Enregistrement…" : "Enregistrer"}</button>
    </div>
  );
}
