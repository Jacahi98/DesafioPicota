"use server";

import { headers } from "next/headers";
import { REG_WINDOW_MIN, REG_MAX_PER_IP, REG_MIN_FILL_MS } from "@/lib/registration";
import { clientIp } from "@/lib/client-ip";
import { tooManyAttempts, recordAttempt } from "@/lib/rate-limit";
import { SOCIAL_RUN, SOCIAL_RUN_OPENS_LABEL, SOCIAL_RUN_SEXES, generateSocialRunReference, socialRunOpen, socialRunSchema, socialRunVisible } from "@/lib/social-run";
import { countSocialRunRegistrations, insertSocialRunIfRoom } from "@/lib/social-run-db";
import { uniqueViolationOf } from "@/lib/register-db";
import { sendSocialRunConfirmationEmail, sendSocialRunOrganizerEmail } from "@/lib/social-run-email";

export type SocialRunState =
  | { status: "idle" }
  | { status: "error"; errors?: Partial<Record<string, string>>; formError?: string }
  | { status: "success"; reference: string; firstName: string; email: string; emailSent: boolean };

// Genérico a propósito: no le dice a un bot cuál de las trampas lo ha parado.
const GENERIC_ERROR = "No se ha podido enviar el formulario. Inténtalo de nuevo.";
// Neutro a propósito (como en la carrera): nunca revela que un correo ya está apuntado.
const NEUTRAL_ERROR = "No se ha podido registrar esta inscripción. Si ya te apuntaste, revisa tu correo.";

export async function registerSocialRunAction(_prev: SocialRunState, formData: FormData): Promise<SocialRunState> {
  // 1) Interruptor: oculta = la acción no existe para nadie, aunque la llamen directamente.
  if (!socialRunVisible()) return { status: "error", formError: GENERIC_ERROR };

  // 1b) Aún no han abierto las inscripciones: nadie se apunta antes de la hora, aunque llame a la acción directamente.
  if (!socialRunOpen()) return { status: "error", formError: `Las inscripciones abren el ${SOCIAL_RUN_OPENS_LABEL}.` };

  // 2) Honeypot (campo que una persona no ve y un bot suele rellenar).
  const trap = formData.get("hp_trap_field");
  if (trap !== null && trap !== "") return { status: "error", formError: GENERIC_ERROR };

  // 3) Tiempo mínimo de relleno (reloj del cliente en los dos extremos: lo que cuenta es la diferencia).
  const toMs = (raw: FormDataEntryValue | null) => (typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN);
  const startedAt = toMs(formData.get("startedAt"));
  const submittedAt = toMs(formData.get("submittedAt"));
  if (!Number.isFinite(startedAt) || !Number.isFinite(submittedAt) || submittedAt - startedAt < REG_MIN_FILL_MS) {
    return { status: "error", formError: GENERIC_ERROR };
  }

  // 4) Límite por IP (prefijo propio "sr:", sin mezclarse con la carrera).
  const ip = clientIp(await headers());
  if (await tooManyAttempts("sr:", ip, REG_WINDOW_MIN, REG_MAX_PER_IP)) {
    return { status: "error", formError: "Demasiados intentos. Inténtalo de nuevo en unos minutos." };
  }
  await recordAttempt("sr:", ip);

  // 5) Validación (el mismo esquema que usa el formulario).
  const parsed = socialRunSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    sex: formData.get("sex"),
    adult: formData.get("adult") === "on",
    riskConsent: formData.get("riskConsent") === "on",
    privacyConsent: formData.get("privacyConsent") === "on",
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      if (!errors[key]) errors[key] = issue.message;
    }
    return { status: "error", errors };
  }
  const data = parsed.data;

  // 6) Alta atómica con aforo (SOCIAL_RUN.capacity) y correo único.
  let reference = "";
  let inserted = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    reference = generateSocialRunReference();
    try {
      inserted = await insertSocialRunIfRoom(data, reference, SOCIAL_RUN.capacity);
      break;
    } catch (err) {
      const constraint = uniqueViolationOf(err);
      // Carrera entre dos altas del mismo correo: el índice único la para; mismo mensaje neutro.
      if (constraint?.includes("social_run_email_active_uniq")) break;
      // Colisión de localizador (casi imposible): otro localizador.
      if (constraint?.includes("reference") && attempt < 4) continue;
      console.error("Social Run: no se pudo guardar la inscripción", err);
      return { status: "error", formError: GENERIC_ERROR };
    }
  }

  // 7) Sin fila: o no hay plazas o el correo ya estaba. Solo se distingue el aforo.
  if (!inserted) {
    let soldOut = false;
    try {
      soldOut = (await countSocialRunRegistrations()) >= SOCIAL_RUN.capacity;
    } catch {
      soldOut = false;
    }
    return { status: "error", formError: soldOut ? `Las ${SOCIAL_RUN.capacity} plazas de la Night Social Run están agotadas.` : NEUTRAL_ERROR };
  }

  const emailSent = await sendSocialRunConfirmationEmail({
    to: data.email,
    firstName: data.firstName,
    lastName: data.lastName,
    phone: data.phone,
    reference,
  });

  // Aviso a la organización (mejor esfuerzo): plazas ocupadas ya con esta inscripción incluida. Nunca hace fallar el alta.
  let taken = 0;
  try {
    taken = await countSocialRunRegistrations();
  } catch {
    taken = 0;
  }
  await sendSocialRunOrganizerEmail({
    to: data.email,
    firstName: data.firstName,
    lastName: data.lastName,
    phone: data.phone,
    reference,
    sexLabel: SOCIAL_RUN_SEXES[data.sex],
    taken,
  });

  return { status: "success", reference, firstName: data.firstName, email: data.email, emailSent };
}
