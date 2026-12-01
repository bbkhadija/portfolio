import { createFileRoute } from "@tanstack/react-router";
import { CrudManager } from "@/components/admin/CrudManager";

export const Route = createFileRoute("/admin/reseaux")({ component: () => (
  <CrudManager table="social_links" title="Réseaux sociaux" itemLabel="un réseau" publicKeys={["social_links"]}
    uniqueField="label"
    initialValues={{ label: "LinkedIn", label_en: "LinkedIn", url: "https://linkedin.com/in/kadidiatou-souare-28a76742b" }}
    fields={[
      {
        key: "label",
        label: "Réseau",
        type: "select",
        required: true,
        options: [
          { value: "Instagram", label: "Instagram" },
          { value: "Facebook", label: "Facebook" },
          { value: "TikTok", label: "TikTok" },
          { value: "LinkedIn", label: "LinkedIn" },
        ],
      },
      { key: "label_en", label: "Nom affiché (anglais)" },
      { key: "url", label: "Adresse", type: "url", required: true, hint: "Saisissez votre URL complète; aucune adresse n'est préremplie sauf LinkedIn." },
    ]} />
) });
