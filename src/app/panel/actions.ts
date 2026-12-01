"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq, and, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { registrations, adminLoginAttempts, adminPatternConfig, socialRunRegistrations } from "@/db/schema";
import {
  checkPassword,
  sessionCookieValue,
  isValidSession,
  adminLabel,
  ADMIN_COOKIE,
  ADMIN_PATH,
  PATTERN_GATE_COOKIE,
  PATTERN_GATE_TTL_S,
  PATTERN_MIN_DOTS,
  isValidPatternGate,
  patternGateCookieValue,
  hashPattern,
  verifyPatternHash,
  newPatternSalt,
} from "@/lib/admin-auth";

const ADMIN_URL = `/${ADMIN_PATH}`;

const RATE_LIMIT_WINDOW_MINUTES = 15;
const RATE_LIMIT_MAX_ATTEMPTS = 8;

async function getClientIp(): Promise<string> {
  const h = await headers();
  // x-forwarded-for puede traer varias IPs separadas por coma (cliente,
  // proxies intermedios) — la primera es la del visitante real.
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return h.get("x-real-ip") ?? "unknown";
}

async function recentFailedAttempts(ip: string): Promise<number> {
  const db = getDb();
  const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60 * 1000);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(adminLoginAttempts)
    .where(and(eq(adminLoginAttempts.ip, ip), gt(adminLoginAttempts.attemptedAt, since)));
  return count;
}

async function getPatternConfig() {
  const db = getDb();
  const [row] = await db
    .select()
    .from(adminPatternConfig)
    .where(eq(adminPatternConfig.id, "singleton"))
    .limit(1);
  return row;
}

function parseSequence(raw: string): number[] | null {
  const parts = raw.split(",").filter(Boolean).map(Number);
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 8)) return null;
  if (new Set(parts).size !== parts.length) return null;
  if (parts.length < PATTERN_MIN_DOTS) return null;
  return parts;
}

export async function verifyPatternAction(formData: FormData) {
  const ip = await getClientIp();

  if ((await recentFailedAttempts(ip)) >= RATE_LIMIT_MAX_ATTEMPTS) {
    redirect(`${ADMIN_URL}?error=ratelimited`);
  }

  const config = await getPatternConfig();
  // Sin patrón configurado todavía no hay nada que verificar — no debería
  // llegar aquí (la página no muestra el candado en ese caso), pero por si
  // acaso deja pasar en vez de bloquear el arranque inicial.
  if (!config?.patternHash || !config.patternSalt) {
    redirect(ADMIN_URL);
  }

  const raw = String(formData.get("sequence") ?? "");
  const sequence = parseSequence(raw);
  const valid = sequence && verifyPatternHash(sequence.join(","), config.patternSalt, config.patternHash);

  if (!valid) {
    await getDb().insert(adminLoginAttempts).values({ ip });
    redirect(`${ADMIN_URL}?error=pattern`);
  }

  // El patrón vale mientras se use el panel: la cookie lleva la hora de la
  // última actividad y caduca tras PATTERN_GATE_TTL_S segundos sin ella (ver
  // admin-auth.ts y keepAliveAction).
  const cookieStore = await cookies();
  cookieStore.set(PATTERN_GATE_COOKIE, patternGateCookieValue(), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: ADMIN_URL,
    maxAge: PATTERN_GATE_TTL_S,
  });
  redirect(ADMIN_URL);
}

// El panel avisa (solo si ha habido actividad de la persona) para renovar la
// ventana de inactividad. Si el patrón ya había caducado no hace nada: hay que
// dibujarlo otra vez.
export async function keepAliveAction(): Promise<void> {
  const cookieStore = await cookies();
  if (!isValidPatternGate(cookieStore.get(PATTERN_GATE_COOKIE)?.value)) return;
  if (!isValidSession(cookieStore.get(ADMIN_COOKIE)?.value)) return;
  cookieStore.set(PATTERN_GATE_COOKIE, patternGateCookieValue(), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: ADMIN_URL,
    maxAge: PATTERN_GATE_TTL_S,
  });
}

