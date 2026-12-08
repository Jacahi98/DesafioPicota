import { z } from "zod";

// SOCIAL RUN (domingo 20 de diciembre de 2026). Todo lo suyo vive aparte de la carrera: su propia página
// (/social-run), su propia tabla (social_run_registrations) y su propio aforo.
//
// Este módulo NO importa nada con alias "@/" a propósito: así se prueba suelto con
//   node --experimental-strip-types --test src/lib/social-run.test.ts

// INTERRUPTOR DE VISIBILIDAD (decisión de Javier: oculta desde 2026-12-01; PÚBLICA desde la v0.18.0, 2026-12-08).
//  false → la página /social-run responde 404, no hay enlace en el menú, no sale en el mapa del sitio y el
//          formulario rechaza cualquier envío en el servidor, aunque alguien llame a la acción directamente.
//  true  → la página, el enlace y el formulario quedan públicos.
// Para publicarla: ponerlo en true, subir la versión y desplegar.
export const SOCIAL_RUN_VISIBLE = true;

// Solo para VERLA en local sin publicarla: con SOCIAL_RUN_PREVIEW=1 en .env.local (y solo fuera de producción) la página se ve
// aunque el interruptor esté en false. En producción esta variable no hace nada.
export function socialRunVisible(): boolean {
  if (SOCIAL_RUN_VISIBLE) return true;
  return process.env.NODE_ENV !== "production" && process.env.SOCIAL_RUN_PREVIEW === "1";
}

// Datos del evento. Lo que aún no está decidido se dice tal cual ("por confirmar"), no se inventa.
export const SOCIAL_RUN = {
  name: "Night Social Run",
  // Tope de personas (decisión de Javier): la plaza 41 se rechaza en el servidor.
  capacity: 25,
  when: "Domingo 20 de diciembre de 2026, a las 17:15",
  // Versión corta para la tarjeta de la página.
  whenShort: "Domingo 20 de diciembre, 17:15",
  where: "De Rosa Obrador, Liencres",
  // Con quién se hace (como en el cartel). Logos recortados del cartel y con el fondo quitado: si llegan los originales, basta con
  // sustituir los dos .webp de /public (si se mantiene el nombre, ojo con la caché del navegador) y ajustar la altura en imgClass.
  partners: [
    { name: "Avista", logo: "/logo-avista.webp", width: 259, height: 120, imgClass: "h-16" },
    { name: "Jenduda", logo: "/logo-jenduda-montana.webp", width: 283, height: 127, imgClass: "h-20" },
  ],
  whereNote: "Nos vemos en De Rosa Obrador.",
  // Local de salida (Google Maps: De Rosa Obrador). Las coordenadas son las del propio marcador de Google.
  place: {
    name: "De Rosa Obrador",
    address: "Bo. Salas, 8, 39120 Liencres, Cantabria",
    lat: 43.4598988,
    lng: -3.9287935,
    // Enlace a la ficha del local (vista satélite, con el identificador de Google). Sin el parámetro de seguimiento (?entry=…&g_ep=…).
    mapsUrl:
      "https://www.google.com/maps/place/De+Rosa+Obrador/@43.4598988,-3.9313684,674m/data=!3m2!1e3!4b1!4m6!3m5!1s0xd494706626b0d67:0x84fef55337a158d9!8m2!3d43.4598988!4d-3.9287935!16s%2Fg%2F11vx69fjwg",
  },
} as const;

// APERTURA DE INSCRIPCIONES (cartel: 10 de diciembre a las 10:00, hora de Madrid; en invierno es UTC+1). Hasta entonces la página y la tarjeta se
// ven, pero no se puede apuntar nadie: lo comprueba el servidor (registerSocialRunAction), no solo la página. Las páginas se calculan en
// cada visita, así que a las 10:00 se abre sola, sin desplegar.
export const SOCIAL_RUN_OPENS_AT = new Date("2026-12-10T10:00:00+01:00");
export const SOCIAL_RUN_OPENS_LABEL = "jueves 10 de diciembre, a las 10:00";
// Versión corta para la tarjeta.
export const SOCIAL_RUN_OPENS_SHORT = "10 dic, 10:00";
export function socialRunOpen(now: Date = new Date()): boolean {
  return now.getTime() >= SOCIAL_RUN_OPENS_AT.getTime();
}

// Sexo (dato voluntario y con opción de no indicarlo).
export const SOCIAL_RUN_SEXES = {
  mujer: "Mujer",
  hombre: "Hombre",
  no_indica: "Prefiero no decirlo",
} as const;
export type SocialRunSex = keyof typeof SOCIAL_RUN_SEXES;

const PHONE = /^[679][0-9]{8}$/;

export const socialRunSchema = z.object({
  firstName: z.string().trim().min(1, "Falta el nombre").max(100),
  lastName: z.string().trim().min(1, "Faltan los apellidos").max(100),
  // Se guarda siempre en minúsculas: es lo que se compara para no apuntar dos veces a la misma persona.
  email: z.string().trim().toLowerCase().email("Email no válido").max(200),
  phone: z.string().trim().regex(PHONE, "Teléfono no válido (9 dígitos)"),
  sex: z.enum(["mujer", "hombre", "no_indica"], { message: "Elige una opción" }),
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
