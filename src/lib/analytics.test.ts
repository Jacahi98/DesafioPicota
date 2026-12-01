// Pruebas de la analítica propia. Sin dependencias: `node --experimental-strip-types --test src/lib/analytics.test.ts`
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRows,
  classifySource,
  isBot,
  madridDay,
  normalizePath,
  parsePayload,
  parseUa,
  visitorId,
  type IngestContext,
} from "./analytics.ts";
import { addDays, dailySeries, engagement, funnelSteps, inPeriod, kpis, rowsIn, sumByKey, total, type VisitsData } from "./analytics-summary.ts";

const UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const UA_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const UA_INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0";

test("normalizePath: quita parámetros, nunca mide el panel ni las APIs y oculta la referencia de la confirmación", () => {
  assert.equal(normalizePath("/"), "/");
  assert.equal(normalizePath("/preinscripcion?utm_source=x#a"), "/preinscripcion");
  assert.equal(normalizePath("/privacidad/"), "/privacidad");
  assert.equal(normalizePath("/preinscripcion/confirmacion/DP27-ABCD1234"), "/preinscripcion/confirmacion");
  assert.equal(normalizePath("/panel"), null);
  assert.equal(normalizePath("/panel/lo-que-sea"), null);
  assert.equal(normalizePath("/api/t"), null);
  assert.equal(normalizePath("/0eec72e05dedc96e", "0eec72e05dedc96e"), null, "la ruta secreta del panel jamás se guarda");
  assert.equal(normalizePath("/0EEC72E05DEDC96E", "0eec72e05dedc96e"), null);
  assert.equal(normalizePath("sin-barra"), null);
  assert.equal(normalizePath("/con espacios y ñ"), "/otra");
});

test("isBot: detecta rastreadores, previsualizaciones y agentes vacíos, y deja pasar a las personas", () => {
  assert.equal(isBot(""), true);
  assert.equal(isBot(undefined), true);
  assert.equal(isBot("Googlebot/2.1 (+http://www.google.com/bot.html)"), true);
  assert.equal(isBot("WhatsApp/2.23.20.0 A"), true);
  assert.equal(isBot("Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/120.0"), true);
  assert.equal(isBot("curl/8.4.0"), true);
  assert.equal(isBot(UA_IPHONE), false);
  assert.equal(isBot(UA_CHROME), false);
  assert.equal(isBot(UA_INSTAGRAM), false);
});

test("parseUa: dispositivo, navegador y sistema", () => {
  assert.deepEqual(parseUa(UA_IPHONE), { device: "movil", browser: "Safari", os: "iOS" });
  assert.deepEqual(parseUa(UA_CHROME), { device: "ordenador", browser: "Chrome", os: "Windows" });
  assert.deepEqual(parseUa(UA_INSTAGRAM), { device: "movil", browser: "Instagram (app)", os: "iOS" });
  assert.equal(parseUa("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit Safari").device, "tablet");
  assert.equal(parseUa("Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit Chrome/124 Mobile Safari/537.36").device, "movil");
});

test("classifySource: utm manda, directo sin origen o con la propia web, y los sitios conocidos con su nombre", () => {
  const own = "desafiopicota.com";
  assert.equal(classifySource("", undefined, own), "directo");
  assert.equal(classifySource(undefined, undefined, own), "directo");
  assert.equal(classifySource("https://desafiopicota.com/preinscripcion", undefined, own), "directo");
  assert.equal(classifySource("https://www.desafiopicota.com/", undefined, own), "directo");
  assert.equal(classifySource("https://l.instagram.com/?u=x", undefined, own), "instagram");
  assert.equal(classifySource("https://www.google.com/", undefined, own), "google");
  assert.equal(classifySource("https://www.google.es/search?q=x", undefined, own), "google");
  assert.equal(classifySource("https://l.facebook.com/", undefined, own), "facebook");
  assert.equal(classifySource("https://t.co/abc", undefined, own), "x");
  assert.equal(classifySource("https://wa.me/", undefined, own), "whatsapp");
  assert.equal(classifySource("https://www.wikiloc.com/trails/x", undefined, own), "wikiloc");
  assert.equal(classifySource("https://www.cantabria.es/pagina", undefined, own), "cantabria.es");
  assert.equal(classifySource("https://google.com", "Cartel", own), "cartel", "utm_source gana al sitio de origen");
  assert.equal(classifySource("basura", undefined, own), "basura");
});

