import { createFileRoute } from "@tanstack/react-router";
import { CrudManager } from "@/components/admin/CrudManager";
import { PROJECT_TYPE_LABELS } from "@/lib/types";

export const Route = createFileRoute("/admin/projets")({ component: ProjectsAdmin });

function ProjectsAdmin() {
  return (
    <CrudManager
      table="projects"
      title="Projets"
      itemLabel="un projet"
      groupKey="project_type"
      publicKeys={["projects"]}
      fields={[
        { key: "title", label: "Titre", required: true },
        { key: "title_en", label: "Titre (anglais)" },
        { key: "slug", label: "Slug d’URL", required: true, hint: "ex. mon-projet" },
        { key: "category", label: "Catégorie", required: true },
        { key: "category_en", label: "Catégorie (anglais)" },
        {
          key: "project_type",
          label: "Type",
          type: "select",
          options: Object.entries(PROJECT_TYPE_LABELS).map(([value, label]) => ({ value, label })),
        },
        { key: "short_description", label: "Résumé", type: "textarea" },
        { key: "short_description_en", label: "Résumé (anglais)", type: "textarea" },
        { key: "period", label: "Période" },
        { key: "period_en", label: "Période (anglais)" },
        { key: "cover_url", label: "Image de couverture (URL ou chemin public)" },
        { key: "presentation", label: "Présentation", type: "textarea" },
        { key: "presentation_en", label: "Présentation (anglais)", type: "textarea" },
        { key: "context", label: "Contexte", type: "textarea" },
        { key: "context_en", label: "Contexte (anglais)", type: "textarea" },
        { key: "problem", label: "Problématique", type: "textarea" },
        { key: "problem_en", label: "Problématique (anglais)", type: "textarea" },
        { key: "objectives", label: "Objectifs", type: "textarea" },
        { key: "objectives_en", label: "Objectifs (anglais)", type: "textarea" },
        { key: "role", label: "Rôle et responsabilités", type: "textarea" },
        { key: "role_en", label: "Rôle et responsabilités (anglais)", type: "textarea" },
        { key: "approach", label: "Démarche", type: "textarea" },
        { key: "approach_en", label: "Démarche (anglais)", type: "textarea" },
        { key: "tools", label: "Outils utilisés" },
        { key: "tools_en", label: "Outils utilisés (anglais)" },
        { key: "achievements", label: "Réalisations", type: "textarea" },
        { key: "achievements_en", label: "Réalisations (anglais)", type: "textarea" },
        { key: "results", label: "Résultats", type: "textarea" },
        { key: "results_en", label: "Résultats (anglais)", type: "textarea" },
        { key: "external_url", label: "Lien externe", type: "url" },
      ]}
    />
  );
}
