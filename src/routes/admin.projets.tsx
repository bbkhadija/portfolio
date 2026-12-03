import { createFileRoute } from "@tanstack/react-router";
import { ProjectDraftManager } from "@/components/admin/ProjectDraftManager";

export const Route = createFileRoute("/admin/projets")({
  component: ProjectDraftManager,
});
