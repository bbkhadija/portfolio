import { useRef, useState, type ReactNode } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { uploadFile, IMAGES_BUCKET } from "@/lib/storage";

export const inputCls = "w-full rounded-md border border-input bg-card px-3 py-2.5 text-sm outline-hidden focus:border-accent focus:ring-2 focus:ring-ring/30";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      {hint && <span className="ml-2 text-xs text-muted-foreground">{hint}</span>}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

export function ImageField({ label, value, onChange, folder, fit = "cover" }: { label: string; value: string | null; onChange: (url: string | null) => void; folder: string; fit?: "cover" | "contain" }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function pick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("Choisissez une image (JPG, PNG, WebP…)."); return; }
    if (file.size > 8 * 1024 * 1024) { toast.error("Image trop lourde (8 Mo maximum)."); return; }
    setBusy(true);
    try { onChange((await uploadFile(IMAGES_BUCKET, file, folder)).url); toast.success("Image téléversée."); }
    catch (e) { toast.error(`Téléversement impossible : ${e instanceof Error ? e.message : ""}`); }
    finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  }
  return (
    <div className="text-sm">
      <span className="font-medium">{label}</span>
      <div className="mt-1.5 flex items-center gap-4">
        <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-muted">
          {value ? <img src={value} alt="" className={`h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"}`} /> : <ImagePlus className="h-5 w-5 text-muted-foreground" />}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => ref.current?.click()} disabled={busy} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 hover:bg-muted">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}{value ? "Remplacer" : "Téléverser"}
          </button>
          {value && <button type="button" onClick={() => onChange(null)} className="inline-flex items-center gap-1 rounded-md px-3 py-2 text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" />Retirer</button>}
        </div>
        <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      </div>
    </div>
  );
}

export function AdminTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-8 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
      <h1 className="truncate font-display text-4xl">{title}</h1>
      {children}
    </div>
  );
}

export const primaryBtn = "inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-60";
