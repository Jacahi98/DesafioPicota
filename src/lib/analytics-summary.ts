// Lo que usa el panel para sumar las visitas. Sin dependencias (ni de node ni del proyecto): lo ejecuta el servidor al leer la base de
// datos y el navegador al cambiar de periodo, y se prueba con `node --test`.
//
// La base de datos entrega las visitas YA agrupadas por día (hora de Madrid) y por dimensión; aquí solo se suman los días que caen en el
// periodo elegido. Como el código del visitante cambia cada día, los "visitantes" de varios días son la suma de los visitantes de cada
// día: una misma persona que vuelve otro día cuenta otra vez ("visitantes por día").

export type Dim = "pv" | "path" | "source" | "device" | "browser" | "os" | "country" | "click" | "view" | "funnel" | "eng";

export interface DayDim {
  day: string; // aaaa-mm-dd, hora de Madrid
  dim: Dim;
  key: string; // "" en "pv"; la ruta, el origen, el nombre del clic...
  n: number; // veces (visitas, clics...)
  visitors: number; // visitantes distintos ese día
  dur?: number; // solo en "eng": suma de segundos con la página visible
  scroll?: number; // solo en "eng": suma del % máximo de scroll
}

export interface HourRow {
  hour: string; // ISO del comienzo de la hora
  pv: number;
  visitors: number;
}

export interface VisitsData {
  generatedAt: string; // ISO
  today: string; // aaaa-mm-dd, hora de Madrid
  days: DayDim[];
  hours: HourRow[]; // últimas 48 horas
  liveVisitors: number; // en los últimos 5 minutos
  since: string | null; // primer día con datos
}

export type Period = 1 | 7 | 30 | 180;
export const PERIODS: { value: Period; label: string }[] = [
  { value: 1, label: "hoy" },
  { value: 7, label: "7 días" },
  { value: 30, label: "30 días" },
  { value: 180, label: "todo" },
];

// ---------- fechas ----------

export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + delta));
  return t.toISOString().slice(0, 10);
}

// El periodo acaba hoy y empieza `n - 1` días antes (hoy = 1).
export function inPeriod(day: string, today: string, n: number): boolean {
  return day <= today && day >= addDays(today, -(n - 1));
}

export function rowsIn(data: VisitsData, n: number): DayDim[] {
  return data.days.filter((r) => inPeriod(r.day, data.today, n));
}

// ---------- sumas ----------

export interface Counted {
  key: string;
  n: number;
  visitors: number;
}

export function sumByKey(rows: DayDim[], dim: Dim): Counted[] {
  const acc = new Map<string, Counted>();
  for (const r of rows) {
    if (r.dim !== dim) continue;
    const c = acc.get(r.key) ?? { key: r.key, n: 0, visitors: 0 };
    c.n += r.n;
    c.visitors += r.visitors;
    acc.set(r.key, c);
  }
  return [...acc.values()].sort((a, b) => b.visitors - a.visitors || b.n - a.n || a.key.localeCompare(b.key));
}

export function total(rows: DayDim[], dim: Dim, key = ""): { n: number; visitors: number } {
  let n = 0;
  let visitors = 0;
  for (const r of rows) if (r.dim === dim && r.key === key) { n += r.n; visitors += r.visitors; }
  return { n, visitors };
}

export interface Kpis {
  pageviews: number;
  visitors: number;
  pagesPerVisit: number;
}

export function kpis(rows: DayDim[]): Kpis {
  const t = total(rows, "pv");
  return { pageviews: t.n, visitors: t.visitors, pagesPerVisit: t.visitors > 0 ? Math.round((t.n / t.visitors) * 10) / 10 : 0 };
}

