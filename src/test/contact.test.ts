import { describe, expect, it } from "vitest";
import { canSubmitAgain, contactSchema, slugify } from "../lib/contact";

const valid = { name: "Awa Diop", email: "awa@example.com", subject: "Stage", message: "Bonjour, je souhaite échanger." };

describe("formulaire de contact", () => {
  it("accepte un message complet", () => {
    expect(contactSchema.safeParse(valid).success).toBe(true);
  });
  it("refuse une adresse e-mail invalide", () => {
    expect(contactSchema.safeParse({ ...valid, email: "awa@" }).success).toBe(false);
  });
  it("refuse un message trop court", () => {
    expect(contactSchema.safeParse({ ...valid, message: "Salut" }).success).toBe(false);
  });
  it("bloque un second envoi avant une minute", () => {
    expect(canSubmitAgain(1000, 30_000)).toBe(false);
    expect(canSubmitAgain(1000, 61_000)).toBe(true);
    expect(canSubmitAgain(null, 0)).toBe(true);
  });
});

describe("adresse des projets", () => {
  it("crée une adresse propre sans accents", () => {
    expect(slugify("Projet INSPIR'ELLES — Édition 2026")).toBe("projet-inspir-elles-edition-2026");
  });
});
