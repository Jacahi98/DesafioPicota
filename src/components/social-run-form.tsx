"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CircleCheck } from "lucide-react";
import { registerSocialRunAction, type SocialRunState } from "@/app/social-run/actions";
import { ORGANIZER, CONTACT_EMAIL } from "@/lib/registration";
import { SOCIAL_RUN, SOCIAL_RUN_PACES, socialRunSchema, type SocialRunPace } from "@/lib/social-run";

const initial: SocialRunState = { status: "idle" };

type Values = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  emergencyPhone: string;
  pace: SocialRunPace | "";
  adult: boolean;
  riskConsent: boolean;
  privacyConsent: boolean;
};

const empty: Values = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  emergencyPhone: "",
  pace: "",
  adult: false,
  riskConsent: false,
  privacyConsent: false,
};

const TEXT_FIELDS = ["firstName", "lastName", "email", "phone", "emergencyPhone", "pace"] as const;

const inputClass =
  "rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-3.5 py-2.5 text-[15px] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--text-faint)] focus:border-[var(--pine)]";

function Field({ label, name, error, children }: { label: string; name: string; error?: string; children: React.ReactNode }) {
  return (
    <label htmlFor={name} className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">{label}</span>
      {children}
      {error && <span className="text-xs text-[var(--accent-rose)]">{error}</span>}
    </label>
  );
}

function Check({ checked, onChange, error, children }: { checked: boolean; onChange: (v: boolean) => void; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="flex items-start gap-3 text-sm text-[var(--text-dim)]">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--pine)]"
        />
        <span>{children}</span>
      </label>
      {error && <p className="mt-1 pl-7 text-xs text-[var(--accent-rose)]">{error}</p>}
    </div>
  );
}

