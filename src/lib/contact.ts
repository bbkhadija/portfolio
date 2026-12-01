import { z } from "zod";

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Indiquez votre nom (2 caractères minimum).").max(100, "Nom trop long (100 caractères maximum)."),
  email: z.string().trim().max(255, "Adresse trop longue.").email("Adresse e-mail invalide."),
  subject: z.string().trim().min(2, "Indiquez un sujet.").max(150, "Sujet trop long (150 caractères maximum)."),
  message: z.string().trim().min(10, "Votre message doit contenir au moins 10 caractères.").max(5000, "Message trop long (5000 caractères maximum)."),
});
export type ContactInput = z.infer<typeof contactSchema>;

/** Minimum delay between two submissions from the same browser. */
export const CONTACT_COOLDOWN_MS = 60_000;

export function canSubmitAgain(lastSentAt: number | null, now: number): boolean {
  return lastSentAt === null || now - lastSentAt >= CONTACT_COOLDOWN_MS;
}

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
