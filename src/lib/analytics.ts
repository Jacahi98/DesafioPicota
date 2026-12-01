import { createHmac } from "node:crypto";

// Analítica propia de la web: anónima y sin cookies. Este fichero es la parte de SERVIDOR (recoger y limpiar lo que manda el navegador);
// la parte que usa el panel para sumar está en analytics-summary.ts. Sin dependencias del proyecto (solo node:crypto), para poder
// probarlo con `node --test`.
//
// Qué se guarda y qué no (lo mismo que dice la política de privacidad):
//  - NO se guarda la IP, ni el agente de usuario completo, ni nada que identifique a una persona.
//  - El "visitante" es un código que se calcula con la IP y el agente de usuario MEZCLADOS con un secreto del servidor y el día: cambia
//    cada día, no se puede deshacer y no permite seguir a nadie de un día a otro. Por eso los visitantes únicos son "por día".
//  - No se escribe nada en el navegador (ni cookies ni almacenamiento): una visita se reconoce solo por ese código diario.

export const RETENTION_DAYS = 180; // las visitas más antiguas se borran
export const MAX_EVENTS_PER_BEACON = 40;
export const TZ = "Europe/Madrid";

export const EVENT_TYPES = ["pv", "eng", "click", "view", "funnel"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

// ---------- rutas ----------

// Una ruta que no es de la web pública (el panel, las APIs) nunca se mide: devuelve null.
// Las que llevan un dato (la referencia de la confirmación) se normalizan para no guardar nunca ese dato.
export function normalizePath(raw: string, adminPath = ""): string | null {
  if (typeof raw !== "string") return null;
  let p = raw.split("?")[0].split("#")[0].trim();
  if (!p.startsWith("/")) return null;
  p = p.replace(/\/{2,}/g, "/");
  if (p.length > 1) p = p.replace(/\/+$/, "");
  const low = p.toLowerCase();
  if (low === "/panel" || low.startsWith("/panel/") || low.startsWith("/api/") || low === "/api") return null;
  if (adminPath && low === `/${adminPath.toLowerCase()}`) return null;
  if (low.startsWith("/preinscripcion/confirmacion/")) return "/preinscripcion/confirmacion";
  if (!/^[a-zA-Z0-9/_.\-]{1,80}$/.test(p)) return "/otra";
  return p;
}

// ---------- bots ----------

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|pingdom|uptime|monitor|facebookexternalhit|whatsapp|telegram|preview|embedly|curl|wget|python|node-fetch|axios|go-http|java\/|vercel-|prerender|scrapy|httpclient/i;

export function isBot(ua: string | null | undefined): boolean {
  if (!ua || ua.length < 12) return true;
  return BOT.test(ua);
}

// ---------- dispositivo ----------

export interface UaInfo {
  device: "movil" | "tablet" | "ordenador";
  browser: string;
  os: string;
}

export function parseUa(ua: string): UaInfo {
  const u = ua || "";
  const device: UaInfo["device"] = /ipad|tablet|(android(?!.*mobile))/i.test(u) ? "tablet" : /mobi|iphone|android/i.test(u) ? "movil" : "ordenador";
  // Los navegadores dentro de una app (Instagram, Facebook...) dicen mucho de dónde llega la gente.
  const browser = /instagram/i.test(u)
    ? "Instagram (app)"
    : /fban|fbav|fb_iab/i.test(u)
      ? "Facebook (app)"
      : /edg(e|a|ios)?\//i.test(u)
        ? "Edge"
        : /opr\/|opera/i.test(u)
          ? "Opera"
          : /samsungbrowser/i.test(u)
            ? "Samsung"
            : /firefox|fxios/i.test(u)
              ? "Firefox"
              : /chrome|crios/i.test(u)
                ? "Chrome"
                : /safari/i.test(u)
                  ? "Safari"
                  : "Otro";
  const os = /iphone|ipad|ipod|ios/i.test(u)
    ? "iOS"
    : /android/i.test(u)
      ? "Android"
      : /windows/i.test(u)
        ? "Windows"
        : /mac os|macintosh/i.test(u)
          ? "macOS"
          : /cros/i.test(u)
            ? "ChromeOS"
            : /linux/i.test(u)
              ? "Linux"
              : "Otro";
  return { device, browser, os };
}

// ---------- origen ----------

const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/duckduckgo\.com$/, "duckduckgo"],
  [/ecosia\.org$/, "ecosia"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(facebook|fb)\.com$|^fb\.me$|(^|\.)messenger\.com$/, "facebook"],
  [/^t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, "x"],
  [/^wa\.me$|whatsapp\.(com|net)$/, "whatsapp"],
  [/^t\.me$|telegram\.(org|me)$/, "telegram"],
  [/youtube\.com$|^youtu\.be$/, "youtube"],
  [/tiktok\.com$/, "tiktok"],
  [/strava\.com$/, "strava"],
  [/wikiloc\.com$/, "wikiloc"],
  [/linkedin\.com$|^lnkd\.in$/, "linkedin"],
  [/mail\.google\.com$|outlook\.(live|office)\.com$|mail\.yahoo\.com$/, "correo"],
];

