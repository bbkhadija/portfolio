import { createFileRoute } from "@tanstack/react-router";
import { CrudManager } from "@/components/admin/CrudManager";
import { TOOLS_CATEGORY } from "@/lib/types";

export const Route = createFileRoute("/admin/outils")({
  component: () => (
    <CrudManager
      table="skills"
      title="Outils"
      itemLabel="un outil"
      groupKey="category"
      publicKeys={["skills"]}
      filter={{ column: "category", operator: "eq", value: TOOLS_CATEGORY }}
      fields={[
        { key: "name", label: "Nom", required: true },
        { key: "name_en", label: "Nom (anglais)" },
        {
          key: "category",
          label: "Catégorie",
          type: "select",
          options: [{ value: TOOLS_CATEGORY, label: TOOLS_CATEGORY }],
        },
        { key: "description", label: "Description", type: "textarea", hint: "facultatif" },
        { key: "description_en", label: "Description (anglais)", type: "textarea" },
      ]}
    />
  ),
});
