"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  CLICK_LABELS,
  PERIODS,
  SOURCE_LABELS,
  VIEW_LABELS,
  dailySeries,
  engagement,
  funnelSteps,
  kpis,
  labelOf,
  rowsIn,
  sumByKey,
  total,
  type Counted,
  type Period,
  type VisitsData,
} from "@/lib/analytics-summary";
import { OPT_OUT_KEY } from "@/lib/track";

// Pestaña "visitas" del panel: cuánta gente entra en la web y qué hace. Los datos vienen de la analítica propia (anónima, sin cookies;
// ver src/lib/analytics.ts). Las cifras de varios días suman los visitantes de CADA día: quien vuelve otro día cuenta otra vez.

const W = 360;
const fmtNum = new Intl.NumberFormat("es-ES");
const dayFmt = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const weekdayFmt = new Intl.DateTimeFormat("es-ES", { weekday: "short", timeZone: "UTC" });
const dayLabel = (day: string) => dayFmt.format(new Date(`${day}T12:00:00Z`)).replace(".", "");
const weekdayLabel = (day: string) => weekdayFmt.format(new Date(`${day}T12:00:00Z`)).replace(".", "");

const Panel = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] p-3.5">
    <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">{title}</h3>
    {children}
  </section>
);

const Note = ({ children }: { children: React.ReactNode }) => <p className="mt-2 text-[11px] text-[var(--text-faint)]">{children}</p>;

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-3 py-2.5 sm:px-4 sm:py-3">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sea)] sm:text-[11px]">{label}</p>
      <p className="mt-1 text-lg text-[var(--ink)] lg:text-xl">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-[var(--text-faint)]">{hint}</p>}
    </div>
  );
}

