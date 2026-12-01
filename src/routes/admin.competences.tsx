import { createFileRoute } from "@tanstack/react-router";
import { CrudManager } from "@/components/admin/CrudManager";
import { SKILL_CATEGORIES, TOOLS_CATEGORY } from "@/lib/types";

export const Route = createFileRoute("/admin/competences")({
  component: () => (
    <CrudManager
      table="skills"
      title="Compétences"
      itemLabel="une compétence"
      groupKey="category"
      publicKeys={["skills"]}
      filter={{ column: "category", operator: "neq", value: TOOLS_CATEGORY }}
      fields={[
        { key: "name", label: "Nom", required: true },
        { key: "name_en", label: "Nom (anglais)" },
        {
          key: "category",
          label: "Catégorie",
          type: "select",
          options: SKILL_CATEGORIES.map((c) => ({ value: c, label: c })),
        },
        { key: "category_en", label: "Catégorie (anglais)" },
        { key: "description", label: "Description", type: "textarea", hint: "facultatif" },
        { key: "description_en", label: "Description (anglais)", type: "textarea" },
      ]}
    />
  ),
});