// Serie diaria de los últimos `n` días, con ceros en los días sin visitas.
export function dailySeries(data: VisitsData, n: number): { day: string; pageviews: number; visitors: number }[] {
  const out: { day: string; pageviews: number; visitors: number }[] = [];
  const byDay = new Map<string, DayDim>();
  for (const r of data.days) if (r.dim === "pv") byDay.set(r.day, r);
  for (let i = n - 1; i >= 0; i--) {
    const day = addDays(data.today, -i);
    const r = byDay.get(day);
    out.push({ day, pageviews: r?.n ?? 0, visitors: r?.visitors ?? 0 });
  }
  return out;
}

// ---------- participación ----------

export interface Engagement {
  seconds: number; // media de segundos con la página visible
  scroll: number; // media del % máximo de scroll
  samples: number;
}

export function engagement(rows: DayDim[], path = "/"): Engagement {
  let n = 0, dur = 0, scroll = 0;
  for (const r of rows) if (r.dim === "eng" && r.key === path) { n += r.n; dur += r.dur ?? 0; scroll += r.scroll ?? 0; }
  return { seconds: n > 0 ? Math.round(dur / n) : 0, scroll: n > 0 ? Math.round(scroll / n) : 0, samples: n };
}

// ---------- embudo ----------

export interface FunnelStep {
  label: string;
  visitors: number;
  pctOfFirst: number; // % respecto a quien visitó la web
  pctOfPrevious: number; // % respecto al paso anterior (donde se pierde la gente)
}

// Pasos del camino a la preinscripción. Cada paso cuenta visitantes de cada día (ver el aviso de arriba).
export function funnelSteps(rows: DayDim[]): FunnelStep[] {
  const funnel = (name: string) => total(rows, "funnel", name).visitors;
  const path = (p: string) => total(rows, "path", p).visitors;
  const raw: [string, number][] = [
    ["Visitaron la web", total(rows, "pv").visitors],
    ["Pulsaron un botón de preinscripción", funnel("cta")],
    ["Abrieron la página de preinscripción", path("/preinscripcion")],
    ["Empezaron el formulario", funnel("form_start")],
    ["Llegaron al paso «Federación»", funnel("form_paso_2")],
    ["Llegaron al paso «Tus datos»", funnel("form_paso_3")],
    ["Llegaron al «Resumen»", funnel("form_paso_4")],
    ["Enviaron el formulario", funnel("form_submit")],
    ["Preinscripción completada", path("/preinscripcion/confirmacion")],
  ];
  const first = raw[0][1];
  return raw.map(([label, visitors], i) => ({
    label,
    visitors,
    pctOfFirst: first > 0 ? Math.round((visitors / first) * 100) : 0,
    pctOfPrevious: i === 0 ? 100 : raw[i - 1][1] > 0 ? Math.round((visitors / raw[i - 1][1]) * 100) : 0,
  }));
}

// ---------- nombres legibles ----------

export const CLICK_LABELS: Record<string, string> = {
  "cta-hero": "Preinscripción (portada)",
  "cta-historia": "Inscríbete (historia)",
  "nav-inicio": "Menú: Inicio",
  "nav-recorrido": "Menú: Recorrido",
  "nav-preinscripcion": "Menú: Preinscripción",
  "modalidad-trail": "Recorrido: elegir Trail",
  "modalidad-andarines": "Recorrido: elegir Andarines",
  "mapa-ampliar": "Recorrido: ampliar mapa",
  "perfil-ampliar": "Recorrido: ampliar perfil",
  wikiloc: "Enlace a Wikiloc",
  "compartir-imagen": "Compartir imagen del corredor",
  "guardar-imagen": "Guardar imagen del corredor",
  "comprobar-localizador": "Comprobar localizador",
  privacidad: "Política de privacidad",
};

export const VIEW_LABELS: Record<string, string> = {
  inicio: "Portada",
  historia: "Historia de la carrera",
  recorrido: "Recorrido (mapa y perfil)",
  pie: "Final de la página",
};

export const SOURCE_LABELS: Record<string, string> = {
  directo: "Directo",
};

export const labelOf = (map: Record<string, string>, key: string) => map[key] ?? key;