export async function loginAction(formData: FormData) {
  const ip = await getClientIp();

  if ((await recentFailedAttempts(ip)) >= RATE_LIMIT_MAX_ATTEMPTS) {
    redirect(`${ADMIN_URL}?error=ratelimited`);
  }

  // El patrón, si está configurado, es la primera puerta — se exige aquí
  // también (no solo en la UI) para que nadie pueda saltárselo llamando al
  // formulario de contraseña directamente.
  const config = await getPatternConfig();
  if (config?.patternHash) {
    const cookieStore = await cookies();
    if (!isValidPatternGate(cookieStore.get(PATTERN_GATE_COOKIE)?.value)) {
      redirect(ADMIN_URL);
    }
  }

  const password = String(formData.get("password") ?? "");
  const adminId = checkPassword(password);

  if (!adminId) {
    await getDb().insert(adminLoginAttempts).values({ ip });
    redirect(`${ADMIN_URL}?error=1`);
  }

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE, sessionCookieValue(adminId), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: ADMIN_URL,
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(ADMIN_URL);
}

export async function logoutAction() {
  // Borra las DOS cookies, no solo la de contraseña — "salir" tiene que
  // dejar todo como si fuera la primera visita, patrón incluido, si no la
  // puerta del patrón queda abierta de fondo aunque ya no haya sesión.
  // El path tiene que coincidir EXACTO con el usado al crearlas (Next.js
  // solo borra una cookie si el path declarado aquí es el mismo con el que
  // se creó) — sin esto, delete(nombre) a secas apunta a path "/" por
  // defecto y no coincide con ADMIN_URL, así que no borraba nada.
  const cookieStore = await cookies();
  cookieStore.delete({ name: ADMIN_COOKIE, path: ADMIN_URL });
  cookieStore.delete({ name: PATTERN_GATE_COOKIE, path: ADMIN_URL });
  redirect(ADMIN_URL);
}

async function requireAdmin() {
  const cookieStore = await cookies();
  const adminId = isValidSession(cookieStore.get(ADMIN_COOKIE)?.value);
  if (!adminId) throw new Error("No autorizado");
  return adminId;
}

export async function setPaymentStatusAction(formData: FormData) {
  const adminId = await requireAdmin();
  const id = String(formData.get("id"));
  const status = String(formData.get("status")) as "pending" | "confirmed" | "cancelled";
  await getDb()
    .update(registrations)
    .set({ paymentStatus: status, paymentUpdatedBy: adminLabel(adminId), paymentUpdatedAt: new Date() })
    .where(eq(registrations.id, id));
  revalidatePath(ADMIN_URL);
}

// Libera la plaza de la Social Run de una persona (borrado lógico: la fila se queda con deleted_at, no cuenta para el aforo ni para el
// correo repetido, y la plaza vuelve a estar libre al instante). Solo con sesión de administrador, comprobado aquí en el servidor.
export async function releaseSocialRunSpotAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Identificador no válido");
  await getDb()
    .update(socialRunRegistrations)
    .set({ deletedAt: new Date() })
    .where(and(eq(socialRunRegistrations.id, id), isNull(socialRunRegistrations.deletedAt)));
  revalidatePath(ADMIN_URL);
}

// Solo alcanzable ya autenticado por contraseña — así nadie puede fijar el
// patrón antes que Javier/Carlos con solo visitar la ruta. Además, solo
// Javier puede tocarlo — comprobado aquí en servidor, no solo ocultando el
// botón en la UI (eso solo evita que Carlos lo vea, no que lo llame).
export async function setPatternAction(formData: FormData) {
  const adminId = await requireAdmin();
  if (adminId !== "javier") throw new Error("Solo Javier puede cambiar el patrón");
  const raw = String(formData.get("sequence") ?? "");
  const sequence = parseSequence(raw);
  if (!sequence) throw new Error("Patrón no válido");

  const salt = newPatternSalt();
  const hash = hashPattern(sequence.join(","), salt);

  await getDb()
    .insert(adminPatternConfig)
    .values({
      id: "singleton",
      patternHash: hash,
      patternSalt: salt,
      updatedBy: adminLabel(adminId),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: adminPatternConfig.id,
      set: { patternHash: hash, patternSalt: salt, updatedBy: adminLabel(adminId), updatedAt: new Date() },
    });

  revalidatePath(ADMIN_URL);
}
