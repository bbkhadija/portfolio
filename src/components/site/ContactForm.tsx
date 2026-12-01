import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { canSubmitAgain, contactSchema, type ContactInput } from "@/lib/contact";
import { getSupabase } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";

const LAST_KEY = "contact:last-sent";
type Errors = Partial<Record<keyof ContactInput, string>>;

export function ContactForm({
  nameLabel,
  formspreeEndpoint,
}: {
  nameLabel?: string;
  formspreeEndpoint?: string;
} = {}) {
  const { language, t } = useI18n();
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [formError, setFormError] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const isSubmitting = useRef(false);

  useEffect(() => setIsHydrated(true), []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting.current) return;
    setFormError(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    if (data.get("website")) return;

    const parsed = contactSchema.safeParse(Object.fromEntries(data));
    if (!parsed.success) {
      const nextErrors: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ContactInput;
        if (key === "name") nextErrors[key] ??= issue.code === "too_small" ? t.contact.validation.nameMin : t.contact.validation.nameMax;
        if (key === "email") nextErrors[key] ??= issue.code === "too_big" ? t.contact.validation.emailMax : t.contact.validation.emailInvalid;
        if (key === "subject") nextErrors[key] ??= issue.code === "too_small" ? t.contact.validation.subjectMin : t.contact.validation.subjectMax;
        if (key === "message") nextErrors[key] ??= issue.code === "too_small" ? t.contact.validation.messageMin : t.contact.validation.messageMax;
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    let lastSentAt: number | null = null;
    try {
      const savedTime = window.localStorage.getItem(LAST_KEY);
      if (savedTime) {
        const parsedTime = Number(savedTime);
        if (Number.isFinite(parsedTime)) lastSentAt = parsedTime;
      }
    } catch (error) {
      console.warn("[contact_messages] Impossible de lire la limite d'envoi locale.", error);
    }
    if (!canSubmitAgain(lastSentAt, Date.now())) {
      setFormError(
        t.contact.cooldown,
      );
      return;
    }

    isSubmitting.current = true;
    setStatus("sending");
    try {
      if (formspreeEndpoint) {
        const submission = new FormData();
        for (const [key, value] of Object.entries(parsed.data)) {
          submission.set(key, value);
        }
        const response = await fetch(formspreeEndpoint, {
          method: "POST",
          headers: { Accept: "application/json" },
          body: submission,
        });
        if (!response.ok) {
          console.error("[contact_formspree] Échec de l'envoi.", `HTTP ${response.status} ${response.statusText}`);
          setFormError(t.contact.failed);
          setStatus("idle");
          return;
        }
      } else {
        const supabase = getSupabase();
        if (!supabase) {
          setFormError(
            t.contact.unavailable,
          );
          setStatus("idle");
          return;
        }

        const { error } = await supabase.from("contact_messages").insert(parsed.data);
        if (error) {
          console.error("[contact_messages] Échec de l'enregistrement.", error.message);
          setFormError(
            error.message.includes("rate_limited")
              ? t.contact.rateLimited
              : t.contact.failed,
          );
          setStatus("idle");
          return;
        }
      }

      try {
        window.localStorage.setItem(LAST_KEY, String(Date.now()));
      } catch (storageError) {
        console.warn(
          "[contact_messages] Impossible d'enregistrer la limite d'envoi locale.",
          storageError,
        );
      }
      setStatus("sent");
    } catch (error) {
      console.error("[contact_form] Erreur inattendue pendant l'envoi.", error);
      setFormError(t.contact.failed);
      setStatus("idle");
    } finally {
      isSubmitting.current = false;
    }
  }

  const field =
    "mt-2 w-full rounded-md border border-input bg-background px-4 py-3 text-base outline-hidden transition-colors focus:border-accent focus:ring-2 focus:ring-ring/30";
  const ErrorMessage = ({ name }: { name: keyof ContactInput }) =>
    errors[name] ? (
      <p id={`${name}-err`} className="mt-1.5 text-sm text-destructive" role="alert">
        {errors[name]}
      </p>
    ) : null;

  if (status === "sent") {
    return (
      <div
        className="rounded-xl border border-border bg-background p-8 text-center sm:p-10"
        role="status"
      >
        <CheckCircle2 className="mx-auto h-10 w-10 text-accent" />
        <h3 className="mt-4 font-display text-3xl">{t.contact.sentTitle}</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          {t.contact.sentDescription}
        </p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="mt-6 text-sm font-semibold text-accent underline"
        >
          {t.contact.sendAnother}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium">
            {nameLabel ?? (language === "fr" ? t.contact.name : t.contact.fullName)}
            <input
              name="name"
              autoComplete="name"
              required
              className={field}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "name-err" : undefined}
            />
          </label>
          <ErrorMessage name="name" />
        </div>
        <div>
          <label className="block text-sm font-medium">
            {t.contact.emailAddress}
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              className={field}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "email-err" : undefined}
            />
          </label>
          <ErrorMessage name="email" />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium">
          {t.contact.subject}
          <input
            name="subject"
            required
            className={field}
            aria-invalid={!!errors.subject}
            aria-describedby={errors.subject ? "subject-err" : undefined}
          />
        </label>
        <ErrorMessage name="subject" />
      </div>
      <div>
        <label className="block text-sm font-medium">
          {t.contact.message}
          <textarea
            name="message"
            rows={6}
            required
            className={field}
            aria-invalid={!!errors.message}
            aria-describedby={errors.message ? "message-err" : undefined}
          />
        </label>
        <ErrorMessage name="message" />
      </div>
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden
      />
      {formError && (
        <p className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
          {formError}
        </p>
      )}
      <button
        type="submit"
        disabled={!isHydrated || status === "sending"}
        className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground transition-all hover:-translate-y-0.5 hover:bg-accent hover:text-accent-foreground disabled:opacity-60"
      >
        {status === "sending"
          ? t.contact.sending
          : isHydrated
            ? t.contact.send
            : t.contact.loading}{" "}
        <Send className="h-4 w-4" />
      </button>
    </form>
  );
}