// Lista de barras con etiqueta ancha, cifra principal y, si se pide, el % sobre un total.
function BarList({ items, of, wide = false, empty = "Sin datos todavía." }: { items: { label: string; n: number; sub?: string }[]; of?: number; wide?: boolean; empty?: string }) {
  if (items.length === 0) return <p className="text-xs text-[var(--text-faint)]">{empty}</p>;
  const max = Math.max(1, ...items.map((i) => i.n));
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((i) => (
        // En pantallas estrechas el texto va entero arriba (con la cifra) y la barra debajo; desde `sm`, todo en una fila.
        <li key={i.label} className={`grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 text-xs ${wide ? "sm:grid-cols-[minmax(0,19rem)_1fr_auto]" : "sm:grid-cols-[minmax(0,13rem)_1fr_auto]"}`}>
          <span className="text-[var(--text-dim)] sm:truncate" title={i.label}>
            {i.label}
          </span>
          <span className="order-3 col-span-2 h-2.5 bg-[var(--paper-sunken)] sm:order-2 sm:col-span-1">
            <span className="block h-full bg-[var(--pine)]" style={{ width: `${(i.n / max) * 100}%` }} />
          </span>
          <span className="order-2 min-w-[3.4rem] text-right tabular-nums text-[var(--ink)] sm:order-3">
            {fmtNum.format(i.n)}
            {of && of > 0 ? <span className="ml-1 text-[10px] text-[var(--text-faint)]">{Math.round((i.n / of) * 100)}%</span> : null}
            {i.sub ? <span className="ml-1 text-[10px] text-[var(--text-faint)]">{i.sub}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

const top = (list: Counted[], n: number) => list.slice(0, n);

/* ---------- gráficas (SVG a mano, como las del resumen) ---------- */
interface Bucket {
  key: string;
  a: number; // visitantes
  b: number; // páginas vistas
  tick: string;
  tick2?: string;
  tick2Always?: boolean; // la segunda fila (el día) sale aunque la hora no toque rótulo: la medianoche en el gráfico por horas
  title: string;
}

function BucketChart({ buckets, sel, onSel, label }: { buckets: Bucket[]; sel: number; onSel: (i: number) => void; label: string }) {
  const H = 150, padL = 28, padB = 26, padT = 8, padR = 4;
  const n = Math.max(1, buckets.length);
  const bw = (W - padL - padR) / n;
  const max = Math.max(1, ...buckets.map((b) => b.b));
  const plotH = H - padB - padT;
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const every = n > 36 ? 12 : n > 20 ? 6 : n > 12 ? 3 : 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label}>
      {[0, Math.round(max / 2), max].map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth="0.6" />
          <text x={padL - 4} y={y(t) + 3} textAnchor="end" fontSize="8" fill="var(--text-faint)">
            {t}
          </text>
        </g>
      ))}
      {buckets.map((b, i) => {
        const x = padL + i * bw;
        return (
          <g key={b.key}>
            {b.b > 0 && <rect x={x + 0.8} y={y(b.b)} width={Math.max(1, bw - 1.6)} height={(b.b / max) * plotH} fill="var(--pine)" opacity="0.32" rx="0.8" />}
            {b.a > 0 && <rect x={x + 0.8} y={y(b.a)} width={Math.max(1, bw - 1.6)} height={(b.a / max) * plotH} fill="var(--pine)" opacity={sel === i ? 1 : 0.8} rx="0.8" />}
            {sel === i && <rect x={x} y={padT} width={bw} height={plotH} fill="none" stroke="var(--ink)" strokeWidth="0.7" strokeDasharray="2 2" />}
            <rect x={x} y={padT} width={bw} height={plotH} fill="transparent" onClick={() => onSel(i)} style={{ cursor: "pointer" }} />
            {i % every === 0 && (
              <text x={x + bw / 2} y={H - 13} textAnchor="middle" fontSize="8" fill="var(--text-faint)">
                {b.tick}
              </text>
            )}
            {b.tick2 && (i % every === 0 || b.tick2Always) && (
              <text x={x + bw / 2} y={H - 3} textAnchor="middle" fontSize="7.5" fill="var(--sea)">
                {b.tick2}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function BucketPanel({ title, buckets, unit }: { title: string; buckets: Bucket[]; unit: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const sel = picked ?? Math.max(0, buckets.length - 1);
  const b = buckets[sel];
  const peak = buckets.reduce((m, x) => (x.a > m.a ? x : m), buckets[0] ?? { key: "", a: 0, b: 0, tick: "", title: "" });
  return (
    <Panel title={title}>
      <BucketChart buckets={buckets} sel={sel} onSel={setPicked} label={title} />
      <p className="mt-2 min-h-[2.4rem] text-xs text-[var(--text-dim)]">
        {b ? (
          <>
            <span className="capitalize">{b.title}</span>: <strong className="text-[var(--ink)]">{fmtNum.format(b.a)}</strong> {b.a === 1 ? "visitante" : "visitantes"} ·{" "}
            <strong className="text-[var(--ink)]">{fmtNum.format(b.b)}</strong> {b.b === 1 ? "página vista" : "páginas vistas"}
          </>
        ) : null}
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-dim)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 bg-[var(--pine)]" aria-hidden="true" /> visitantes
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 bg-[var(--pine)] opacity-35" aria-hidden="true" /> páginas vistas (por eso asoma por encima: cada visitante abre varias)
        </span>
      </p>
      <Note>
        {peak && peak.a > 0 ? `Punta: ${peak.title} con ${fmtNum.format(peak.a)} visitantes ${unit}. ` : ""}Toca una barra para ver su detalle.
      </Note>
    </Panel>
  );
}

/* ---------- ajuste "no contar mis visitas" ---------- */
function subscribeOptOut(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("picota-notrack", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("picota-notrack", cb);
  };
}
const readOptOut = () => {
  try {
    return window.localStorage.getItem(OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
};

function OptOut() {
  const off = useSyncExternalStore(subscribeOptOut, readOptOut, () => false);
  const set = (v: boolean) => {
    try {
      if (v) window.localStorage.setItem(OPT_OUT_KEY, "1");
      else window.localStorage.removeItem(OPT_OUT_KEY);
    } catch {
      /* sin acceso al almacenamiento */
    }
    window.dispatchEvent(new Event("picota-notrack"));
  };
  return (
    <Panel title="Tus propias visitas">
      <label className="flex cursor-pointer items-start gap-2 text-xs text-[var(--text-dim)]">
        <input type="checkbox" checked={off} onChange={(e) => set(e.target.checked)} className="mt-0.5 accent-[var(--pine)]" />
        <span>
          No contar mis visitas a la web desde este navegador. <span className="text-[var(--text-faint)]">(El panel ya nunca se cuenta. Esto evita que tus pruebas o tus revisiones de la web inflen los números.)</span>
        </span>
      </label>
    </Panel>
  );
}

/* ---------- vista ---------- */
const regionNames = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["es"], { type: "region" }) : null;
const countryName = (code: string) => {
  if (code === "?") return "Desconocido";
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
};

export function VisitsView({ data }: { data: VisitsData }) {
  const [period, setPeriod] = useState<Period>(7);
  const rows = useMemo(() => rowsIn(data, period), [data, period]);

  const k = kpis(rows);
  const home = engagement(rows, "/");
  const homeVisitors = total(rows, "path", "/").visitors;
  const nSeconds = home.seconds >= 60 ? `${Math.floor(home.seconds / 60)} min ${String(home.seconds % 60).padStart(2, "0")} s` : `${home.seconds} s`;

  const dayBuckets: Bucket[] = useMemo(
    () =>
      dailySeries(data, 30).map((d) => ({
        key: d.day,
        a: d.visitors,
        b: d.pageviews,
        tick: dayLabel(d.day).split(" ")[0],
        tick2: weekdayLabel(d.day),
        title: `${weekdayLabel(d.day)} ${dayLabel(d.day)}`,
      })),
    [data]
  );
  const hourBuckets: Bucket[] = useMemo(
    () =>
      data.hours.map((h) => {
        const [day, time] = h.hour.split("T");
        const midnight = time.startsWith("00");
        return { key: h.hour, a: h.visitors, b: h.pv, tick: time.slice(0, 2) + "h", tick2: midnight ? dayLabel(day) : undefined, tick2Always: midnight, title: `${dayLabel(day)}, ${time.slice(0, 2)}h` };
      }),
    [data]
  );

  const sources = sumByKey(rows, "source");
  const pages = sumByKey(rows, "path");
  const clicks = sumByKey(rows, "click");
  const views = sumByKey(rows, "view");
  const devices = sumByKey(rows, "device");
  const browsers = sumByKey(rows, "browser");
  const systems = sumByKey(rows, "os");
  const countries = sumByKey(rows, "country");
  const funnel = funnelSteps(rows);
  const sourceTotal = sources.reduce((s, x) => s + x.visitors, 0);
  const empty = data.days.length === 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Periodo">
        {PERIODS.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => setPeriod(p.value)}
            aria-pressed={period === p.value}
            className={`rounded-sm border px-3 py-1.5 text-xs ${period === p.value ? "border-[var(--pine)] bg-[var(--pine)] text-[var(--pine-ink)]" : "border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--ink)]"}`}
          >
            {p.label}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-[var(--text-faint)]">{data.liveVisitors > 0 ? `● ${data.liveVisitors} ${data.liveVisitors === 1 ? "persona" : "personas"} ahora mismo` : "nadie ahora mismo"}</span>
      </div>

      {empty && (
        <p className="rounded-sm border border-dashed border-[var(--border)] px-3 py-4 text-xs text-[var(--text-dim)]">
          Todavía no hay visitas registradas. Se empiezan a contar desde que se publica esta versión de la web: en cuanto entre alguien, aparecerá aquí.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 font-mono sm:grid-cols-4 sm:gap-3">
        <Kpi label="visitantes" value={fmtNum.format(k.visitors)} hint={period > 1 ? "suma de cada día" : "hoy"} />
        <Kpi label="páginas vistas" value={fmtNum.format(k.pageviews)} />
        <Kpi label="páginas por visita" value={String(k.pagesPerVisit).replace(".", ",")} />
        <Kpi label="tiempo en la portada" value={home.samples > 0 ? nSeconds : "—"} hint={home.samples > 0 ? `baja el ${home.scroll}% de media` : undefined} />
      </div>

      <BucketPanel title="Visitas por día (30 días)" buckets={dayBuckets} unit="ese día" />
      <BucketPanel title="Visitas por hora (48 horas)" buckets={hourBuckets} unit="esa hora" />

      <div className="grid gap-3 md:grid-cols-2">
        <Panel title="De dónde llegan">
          <BarList items={top(sources, 10).map((s) => ({ label: labelOf(SOURCE_LABELS, s.key), n: s.visitors }))} of={sourceTotal} />
          <Note>«Directo» incluye enlaces escritos, favoritos y las apps que no dicen de dónde vienes (muchas veces WhatsApp).</Note>
        </Panel>
        <Panel title="Páginas más vistas">
          <BarList items={top(pages, 10).map((p) => ({ label: p.key, n: p.n, sub: `${fmtNum.format(p.visitors)} vis.` }))} />
        </Panel>
      </div>

      <Panel title="Embudo de la preinscripción">
        <BarList items={funnel.map((f) => ({ label: f.label, n: f.visitors }))} of={funnel[0].visitors} wide />
        <Note>El porcentaje es sobre quienes visitaron la web.</Note>
        <Note>
          Cada paso cuenta visitantes de cada día. Mientras la preinscripción esté cerrada, los pasos del formulario se quedan a cero: se rellenarán al abrir la inscripción.
        </Note>
      </Panel>

      <div className="grid gap-3 md:grid-cols-2">
        <Panel title="Qué hacen: clics">
          <BarList items={top(clicks, 14).map((c) => ({ label: labelOf(CLICK_LABELS, c.key), n: c.n, sub: `${fmtNum.format(c.visitors)} vis.` }))} empty="Todavía nadie ha pulsado nada de lo medido." />
        </Panel>
        <Panel title="Hasta dónde llegan en la portada">
          <BarList items={Object.keys(VIEW_LABELS).filter((key) => views.some((v) => v.key === key)).map((key) => ({ label: labelOf(VIEW_LABELS, key), n: views.find((v) => v.key === key)?.visitors ?? 0 }))} of={homeVisitors} />
          <Note>Porcentaje sobre quienes abrieron la portada.</Note>
        </Panel>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Panel title="Dispositivo">
          <BarList items={top(devices, 5).map((d) => ({ label: d.key, n: d.visitors }))} of={devices.reduce((s, x) => s + x.visitors, 0)} />
          <p className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">Sistema</p>
          <BarList items={top(systems, 5).map((d) => ({ label: d.key, n: d.visitors }))} of={systems.reduce((s, x) => s + x.visitors, 0)} />
        </Panel>
        <Panel title="Navegador y país">
          <BarList items={top(browsers, 6).map((d) => ({ label: d.key, n: d.visitors }))} of={browsers.reduce((s, x) => s + x.visitors, 0)} />
          <p className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">País</p>
          <BarList items={top(countries, 6).map((d) => ({ label: countryName(d.key), n: d.visitors }))} of={countries.reduce((s, x) => s + x.visitors, 0)} />
        </Panel>
      </div>

      <OptOut />

      <p className="text-[11px] leading-relaxed text-[var(--text-faint)]">
        Analítica propia, anónima y sin cookies: no se guarda la IP ni nada que identifique a nadie, y el código de visitante cambia cada día, así que
        los «visitantes» de varios días suman los de cada día. Los bots y rastreadores no cuentan. Se conservan 180 días.
        {data.since ? ` Datos desde el ${dayLabel(data.since)}.` : ""}
      </p>
    </div>
  );
}