test("visitorId: estable en el mismo día, distinto otro día, otra IP u otro secreto, y no contiene la IP", () => {
  const a = visitorId("s", "2026-12-01", "1.2.3.4", UA_CHROME);
  assert.equal(a, visitorId("s", "2026-12-01", "1.2.3.4", UA_CHROME));
  assert.notEqual(a, visitorId("s", "2026-12-02", "1.2.3.4", UA_CHROME));
  assert.notEqual(a, visitorId("s", "2026-12-01", "1.2.3.5", UA_CHROME));
  assert.notEqual(a, visitorId("otro", "2026-12-01", "1.2.3.4", UA_CHROME));
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.ok(!a.includes("1.2.3.4"));
});

test("madridDay: usa la hora de Madrid, no la de UTC", () => {
  assert.equal(madridDay(new Date("2026-12-01T23:30:00Z")), "2026-12-02"); // 00:30 en Madrid
  assert.equal(madridDay(new Date("2026-12-01T12:00:00Z")), "2026-12-01");
});

test("parsePayload: acepta lo bueno y rechaza lo malformado, demasiado largo o sin nombre", () => {
  const ok = parsePayload({ pv: "abc123xyz", path: "/", ref: "https://google.com", events: [{ t: "pv" }, { t: "click", n: "cta-hero" }, { t: "eng", d: 42.4, s: 77 }] });
  assert.ok(ok);
  assert.equal(ok!.events.length, 3);
  assert.equal(ok!.events[2].d, 42);
  assert.equal(parsePayload(null), null);
  assert.equal(parsePayload({ pv: "x", path: "/", events: [{ t: "pv" }] }), null, "pv demasiado corto");
  assert.equal(parsePayload({ pv: "abc123xyz", path: "/", events: [] }), null);
  assert.equal(parsePayload({ pv: "abc123xyz", path: "/", events: [{ t: "hack" }] }), null);
  assert.equal(parsePayload({ pv: "abc123xyz", path: "/", events: [{ t: "click" }] }), null, "un clic sin nombre");
  assert.equal(parsePayload({ pv: "abc123xyz", path: "/", events: [{ t: "click", n: "con espacios <b>" }] }), null);
  assert.equal(parsePayload({ pv: "abc123xyz", path: "/", events: Array.from({ length: 41 }, () => ({ t: "pv" })) }), null);
  const acotado = parsePayload({ pv: "abc123xyz", path: "/", events: [{ t: "eng", d: 9e9, s: 500 }] });
  assert.equal(acotado!.events[0].d, 86_400);
  assert.equal(acotado!.events[0].s, 100);
});

const ctx = (over: Partial<IngestContext> = {}): IngestContext => ({
  ua: UA_IPHONE,
  ip: "9.9.9.9",
  country: "es",
  secret: "secreto",
  now: new Date("2026-12-01T10:00:00Z"),
  ownHost: "desafiopicota.com",
  adminPath: "0eec72e05dedc96e",
  ...over,
});

test("buildRows: origen, dispositivo y país solo en la fila de la visita; nada si es un bot o el panel", () => {
  const p = parsePayload({ pv: "abc123xyz", path: "/", ref: "https://l.instagram.com/", events: [{ t: "pv" }, { t: "click", n: "wikiloc" }, { t: "eng", d: 30, s: 60 }] })!;
  const rows = buildRows(p, ctx());
  assert.equal(rows.length, 3);
  assert.deepEqual([rows[0].source, rows[0].device, rows[0].browser, rows[0].os, rows[0].country], ["instagram", "movil", "Safari", "iOS", "ES"]);
  assert.deepEqual([rows[1].source, rows[1].device, rows[1].name], [null, null, "wikiloc"]);
  assert.deepEqual([rows[2].dur, rows[2].scroll], [30, 60]);
  assert.equal(new Set(rows.map((r) => r.visitor)).size, 1);
  // una navegación dentro de la propia web (ref "-") no es una llegada nueva: no lleva origen
  const interna = buildRows({ ...p, ref: "-" }, ctx());
  assert.equal(interna[0].source, null);
  assert.equal(interna[0].device, "movil");
  assert.deepEqual(buildRows(p, ctx({ ua: "Googlebot/2.1" })), []);
  assert.deepEqual(buildRows({ ...p, path: "/0eec72e05dedc96e" }, ctx()), []);
  assert.deepEqual(buildRows({ ...p, path: "/panel" }, ctx()), []);
  const sinPais = buildRows(p, ctx({ country: "ZZZ" }));
  assert.equal(sinPais[0].country, null);
  assert.equal(JSON.stringify(rows).includes("9.9.9.9"), false, "la IP no aparece en ninguna fila");
});

