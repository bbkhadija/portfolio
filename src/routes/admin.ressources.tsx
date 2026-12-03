import { createFileRoute } from "@tanstack/react-router";
import { LearningResourceManager } from "@/components/admin/LearningResourceManager";

export const Route = createFileRoute("/admin/ressources")({
  component: LearningResourceManager,
});
