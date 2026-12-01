import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { requireSupabase } from "@/lib/supabase";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { Field, inputCls, primaryBtn } from "./fields";

export type FieldDef = {
  key: string;
  label: string;
  type?: "text" | "textarea" | "select" | "url";
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
};

type Row = Record<string, unknown> & { id: string; sort_order: number; published: boolean };
type RowFilter = { column: string; operator: "eq" | "neq"; value: string };

export function CrudManager({
  table,
  title,
  fields,
  groupKey,
  publicKeys,
  itemLabel,
  filter,
  uniqueField,
  initialValues,
}: {
  table: string;
  title: string;
  fields: FieldDef[];
  groupKey?: string;
  publicKeys: string[];
  itemLabel: string;
  filter?: RowFilter;
  uniqueField?: string;
  initialValues?: Partial<Row>;
}) {
  const qc = useQueryClient();
  const key = ["admin", table, filter?.column, filter?.operator, filter?.value];
  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: key,
    queryFn: async () => {
      let query = requireSupabase().from(table).select("*");
      if (filter?.operator === "eq") query = query.eq(filter.column, filter.value);
      if (filter?.operator === "neq") query = query.neq(filter.column, filter.value);
      const { data, error } = await query.order("sort_order");
      if (error) throw new Error(error.message);
      return data as Row[];
    },
  });
  const [editing, setEditing] = useState<Partial<Row> | null>(null);
  const [toDelete, setToDelete] = useState<Row | null>(null);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: key });
    for (const k of publicKeys) void qc.invalidateQueries({ queryKey: [k] });
    void qc.invalidateQueries({ queryKey: ["admin", "stats"] });
  };

  const save = useMutation({
    mutationFn: async (row: Partial<Row>) => {
      const sb = requireSupabase();
      if (uniqueField) {
        const value = String(row[uniqueField] ?? "").trim();
        if (value) {
          let duplicateQuery = sb
            .from(table)
            .select("id")
            .ilike(uniqueField, `%${value}%`);
          if (row.id) duplicateQuery = duplicateQuery.neq("id", row.id);
          const { data: duplicate, error: duplicateError } = await duplicateQuery
            .limit(1)
            .maybeSingle();
          if (duplicateError) throw new Error(duplicateError.message);
          if (duplicate) throw new Error(`Un élément nommé « ${value} » existe déjà.`);
        }
      }
      const payload: Record<string, unknown> = { published: row.published ?? true };
      for (const f of fields) {
        const v = row[f.key] ?? (f.type === "select" ? f.options?.[0]?.value : undefined);
        payload[f.key] = typeof v === "string" && v.trim() === "" ? null : v ?? null;
      }
      const { error } = row.id
        ? await sb.from(table).update(payload).eq("id", row.id)
        : await sb.from(table).insert({ ...payload, sort_order: (rows.at(-1)?.sort_order ?? 0) + 1 });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Enregistré."); setEditing(null); refresh(); },
    onError: (e) => toast.error(`Enregistrement impossible : ${e.message}`),
  });

  const patch = useMutation({
    mutationFn: async (updates: { id: string; values: Record<string, unknown> }[]) => {
      const sb = requireSupabase();
      for (const u of updates) {
        const { error } = await sb.from(table).update(u.values).eq("id", u.id);
        if (error) throw new Error(error.message);
      }
    },
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from(table).delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Supprimé."); setToDelete(null); refresh(); },
    onError: (e) => toast.error(e.message),
  });

  function move(list: Row[], i: number, dir: -1 | 1) {
    const a = list[i], b = list[i + dir];
    if (!a || !b) return;
    patch.mutate([{ id: a.id, values: { sort_order: b.sort_order } }, { id: b.id, values: { sort_order: a.sort_order === b.sort_order ? b.sort_order + dir * -1 : a.sort_order } }]);
  }

  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const g = groupKey ? String(r[groupKey] ?? "") : "";
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  const optLabel = (k: string, v: string) => fields.find((f) => f.key === k)?.options?.find((o) => o.value === v)?.label ?? v;

  return (
    <div>
      <div className="mb-8 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <h1 className="truncate font-display text-4xl">{title}</h1>
        <button
          type="button"
          className={primaryBtn}
          onClick={() => setEditing({ published: true, ...initialValues })}
        >
          <Plus className="h-4 w-4" />Ajouter
        </button>
      </div>
      {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}
      {!isLoading && rows.length === 0 && <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Aucun élément pour le moment. Cliquez sur « Ajouter ».</p>}
      <div className="space-y-8">
        {[...groups.entries()].map(([g, list]) => (
          <section key={g}>
            {groupKey && <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{optLabel(groupKey, g)}</h2>}
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {list.map((r, i) => (
                <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{String(r[fields[0]?.key ?? "title"] ?? "")}</p>
                    {!r.published && <p className="text-xs text-muted-foreground">Masqué du site</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Switch checked={r.published} aria-label="Afficher sur le site" onCheckedChange={(v) => patch.mutate([{ id: r.id, values: { published: v } }])} />
                    <button type="button" aria-label="Monter" disabled={i === 0} onClick={() => move(list, i, -1)} className="rounded p-2 hover:bg-muted disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" aria-label="Descendre" disabled={i === list.length - 1} onClick={() => move(list, i, 1)} className="rounded p-2 hover:bg-muted disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" aria-label="Modifier" onClick={() => setEditing(r)} className="rounded p-2 hover:bg-muted"><Pencil className="h-4 w-4" /></button>
                    <button type="button" aria-label="Supprimer" onClick={() => setToDelete(r)} className="rounded p-2 text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? `Modifier ${itemLabel}` : `Ajouter ${itemLabel}`}</DialogTitle></DialogHeader>
          {editing && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const missing = fields.find((f) => f.required && !String(editing[f.key] ?? "").trim());
                if (missing) { toast.error(`Le champ « ${missing.label} » est obligatoire.`); return; }
                save.mutate(editing);
              }}
            >
              {fields.map((f) => {
                const v = String(editing[f.key] ?? "");
                const set = (val: string) => setEditing({ ...editing, [f.key]: val });
                return (
                  <Field key={f.key} label={f.label + (f.required ? " *" : "")} {...(f.hint ? { hint: f.hint } : {})}>
                    {f.type === "textarea" ? <textarea rows={4} className={inputCls} value={v} onChange={(e) => set(e.target.value)} />
                      : f.type === "select" ? (
                        <select className={inputCls} value={v || (f.options?.[0]?.value ?? "")} onChange={(e) => set(e.target.value)}>
                          {v && !f.options?.some((option) => option.value === v) && (
                            <option value={v}>{v}</option>
                          )}
                          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      ) : <input type={f.type === "url" ? "url" : "text"} className={inputCls} value={v} onChange={(e) => set(e.target.value)} />}
                  </Field>
                );
              })}
              <label className="flex items-center gap-3 text-sm"><Switch checked={editing.published ?? true} onCheckedChange={(c) => setEditing({ ...editing, published: c })} />Afficher sur le site</label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="rounded-md px-4 py-2.5 text-sm hover:bg-muted">Annuler</button>
                <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? "Enregistrement…" : "Enregistrer"}</button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer définitivement ?</AlertDialogTitle>
            <AlertDialogDescription>« {String(toDelete?.[fields[0]?.key ?? "title"] ?? "")} » sera supprimé. Cette action est irréversible.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => toDelete && remove.mutate(toDelete.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