export function SocialRunForm() {
  const [state, formAction, isPending] = useActionState(registerSocialRunAction, initial);
  const [v, setV] = useState<Values>(empty);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  // Mismo mecanismo anti-bots que el formulario de la carrera: el servidor descarta envíos imposiblemente rápidos. Inputs ocultos NO
  // controlados y rellenados tras montar (sin Date.now() en el render, que daría otro valor en el cliente).
  const startedRef = useRef<HTMLInputElement>(null);
  const submittedRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (startedRef.current) startedRef.current.value = String(Date.now());
  }, []);

  const serverErrors = state.status === "error" ? (state.errors ?? {}) : {};
  const errors: Record<string, string | undefined> = { ...serverErrors, ...clientErrors };

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setV((prev) => ({ ...prev, [key]: value }));
    setClientErrors((prev) => {
      if (!(key in prev)) return prev;
      const rest = { ...prev };
      delete rest[key];
      return rest;
    });
  };

  if (state.status === "success") {
    return (
      <div role="status" className="rounded-sm border-2 border-[var(--pine)] bg-[var(--paper-raised)] px-6 py-8 text-center">
        <CircleCheck size={40} className="mx-auto text-[var(--pine)]" aria-hidden="true" />
        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--ink)]">¡Estás dentro, {state.firstName}!</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-[var(--text-dim)]">
          Tienes tu plaza en la Social Run. {SOCIAL_RUN.whereNote}
        </p>
        <p className="mt-5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">Tu localizador</p>
        <p className="mt-1 font-mono text-3xl font-semibold tracking-widest text-[var(--pine)]">{state.reference}</p>
        <p className="mx-auto mt-5 max-w-md text-sm leading-relaxed text-[var(--text-dim)]">
          {state.emailSent ? (
            <>Te hemos enviado un correo a <strong className="text-[var(--ink)]">{state.email}</strong> con los datos. Si no lo ves en unos minutos, mira en spam.</>
          ) : (
            <>No hemos podido enviarte el correo, pero tu plaza está guardada. Apunta tu localizador y, si tienes dudas, escríbenos a {CONTACT_EMAIL}.</>
          )}
        </p>
      </div>
    );
  }

  // Valida con el MISMO esquema que el servidor, así el mensaje que ves aquí es el que daría él.
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    const result = socialRunSchema.safeParse(v);
    if (!result.success) {
      e.preventDefault();
      const found: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0]);
        if (!found[key]) found[key] = issue.message;
      }
      setClientErrors(found);
      // Lleva a lo primero que falla.
      const first = Object.keys(found)[0];
      requestAnimationFrame(() => document.getElementById(first)?.focus());
      return;
    }
    setClientErrors({});
    if (submittedRef.current) submittedRef.current.value = String(Date.now());
  }

  return (
    <form action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {/* Los valores viajan en campos ocultos: el servidor los recibe aunque el formulario se vuelva a pintar. */}
      {TEXT_FIELDS.map((k) => (
        <input key={k} type="hidden" name={k} value={v[k]} />
      ))}
      {v.adult && <input type="hidden" name="adult" value="on" />}
      {v.riskConsent && <input type="hidden" name="riskConsent" value="on" />}
      {v.privacyConsent && <input type="hidden" name="privacyConsent" value="on" />}
      <input ref={startedRef} type="hidden" name="startedAt" />
      <input ref={submittedRef} type="hidden" name="submittedAt" />
      {/* Trampa para bots: fuera de pantalla, fuera del orden de tabulación y oculta a lectores de pantalla. */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: "1px", height: "1px", overflow: "hidden" }}>
        <input type="text" name="hp_trap_field" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nombre" name="firstName" error={errors.firstName}>
          <input id="firstName" value={v.firstName} onChange={(e) => set("firstName", e.target.value)} autoComplete="given-name" className={inputClass} />
        </Field>
        <Field label="Apellidos" name="lastName" error={errors.lastName}>
          <input id="lastName" value={v.lastName} onChange={(e) => set("lastName", e.target.value)} autoComplete="family-name" className={inputClass} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Email" name="email" error={errors.email}>
            <input id="email" type="email" value={v.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" className={inputClass} />
          </Field>
        </div>
        <Field label="Teléfono" name="phone" error={errors.phone}>
          <input id="phone" type="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)} placeholder="600123456" autoComplete="tel" className={inputClass} />
        </Field>
        {/* autoComplete="off": si no, el navegador rellenaría el teléfono propio. */}
        <Field label="Teléfono de emergencia" name="emergencyPhone" error={errors.emergencyPhone}>
          <input id="emergencyPhone" type="tel" value={v.emergencyPhone} onChange={(e) => set("emergencyPhone", e.target.value)} placeholder="600123456" autoComplete="off" className={inputClass} />
          <p className="mt-1 text-xs text-[var(--text-faint)]">
            Solo para avisar a esta persona si hubiera una emergencia durante la salida. Debes haberle informado.
          </p>
        </Field>
      </div>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">¿A qué ritmo te apetece correr?</legend>
        <div className="grid gap-3 sm:grid-cols-3" id="pace" tabIndex={-1}>
          {(Object.keys(SOCIAL_RUN_PACES) as SocialRunPace[]).map((key) => {
            const selected = v.pace === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => set("pace", key)}
                aria-pressed={selected}
                className={`flex flex-col items-start gap-0.5 rounded-sm border px-4 py-3 text-left transition-colors ${
                  selected ? "border-[var(--pine)] bg-[var(--paper-raised)]" : "border-[var(--border)] bg-transparent hover:border-[var(--pine)]"
                }`}
              >
                <span className="font-semibold text-[var(--ink)]">{SOCIAL_RUN_PACES[key].label}</span>
                <span className="text-xs text-[var(--text-faint)]">{SOCIAL_RUN_PACES[key].hint}</span>
              </button>
            );
          })}
        </div>
        {errors.pace && <p className="text-xs text-[var(--accent-rose)]">{errors.pace}</p>}
      </fieldset>

      <div className="rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-4 py-3 text-xs leading-relaxed text-[var(--text-dim)]">
        <p className="font-semibold text-[var(--ink)]">Información básica sobre protección de datos</p>
        <p className="mt-1">
          <strong className="text-[var(--ink)]">Responsable:</strong> {ORGANIZER.legalName} ({ORGANIZER.nif}).{" "}
          <strong className="text-[var(--ink)]">Finalidad:</strong> gestionar tu plaza en la Social Run, organizar los grupos y avisarte;
          el teléfono de emergencia, solo para una emergencia durante la salida.{" "}
          <strong className="text-[var(--ink)]">Legitimación:</strong> tu consentimiento.{" "}
          <strong className="text-[var(--ink)]">Destinatarios:</strong> no se ceden datos salvo obligación legal; proveedores tecnológicos con
          garantías del RGPD.{" "}
          <strong className="text-[var(--ink)]">Derechos:</strong> acceso, rectificación, supresión, oposición, limitación y portabilidad en{" "}
          {CONTACT_EMAIL}.{" "}
          <a href="/privacidad" target="_blank" className="font-semibold text-[var(--pine)] underline underline-offset-2">
            Información adicional
          </a>
          .
        </p>
      </div>

      <div className="flex flex-col gap-3.5">
        <Check checked={v.adult} onChange={(c) => set("adult", c)} error={errors.adult}>
          Soy mayor de 18 años.
        </Check>
        <Check checked={v.riskConsent} onChange={(c) => set("riskConsent", c)} error={errors.riskConsent}>
          Participo de forma voluntaria y bajo mi responsabilidad, y me encuentro en condiciones de salud para correr.
        </Check>
        <Check checked={v.privacyConsent} onChange={(c) => set("privacyConsent", c)} error={errors.privacyConsent}>
          He leído y acepto la{" "}
          <a href="/privacidad" target="_blank" className="text-[var(--pine)] underline underline-offset-2">
            política de privacidad
          </a>
          .
        </Check>
      </div>

      {state.status === "error" && state.formError && (
        <p role="alert" className="rounded-sm border border-[var(--accent-rose)] bg-[var(--paper-raised)] px-4 py-3 text-sm text-[var(--accent-rose)]">
          {state.formError}
        </p>
      )}

      <div className="flex border-t border-[var(--border)] pt-6 sm:justify-end">
        <button
          type="submit"
          disabled={isPending}
          className="w-full rounded-sm bg-[var(--pine)] px-6 py-3 text-sm font-semibold text-[var(--pine-ink)] transition-opacity hover:opacity-90 disabled:opacity-60 sm:w-auto"
        >
          {isPending ? "Enviando…" : "Apuntarme a la Social Run"}
        </button>
      </div>
    </form>
  );
}