// ---------- sumas del panel ----------

const data: VisitsData = {
  generatedAt: "2026-12-01T10:00:00Z",
  today: "2026-12-01",
  since: "2026-11-20",
  liveVisitors: 2,
  hours: [],
  days: [
    { day: "2026-12-01", dim: "pv", key: "", n: 30, visitors: 10 },
    { day: "2026-11-30", dim: "pv", key: "", n: 20, visitors: 8 },
    { day: "2026-11-20", dim: "pv", key: "", n: 100, visitors: 40 },
    { day: "2026-12-01", dim: "source", key: "instagram", n: 6, visitors: 5 },
    { day: "2026-11-30", dim: "source", key: "instagram", n: 4, visitors: 3 },
    { day: "2026-12-01", dim: "source", key: "directo", n: 24, visitors: 5 },
    { day: "2026-12-01", dim: "click", key: "wikiloc", n: 3, visitors: 2 },
    { day: "2026-12-01", dim: "funnel", key: "cta", n: 8, visitors: 6 },
    { day: "2026-12-01", dim: "path", key: "/preinscripcion", n: 7, visitors: 4 },
    { day: "2026-12-01", dim: "funnel", key: "form_start", n: 2, visitors: 2 },
    { day: "2026-12-01", dim: "eng", key: "/", n: 4, visitors: 4, dur: 200, scroll: 280 },
    { day: "2026-11-30", dim: "eng", key: "/", n: 6, visitors: 6, dur: 100, scroll: 320 },
  ],
};

test("fechas: addDays cruza el cambio de mes y año; inPeriod incluye hoy y excluye lo anterior", () => {
  assert.equal(addDays("2026-12-01", -1), "2026-11-30");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(inPeriod("2026-12-01", "2026-12-01", 1), true);
  assert.equal(inPeriod("2026-11-30", "2026-12-01", 1), false);
  assert.equal(inPeriod("2026-11-30", "2026-12-01", 2), true);
  assert.equal(inPeriod("2026-12-02", "2026-12-01", 7), false, "el futuro no cuenta");
});

test("kpis y total: suman solo los días del periodo", () => {
  assert.deepEqual(kpis(rowsIn(data, 1)), { pageviews: 30, visitors: 10, pagesPerVisit: 3 });
  assert.deepEqual(kpis(rowsIn(data, 7)), { pageviews: 50, visitors: 18, pagesPerVisit: 2.8 });
  assert.deepEqual(kpis(rowsIn(data, 30)), { pageviews: 150, visitors: 58, pagesPerVisit: 2.6 });
  assert.deepEqual(kpis([]), { pageviews: 0, visitors: 0, pagesPerVisit: 0 });
  assert.deepEqual(total(rowsIn(data, 7), "source", "instagram"), { n: 10, visitors: 8 });
});

test("sumByKey: agrupa entre días y ordena por visitantes", () => {
  const s = sumByKey(rowsIn(data, 7), "source");
  assert.deepEqual(s.map((x) => [x.key, x.visitors, x.n]), [["instagram", 8, 10], ["directo", 5, 24]]);
});

test("dailySeries: rellena con ceros los días sin visitas", () => {
  const s = dailySeries(data, 3);
  assert.deepEqual(s.map((x) => [x.day, x.visitors]), [["2026-11-29", 0], ["2026-11-30", 8], ["2026-12-01", 10]]);
});

test("engagement: medias de tiempo y scroll", () => {
  assert.deepEqual(engagement(rowsIn(data, 7)), { seconds: 30, scroll: 60, samples: 10 });
  assert.deepEqual(engagement([]), { seconds: 0, scroll: 0, samples: 0 });
});

test("funnelSteps: cada paso con su % sobre el primero y sobre el anterior; sin dividir por cero", () => {
  const f = funnelSteps(rowsIn(data, 1));
  assert.equal(f[0].label, "Visitaron la web");
  assert.deepEqual(f.map((x) => x.visitors), [10, 6, 4, 2, 0, 0, 0, 0, 0]);
  assert.deepEqual(f.map((x) => x.pctOfFirst), [100, 60, 40, 20, 0, 0, 0, 0, 0]);
  assert.deepEqual(f.map((x) => x.pctOfPrevious), [100, 60, 67, 50, 0, 0, 0, 0, 0]);
  assert.deepEqual(funnelSteps([]).map((x) => x.pctOfFirst), [0, 0, 0, 0, 0, 0, 0, 0, 0]);
});
