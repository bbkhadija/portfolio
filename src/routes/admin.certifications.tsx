import { createFileRoute } from "@tanstack/react-router";
import { CertificationManager } from "@/components/admin/CertificationManager";

export const Route = createFileRoute("/admin/certifications")({
  component: CertificationManager,
});
