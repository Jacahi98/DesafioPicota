// Tarjetas de la página «Social Runs» (/social-runs).
//
// DISEÑO: de momento solo existe UNA Social Run real (la de src/lib/social-run.ts, con su formulario en /social-run). Las demás son
// tarjetas de EJEMPLO para ver cómo quedará la lista con varias: llevan `example: true`: la tarjeta NO pinta ninguno de sus textos (solo formas grises, desenfocadas), para que ni los devtools
// revelen nada, y no enlazan a nada. Por eso los ids y los ficheros de portada tienen nombres neutros (social-run-mapa-N). Cuando haya más Social Runs reales hará falta una tabla propia (cada una con su aforo y su
// formulario); hoy las inscripciones no distinguen de qué Social Run son.

export type SocialRunCardData = {
  id: string;
  // Con quién se organiza (nombres), para la línea «con X y Y» bajo el título.
  partners?: string[];
  // Si las inscripciones aún no han abierto: cuándo abren, en corto (p. ej. «10 dic, 10:00»). La tarjeta se ve pero no deja apuntarse.
  opensLabel?: string | null;
  title: string;
  // Día en formato AAAA-MM-DD (hora de Madrid), o null si aún no hay fecha.
  dateISO: string | null;
  time: string | null; // "17:15"
  place: string | null;
  capacity: number;
  taken: number;
  // Ruta del detalle y del formulario; null en los ejemplos.
  href: string | null;
  // Imagen de portada (en /public); sin ella se pinta un fondo con un pin. Los ejemplos usan otros recortes del satélite de la web.
  cover: string | null;
  example: boolean;
};

export const EXAMPLE_RUNS: SocialRunCardData[] = [
  { id: "tarjeta-2", title: "Social Run de la Picota", dateISO: null, time: null, place: null, capacity: 30, taken: 0, href: null, cover: "/social-run-mapa-2.webp", example: true },
  { id: "tarjeta-3", title: "Social Run de Reyes", dateISO: "2027-01-09", time: "11:00", place: "Lugar por confirmar", capacity: 30, taken: 26, href: null, cover: "/social-run-mapa-3.webp", example: true },
  { id: "tarjeta-4", title: "Social Run de San Valentín", dateISO: "2027-02-14", time: "10:30", place: "Lugar por confirmar", capacity: 20, taken: 20, href: null, cover: "/social-run-mapa-4.webp", example: true },
];
