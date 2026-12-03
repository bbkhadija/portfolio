import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, MailOpen, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AdminTitle, inputCls } from "@/components/admin/fields";
import { requireSupabase } from "@/lib/supabase";
import type { ContactMessage } from "@/lib/types";

export const Route = createFileRoute("/admin/messages")({ component: Messages });

export function Messages() {
  const qc = useQueryClient();
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [openId, setOpenId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ContactMessage | null>(null);
  const {
    data = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["admin", "messages", order],
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from("contact_messages")
        .select("*")
        .order("created_at", { ascending: order === "asc" });
      if (error) throw new Error(error.message);
      return data as ContactMessage[];
    },
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin", "messages"] });
    void qc.invalidateQueries({ queryKey: ["admin", "stats"] });
  };
  const setRead = useMutation({
    mutationFn: async ({ id, is_read }: { id: string; is_read: boolean }) => {
      const { error } = await requireSupabase()
        .from("contact_messages")
        .update({ is_read })
        .eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from("contact_messages").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Message supprimé.");
      setToDelete(null);
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div>
      <AdminTitle title="Messages">
        <select
          className={`${inputCls} w-auto`}
          value={order}
          onChange={(e) => setOrder(e.target.value as "desc" | "asc")}
          aria-label="Trier"
        >
          <option value="desc">Plus récents</option>
          <option value="asc">Plus anciens</option>
        </select>
      </AdminTitle>
      {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          Impossible de charger les messages : {error.message}
        </p>
      )}
      {!isLoading && !error && data.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Aucun message reçu pour le moment.
        </p>
      )}
      <ul className="space-y-3">
        {data.map((m) => (
          <li
            key={m.id}
            className={`rounded-lg border bg-card ${m.is_read ? "border-border" : "border-accent/60"}`}
          >
            <button
              type="button"
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 p-4 text-left"
              onClick={() => {
                setOpenId(openId === m.id ? null : m.id);
                if (!m.is_read) setRead.mutate({ id: m.id, is_read: true });
              }}
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  {!m.is_read && (
                    <span className="mr-2 inline-block h-2 w-2 rounded-full bg-accent" />
                  )}
                  {m.subject}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {m.name} · {m.email}
                </p>
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">
                {new Date(m.created_at).toLocaleString("fr-FR", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </span>
            </button>
            {openId === m.id && (
              <div className="border-t border-border p-4">
                <p className="whitespace-pre-line text-sm leading-relaxed">{m.message}</p>
                <div className="mt-4 flex flex-wrap gap-2 text-sm">
                  <a
                    href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`}
                    className="rounded-md bg-primary px-3 py-2 font-semibold text-primary-foreground"
                  >
                    Répondre
                  </a>
                  <button
                    type="button"
                    onClick={() => setRead.mutate({ id: m.id, is_read: !m.is_read })}
                    className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2"
                  >
                    {m.is_read ? <Mail className="h-4 w-4" /> : <MailOpen className="h-4 w-4" />}
                    {m.is_read ? "Marquer non lu" : "Marquer lu"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setToDelete(m)}
                    className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" />
                    Supprimer
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce message ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le message de {toDelete?.name} sera supprimé définitivement.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => toDelete && del.mutate(toDelete.id)}
              className="bg-destructive text-destructive-foreground"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
