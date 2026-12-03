import type { ProfessionalStatus } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

export function ProfessionalStatusBadge({
  status,
  visible,
}: {
  status: ProfessionalStatus | null;
  visible: boolean;
}) {
  const { t } = useI18n();
  if (!visible || !status) return null;

  return (
    <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
      {t.home.professionalStatus[status]}
    </span>
  );
}
