import { createFileRoute } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CrudManager } from "@/components/admin/CrudManager";
import { EXPERIENCE_KIND_LABELS } from "@/lib/types";

export const Route = createFileRoute("/admin/parcours")({ component: Parcours });

function Parcours() {
  return (
    <Tabs defaultValue="educations">
      <TabsList className="mb-8">
        <TabsTrigger value="educations">Formations</TabsTrigger>
        <TabsTrigger value="certifications">Certifications</TabsTrigger>
        <TabsTrigger value="experiences">Expériences</TabsTrigger>
      </TabsList>
      <TabsContent value="educations">
        <CrudManager table="educations" title="Formations" itemLabel="une formation" publicKeys={["educations"]} fields={[
          { key: "title", label: "Diplôme / formation", required: true },
          { key: "title_en", label: "Diplôme / formation (anglais)" },
          { key: "institution", label: "Établissement" },
          { key: "institution_en", label: "Établissement (anglais)" },
          { key: "period", label: "Période", hint: "ex. 2021 – 2023" },
          { key: "period_en", label: "Période (anglais)" },
          { key: "description", label: "Description", type: "textarea" },
          { key: "description_en", label: "Description (anglais)", type: "textarea" },
        ]} />
      </TabsContent>
      <TabsContent value="certifications">
        <CrudManager table="certifications" title="Certifications" itemLabel="une certification" publicKeys={["certifications"]} fields={[
          { key: "title", label: "Intitulé", required: true },
          { key: "title_en", label: "Intitulé (anglais)" },
          { key: "issuer", label: "Organisme" },
          { key: "issuer_en", label: "Organisme (anglais)" },
          { key: "date_label", label: "Date" },
          { key: "date_label_en", label: "Date (anglais)" },
          { key: "url", label: "Lien de vérification", type: "url" },
          { key: "description", label: "Description", type: "textarea" },
          { key: "description_en", label: "Description (anglais)", type: "textarea" },
        ]} />
      </TabsContent>
      <TabsContent value="experiences">
        <CrudManager table="experiences" title="Expériences & activités" itemLabel="une expérience" groupKey="kind" publicKeys={["experiences"]} fields={[
          { key: "title", label: "Poste / intitulé", required: true },
          { key: "title_en", label: "Poste / intitulé (anglais)" },
          { key: "kind", label: "Type", type: "select", options: Object.entries(EXPERIENCE_KIND_LABELS).map(([value, label]) => ({ value, label })) },
          { key: "organization", label: "Structure" },
          { key: "organization_en", label: "Structure (anglais)" },
          { key: "period", label: "Période" },
          { key: "period_en", label: "Période (anglais)" },
          { key: "description", label: "Missions et responsabilités", type: "textarea" },
          { key: "description_en", label: "Missions et responsabilités (anglais)", type: "textarea" },
        ]} />
      </TabsContent>
    </Tabs>
  );
}
