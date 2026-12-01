import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContactForm } from "@/components/site/ContactForm";
import { getSupabase } from "@/lib/supabase";
import { LanguageProvider } from "@/lib/i18n";

vi.mock("@/lib/supabase", () => ({ getSupabase: vi.fn() }));

const insertMessage = vi.fn();
const from = vi.fn(() => ({ insert: insertMessage }));
const mockSupabase = { from } as unknown as ReturnType<typeof getSupabase>;
const localStore = new Map<string, string>();

function fillForm(email = "awa@example.com") {
  fireEvent.change(screen.getByLabelText("Nom complet"), { target: { value: "Awa Diop" } });
  fireEvent.change(screen.getByLabelText("Adresse e-mail"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Sujet"), { target: { value: "Proposition" } });
  fireEvent.change(screen.getByLabelText("Message"), {
    target: { value: "Bonjour, je souhaite échanger." },
  });
}

function submitForm() {
  fireEvent.click(screen.getByRole("button", { name: /envoyer le message/i }));
}

function renderContactForm(props: { nameLabel?: string; formspreeEndpoint?: string } = {}) {
  return render(
    <LanguageProvider>
      <ContactForm {...props} />
    </LanguageProvider>,
  );
}

describe("ContactForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStore.clear();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        clear: () => localStore.clear(),
        getItem: (key: string) => localStore.get(key) ?? null,
        setItem: (key: string, value: string) => localStore.set(key, String(value)),
      },
    });
    window.localStorage.clear();
    vi.mocked(getSupabase).mockReturnValue(mockSupabase);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("affiche les erreurs des champs obligatoires et d'adresse e-mail", async () => {
    renderContactForm({ nameLabel: "Nom complet" });
    submitForm();

    expect(await screen.findByText("Adresse e-mail invalide.")).toBeInTheDocument();
    expect(screen.getByText("Indiquez votre nom (2 caractères minimum).")).toBeInTheDocument();
    expect(screen.getByText("Indiquez un sujet.")).toBeInTheDocument();
    expect(
      screen.getByText("Votre message doit contenir au moins 10 caractères."),
    ).toBeInTheDocument();

    fillForm("awa@");
    submitForm();
    expect(await screen.findByText("Adresse e-mail invalide.")).toBeInTheDocument();
    expect(getSupabase).not.toHaveBeenCalled();
  });

  it("bloque les soumissions simultanées et confirme après l'enregistrement", async () => {
    let resolveInsert: ((result: { error: null }) => void) | undefined;
    insertMessage.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveInsert = resolve;
        }),
    );
    renderContactForm({ nameLabel: "Nom complet" });
    fillForm();
    submitForm();

    expect(screen.getByRole("button", { name: /envoi en cours/i })).toBeDisabled();
    const form = screen.getByRole("button", { name: /envoi en cours/i }).closest("form");
    if (!form) throw new Error("Formulaire de contact introuvable.");
    fireEvent.submit(form);
    expect(insertMessage).toHaveBeenCalledTimes(1);

    if (!resolveInsert) throw new Error("La requête d'insertion n'a pas démarré.");
    resolveInsert({ error: null });
    expect(await screen.findByRole("status")).toHaveTextContent("Merci pour votre message !");
    expect(from).toHaveBeenCalledWith("contact_messages");
    expect(insertMessage).toHaveBeenCalledWith({
      name: "Awa Diop",
      email: "awa@example.com",
      subject: "Proposition",
      message: "Bonjour, je souhaite échanger.",
    });
  });

  it("envoie les champs à Formspree et bloque les doubles soumissions", async () => {
    const endpoint = "https://formspree.io/f/mwlojjbb";
    let resolveRequest:
      ((response: { ok: boolean; status: number; statusText: string }) => void) | undefined;
    const request = vi.fn(
      (..._args: Parameters<typeof fetch>) =>
        new Promise<{ ok: boolean; status: number; statusText: string }>((resolve) => {
          resolveRequest = resolve;
        }),
    );
    vi.stubGlobal("fetch", request);
    renderContactForm({ nameLabel: "Nom complet", formspreeEndpoint: endpoint });
    fillForm();
    submitForm();

    const form = screen.getByRole("button", { name: /envoi en cours/i }).closest("form");
    if (!form) throw new Error("Formulaire de contact introuvable.");
    fireEvent.submit(form);
    expect(request).toHaveBeenCalledTimes(1);

    if (!resolveRequest) throw new Error("La requête Formspree n'a pas démarré.");
    resolveRequest({ ok: true, status: 200, statusText: "OK" });
    expect(await screen.findByRole("status")).toHaveTextContent("Merci pour votre message !");
    expect(request).toHaveBeenCalledWith(
      endpoint,
      expect.objectContaining({
        method: "POST",
        headers: { Accept: "application/json" },
      }),
    );
    const requestOptions = request.mock.calls[0]?.[1];
    if (!(requestOptions?.body instanceof FormData)) {
      throw new Error("Les données du formulaire ne sont pas envoyées au format FormData.");
    }
    expect(Object.fromEntries(requestOptions.body.entries())).toEqual({
      name: "Awa Diop",
      email: "awa@example.com",
      subject: "Proposition",
      message: "Bonjour, je souhaite échanger.",
    });
    expect(getSupabase).not.toHaveBeenCalled();
  });

  it("affiche une erreur lorsque Formspree refuse l'envoi", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        statusText: "Unprocessable Entity",
      }),
    );
    renderContactForm({ nameLabel: "Nom complet", formspreeEndpoint: "https://formspree.io/f/mwlojjbb" });
    fillForm();
    submitForm();

    expect(
      await screen.findByText("L'envoi a échoué. Vérifiez votre connexion et réessayez."),
    ).toBeInTheDocument();
    expect(getSupabase).not.toHaveBeenCalled();
  });

  it("conserve les champs et affiche une erreur si l'enregistrement échoue", async () => {
    insertMessage.mockResolvedValue({ error: { message: "network error" } });
    renderContactForm({ nameLabel: "Nom complet" });
    fillForm();
    submitForm();

    expect(
      await screen.findByText("L'envoi a échoué. Vérifiez votre connexion et réessayez."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nom complet")).toHaveValue("Awa Diop");
    expect(screen.queryByText("Merci pour votre message !")).not.toBeInTheDocument();
  });

  it("signale explicitement l'absence de configuration Supabase", async () => {
    vi.mocked(getSupabase).mockReturnValue(null);
    renderContactForm({ nameLabel: "Nom complet" });
    fillForm();
    submitForm();

    expect(
      await screen.findByText(
        "L'envoi est indisponible : la configuration Supabase n'est pas renseignée.",
      ),
    ).toBeInTheDocument();
    expect(insertMessage).not.toHaveBeenCalled();
  });
});