// De dónde llega la visita: la etiqueta utm_source si la hay (enlaces que pongamos nosotros), si no el sitio del que viene.
// "directo" = sin sitio de origen (enlace escrito, favoritos, o apps que no lo envían: muchas veces WhatsApp).
export function classifySource(referrer: string | undefined, utm: string | undefined, ownHost: string): string {
  const u = (utm ?? "").trim().toLowerCase();
  if (/^[a-z0-9_.\-]{1,30}$/.test(u)) return u;
  const r = (referrer ?? "").trim();
  if (!r) return "directo";
  let host = "";
  try {
    host = new URL(r.includes("://") ? r : `https://${r}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "directo";
  }
  const own = ownHost.toLowerCase().replace(/^www\./, "").split(":")[0];
  if (!host || host === own || host.endsWith(`.${own}`)) return "directo";
  for (const [re, name] of SOURCES) if (re.test(host)) return name;
  return host.length > 40 ? host.slice(0, 40) : host;
}

// ---------- visitante anónimo ----------

export function madridDay(d: Date): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return p; // aaaa-mm-dd
}

// Código del visitante: cambia cada día y no se puede deshacer (HMAC con un secreto del servidor). No se guarda la IP.
export function visitorId(secret: string, day: string, ip: string, ua: string): string {
  return createHmac("sha256", secret).update(`analytics|${day}|${ip}|${ua}`).digest("hex").slice(0, 16);
}

// ---------- lo que llega del navegador ----------

export interface IncomingEvent {
  t: EventType;
  n?: string; // nombre: del clic, de la sección, del paso del embudo
  v?: string; // dato extra corto
  d?: number; // segundos con la página visible (eng)
  s?: number; // % máximo de scroll (eng)
}

export interface IncomingPayload {
  pv: string; // identificador de esta carga de página (aleatorio, solo vive en memoria)
  path: string;
  ref?: string;
  utm?: string;
  events: IncomingEvent[];
}

const NAME = /^[a-z0-9_:.\-]{1,40}$/i;

export function parsePayload(body: unknown): IncomingPayload | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.pv !== "string" || !/^[a-z0-9]{6,16}$/i.test(b.pv)) return null;
  if (typeof b.path !== "string" || b.path.length > 300) return null;
  if (!Array.isArray(b.events) || b.events.length === 0 || b.events.length > MAX_EVENTS_PER_BEACON) return null;
  const events: IncomingEvent[] = [];
  for (const raw of b.events) {
    if (typeof raw !== "object" || raw === null) return null;
    const e = raw as Record<string, unknown>;
    if (typeof e.t !== "string" || !(EVENT_TYPES as readonly string[]).includes(e.t)) return null;
    const ev: IncomingEvent = { t: e.t as EventType };
    if (e.n !== undefined) {
      if (typeof e.n !== "string" || !NAME.test(e.n)) return null;
      ev.n = e.n;
    }
    if (e.v !== undefined) {
      if (typeof e.v !== "string") return null;
      ev.v = e.v.slice(0, 40);
    }
    if (e.d !== undefined) {
      if (typeof e.d !== "number" || !Number.isFinite(e.d)) return null;
      ev.d = Math.max(0, Math.min(86_400, Math.round(e.d)));
    }
    if (e.s !== undefined) {
      if (typeof e.s !== "number" || !Number.isFinite(e.s)) return null;
      ev.s = Math.max(0, Math.min(100, Math.round(e.s)));
    }
    // un clic, una sección o un paso del embudo sin nombre no sirven de nada
    if ((ev.t === "click" || ev.t === "view" || ev.t === "funnel") && !ev.n) return null;
    events.push(ev);
  }
  const out: IncomingPayload = { pv: b.pv, path: b.path, events };
  if (typeof b.ref === "string") out.ref = b.ref.slice(0, 300);
  if (typeof b.utm === "string") out.utm = b.utm.slice(0, 30);
  return out;
}

// ---------- fila para la base de datos ----------

export interface EventRow {
  at: Date;
  visitor: string;
  pv: string;
  type: EventType;
  path: string;
  name: string | null;
  val: string | null;
  source: string | null;
  device: string | null;
  browser: string | null;
  os: string | null;
  country: string | null;
  dur: number | null;
  scroll: number | null;
}

export interface IngestContext {
  ua: string;
  ip: string;
  country?: string | null;
  secret: string;
  now: Date;
  ownHost: string;
  adminPath?: string;
}

// Convierte lo que llegó en filas listas para guardar. Devuelve [] si no hay que medir nada (bot, panel, ruta no pública).
export function buildRows(payload: IncomingPayload, ctx: IngestContext): EventRow[] {
  if (isBot(ctx.ua)) return [];
  const path = normalizePath(payload.path, ctx.adminPath);
  if (!path) return [];
  const visitor = visitorId(ctx.secret, madridDay(ctx.now), ctx.ip, ctx.ua);
  const ua = parseUa(ctx.ua);
  const country = ctx.country && /^[A-Za-z]{2}$/.test(ctx.country) ? ctx.country.toUpperCase() : null;
  return payload.events.map((e) => {
    const isPv = e.t === "pv";
    return {
      at: ctx.now,
      visitor,
      pv: payload.pv,
      type: e.t,
      path,
      name: e.n ?? null,
      val: e.v ?? null,
      // el origen, el dispositivo y el país solo se guardan en la fila de la visita: las demás se cruzan por `pv`.
      // ref "-" = navegación dentro de la propia web: no es una llegada nueva, así que no tiene origen.
      source: isPv && payload.ref !== "-" ? classifySource(payload.ref, payload.utm, ctx.ownHost) : null,
      device: isPv ? ua.device : null,
      browser: isPv ? ua.browser : null,
      os: isPv ? ua.os : null,
      country: isPv ? country : null,
      dur: e.t === "eng" ? (e.d ?? null) : null,
      scroll: e.t === "eng" ? (e.s ?? null) : null,
    };
  });
}
