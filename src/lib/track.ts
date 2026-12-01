// Analítica propia, parte del NAVEGADOR (la del servidor está en analytics.ts). Anónima y sin escribir nada en el dispositivo: ni cookies
// ni almacenamiento (solo LEE una marca de "no contar mis visitas" que el panel puede poner). Respeta "no rastrear" del navegador.
//
// Manda al servidor, con sendBeacon: una visita nada más cargar la página, y al salir o ocultarse el resumen (tiempo con la página
// visible, hasta dónde bajó, clics, secciones vistas, pasos del formulario). Cada carga de página tiene un identificador aleatorio que solo
// vive en memoria y sirve para unir esos datos; no identifica a nadie.

type EventType = "pv" | "eng" | "click" | "view" | "funnel";
interface Ev {
  t: EventType;
  n?: string;
  v?: string;
  d?: number;
  s?: number;
}

export const OPT_OUT_KEY = "picota_notrack";
const ENDPOINT = "/api/t";
const MAX_QUEUE = 30;
const FLUSH_EVERY_MS = 30_000;

let pv = "";
let path = "";
let startedAt = 0;
let queue: Ev[] = [];
let visibleMs = 0;
let visibleSince = 0;
let maxScroll = 0;
let engSent = false;
let ctaSent = false;
let seenViews = new Set<string>();
let firstLoad = true;
let listening = false;
let observer: IntersectionObserver | null = null;
let timers: number[] = [];

function enabled(): boolean {
  if (typeof window === "undefined") return false;
  if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_ANALYTICS_DEV !== "1") return false;
  try {
    if (window.localStorage.getItem(OPT_OUT_KEY) === "1") return false;
  } catch {
    /* sin acceso al almacenamiento: se mide igual */
  }
  const dnt = navigator.doNotTrack ?? (window as unknown as { doNotTrack?: string }).doNotTrack;
  if (dnt === "1" || dnt === "yes") return false;
  if (navigator.webdriver) return false;
  if (document.querySelector("[data-picota-admin]")) return false; // el panel nunca se mide
  return true;
}

function randomId(): string {
  const a = new Uint8Array(8);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12);
}

function send(events: Ev[], extra?: { ref?: string; utm?: string }) {
  if (events.length === 0 || !pv) return;
  // La ruta es la de la visita a la que pertenece el envío, no la de la pantalla en este momento (al cambiar de página, el resumen de
  // la anterior se manda cuando ya se está en la nueva).
  const body = JSON.stringify({ pv, path, ...extra, events });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }))) return;
  } catch {
    /* se intenta con fetch */
  }
  try {
    void fetch(ENDPOINT, { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
  } catch {
    /* nada que hacer */
  }
}

function visibleSeconds(): number {
  const extra = visibleSince ? Date.now() - visibleSince : 0;
  return Math.round((visibleMs + extra) / 1000);
}

// Manda lo pendiente. Con `final` añade el resumen de participación de esta carga de página (una sola vez).
function flush(final = false) {
  if (!pv) return;
  const out = queue.splice(0);
  if (final && !engSent) {
    engSent = true;
    const secs = visibleSeconds();
    if (secs >= 1) out.push({ t: "eng", d: secs, s: maxScroll });
  }
  send(out);
}

function push(e: Ev) {
  if (!pv) return;
  if (queue.length >= MAX_QUEUE) return;
  queue.push(e);
  if (queue.length >= MAX_QUEUE - 5) flush();
}

export function trackClick(name: string) {
  push({ t: "click", n: name });
}

export function trackFunnel(name: string, val?: string) {
  if (!pv) return;
  push(val ? { t: "funnel", n: name, v: val } : { t: "funnel", n: name });
}

function trackView(name: string) {
  if (seenViews.has(name)) return;
  seenViews.add(name);
  push({ t: "view", n: name });
}

function updateScroll() {
  const h = document.documentElement;
  const pct = Math.round(((window.scrollY + window.innerHeight) / Math.max(h.scrollHeight, 1)) * 100);
  if (pct > maxScroll) maxScroll = Math.min(100, pct);
}

function observeSections() {
  observer?.disconnect();
  if (typeof IntersectionObserver === "undefined") return;
  observer = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        const name = en.target.getAttribute("data-track-section");
        if (name) trackView(name);
        observer?.unobserve(en.target);
      }
    },
    // Una sección "se ve" cuando cruza la franja central de la pantalla: así también cuentan las que miden varias pantallas de alto
    // (la historia), que nunca llegarían a tener un tercio visible a la vez.
    { threshold: 0, rootMargin: "-35% 0px -35% 0px" }
  );
  const watch = () => document.querySelectorAll("[data-track-section]").forEach((el) => observer?.observe(el));
  // algunas secciones se montan un poco después de cargar la página
  timers.push(window.setTimeout(watch, 400), window.setTimeout(watch, 3000));
}

function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener(
    "click",
    (ev) => {
      const target = ev.target as Element | null;
      if (!target || !target.closest) return;
      const marked = target.closest("[data-track]");
      if (marked) trackClick(marked.getAttribute("data-track") ?? "");
      const link = target.closest("a[href]");
      const href = link?.getAttribute("href") ?? "";
      if (!ctaSent && /^\/preinscripcion(\/|$|\?|#)/.test(href)) {
        ctaSent = true;
        trackFunnel("cta");
      }
    },
    true
  );
  window.addEventListener("scroll", updateScroll, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (visibleSince) visibleMs += Date.now() - visibleSince;
      visibleSince = 0;
      flush(true);
    } else {
      visibleSince = Date.now();
    }
  });
  window.addEventListener("pagehide", () => flush(true));
  window.setInterval(() => flush(), FLUSH_EVERY_MS);
}

// Llamar cada vez que cambia la ruta (y una vez al cargar). Cierra la visita anterior y abre la nueva.
export function routeChanged(pathname: string) {
  // La misma ruta avisada dos veces seguidas (React ejecuta los efectos dos veces en desarrollo) no es una visita nueva.
  if (pv && pathname === path && Date.now() - startedAt < 2000) return;
  flush(true);
  timers.forEach((t) => window.clearTimeout(t));
  timers = [];
  pv = "";
  if (!enabled()) return;
  pv = randomId();
  path = pathname;
  startedAt = Date.now();
  queue = [];
  visibleMs = 0;
  visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
  maxScroll = 0;
  engSent = false;
  ctaSent = false;
  seenViews = new Set<string>();
  listen();
  updateScroll();

  // De dónde llega: solo la primera carga de la página tiene origen; las navegaciones internas no cuentan como llegada nueva.
  let extra: { ref?: string; utm?: string };
  if (firstLoad) {
    firstLoad = false;
    const utm = new URLSearchParams(window.location.search).get("utm_source") ?? undefined;
    extra = { ref: document.referrer || "", ...(utm ? { utm } : {}) };
  } else {
    extra = { ref: "-" };
  }
  send([{ t: "pv" }], extra);
  observeSections();
}
