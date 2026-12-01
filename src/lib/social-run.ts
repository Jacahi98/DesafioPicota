import { z } from "zod";

// SOCIAL RUN (fin de semana del 15 de enero de 2027). Todo lo suyo vive aparte de la carrera: su propia página
// (/social-run), su propia tabla (social_run_registrations) y su propio aforo.
//
// Este módulo NO importa nada con alias "@/" a propósito: así se prueba suelto con
//   node --experimental-strip-types --test src/lib/social-run.test.ts

// INTERRUPTOR DE VISIBILIDAD (decisión de Javier, 2026-12-01: de momento oculta).
//  false → la página /social-run responde 404, no hay enlace en el menú, no sale en el mapa del sitio y el
//          formulario rechaza cualquier envío en el servidor, aunque alguien llame a la acción directamente.
//  true  → la página, el enlace y el formulario quedan públicos.
// Para publicarla: ponerlo en true, subir la versión y desplegar.
export const SOCIAL_RUN_VISIBLE = false;

// Solo para VERLA en local sin publicarla: con SOCIAL_RUN_PREVIEW=1 en .env.local (y solo fuera de producción) la página se ve
// aunque el interruptor esté en false. En producción esta variable no hace nada.
export function socialRunVisible(): boolean {
  if (SOCIAL_RUN_VISIBLE) return true;
  return process.env.NODE_ENV !== "production" && process.env.SOCIAL_RUN_PREVIEW === "1";
}

// Datos del evento. Lo que aún no está decidido se dice tal cual ("por confirmar"), no se inventa.
export const SOCIAL_RUN = {
  name: "Social Run",
  // Tope de personas (decisión de Javier): la plaza 41 se rechaza en el servidor.
  capacity: 40,
  when: "Fin de semana del 15 de enero de 2027",
  where: "Liencres, Cantabria",
  whereNote: "Hora y punto de encuentro: te los confirmamos por correo.",
} as const;

// Ritmo con el que se quiere correr: sirve para formar los grupos.
export const SOCIAL_RUN_PACES = {
  tranquilo: { label: "Tranquilo", hint: "Para ir charlando" },
  medio: { label: "Medio", hint: "Ritmo cómodo y constante" },
  alegre: { label: "Alegre", hint: "Con ganas de apretar un poco" },
} as const;
export type SocialRunPace = keyof typeof SOCIAL_RUN_PACES;

const PHONE = /^[679][0-9]{8}$/;

export const socialRunSchema = z.object({
  firstName: z.string().trim().min(1, "Falta el nombre").max(100),
  lastName: z.string().trim().min(1, "Faltan los apellidos").max(100),
  // Se guarda siempre en minúsculas: es lo que se compara para no apuntar dos veces a la misma persona.
  email: z.string().trim().toLowerCase().email("Email no válido").max(200),
  phone: z.string().trim().regex(PHONE, "Teléfono no válido (9 dígitos)"),
  emergencyPhone: z
    .string()
    .trim()
    .min(1, "Falta el teléfono de emergencia")
    .regex(PHONE, "Teléfono de emergencia no válido (9 dígitos)"),
  pace: z.enum(["tranquilo", "medio", "alegre"], { message: "Elige tu ritmo" }),
  adult: z.literal(true, { message: "Hay que ser mayor de edad para apuntarse" }),
  riskConsent: z.literal(true, { message: "Hay que aceptar esta casilla para participar" }),
  privacyConsent: z.literal(true, { message: "Hay que aceptar la política de privacidad" }),
});

export type SocialRunInput = z.infer<typeof socialRunSchema>;

// Localizador: SR- y 6 caracteres sin 0/O/1/I (se teclea a mano). Con el generador criptográfico de la plataforma y no con el aleatorio
// simple: no tiene que ser predecible.
export const SOCIAL_RUN_REFERENCE_PATTERN = /^SR-[A-Z2-9]{6}$/;
export function generateSocialRunReference(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 símbolos: 256 % 32 === 0, sin sesgo
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(6));
  let code = "";
  for (const b of bytes) code += chars[b % 32];
  return `SR-${code}`;
}

// Plazas que quedan, nunca negativas.
export function spotsLeft(taken: number): number {
  return Math.max(0, SOCIAL_RUN.capacity - Math.max(0, taken));
}
