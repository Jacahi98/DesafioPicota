"use client";

import { useMemo } from "react";
import type { SocialRunRow } from "@/components/social-run-panel";

// Gráficas de la pestaña «social run» del panel. Todo se calcula en el navegador con las filas que ya llegan (fecha de alta y sexo):
// no hace falta tocar la base de datos. Las fechas y horas van en hora de Madrid, no en UTC, para que las altas de la tarde no salgan corridas.
// Mismo estilo que las gráficas del resumen: SVG con las variables de color del panel.

const TZ = "Europe/Madrid";
const MAX_DAYS = 60; // la gráfica por día enseña como mucho los últimos 60 días

const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); // AAAA-MM-DD
const hourOf = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(d));
const shortDay = (key: string) => {
  const [, m, d] = key.split("-");
  return `${Number(d)}/${Number(m)}`;
};

// Todos los días entre dos claves AAAA-MM-DD, ambas incluidas. Con Date.UTC: sumar días en UTC no se ve afectado por el cambio de hora.
function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const utc = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  for (let t = utc(from); t <= utc(to); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

type Col = { key: string; label: string; n: number; highlight?: boolean };

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-4 py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">{title}</h3>
        {note && <p className="text-[11px] text-[var(--text-faint)]">{note}</p>}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Columns({ cols, ariaLabel, unit }: { cols: Col[]; ariaLabel: string; unit: string }) {
  const W = 600;
  const H = 150;
  const padL = 26;
  const padR = 6;
  const padT = 12;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const max = Math.max(1, ...cols.map((c) => c.n));
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const bw = plotW / cols.length;
  const step = Math.ceil(cols.length / 12); // como mucho ~12 etiquetas en el eje
  const showValues = bw >= 16;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={ariaLabel}>
      {[0, max].map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth="0.6" />
          <text x={padL - 4} y={y(t) + 3} textAnchor="end" fontSize="8" fill="var(--text-faint)">
            {t}
          </text>
        </g>
      ))}
      {cols.map((c, i) => {
        const x = padL + i * bw;
        const h = (c.n / max) * plotH;
        return (
          <g key={c.key}>
            <rect x={x + 0.8} y={y(c.n)} width={Math.max(1, bw - 1.6)} height={h} fill={c.highlight ? "var(--sea)" : "var(--pine)"} opacity="0.85" rx="0.5">
              <title>{`${c.label}: ${c.n} ${unit}`}</title>
            </rect>
            {c.n === 0 && <rect x={x + 0.8} y={padT + plotH - 1.2} width={Math.max(1, bw - 1.6)} height="1.2" fill="var(--border)" />}
            {showValues && c.n > 0 && (
              <text x={x + bw / 2} y={y(c.n) - 2.5} textAnchor="middle" fontSize="8" fill="var(--ink)">
                {c.n}
              </text>
            )}
            {i % step === 0 && (
              <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="8" fill="var(--text-faint)">
                {c.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Occupancy({ taken, capacity }: { taken: number; capacity: number }) {
  const pct = Math.min(100, Math.round((taken / capacity) * 100));
  const left = Math.max(0, capacity - taken);
  return (
    <div>
      <div
        className="h-5 w-full overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--paper)]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={capacity}
        aria-valuenow={Math.min(taken, capacity)}
        aria-label="Plazas ocupadas"
      >
        <div className={`h-full ${left === 0 ? "bg-[var(--accent-rose)]" : "bg-[var(--pine)]"}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-sm text-[var(--ink)]">
        {taken} de {capacity} · {pct}%{" "}
        <span className={left === 0 ? "text-[var(--accent-rose)]" : "text-[var(--text-dim)]"}>{left === 0 ? "· completo" : `· ${left} libres`}</span>
      </p>
    </div>
  );
}

function Split({ items, total }: { items: [string, number][]; total: number }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map(([label, n]) => {
        const pct = total ? Math.round((n / total) * 100) : 0;
        return (
          <li key={label} className="grid grid-cols-[8.5rem_1fr_auto] items-center gap-3 text-sm">
            <span className="truncate text-[var(--text-dim)]">{label}</span>
            <span className="h-3 overflow-hidden rounded-sm bg-[var(--paper)]">
              <span className="block h-full bg-[var(--pine)]" style={{ width: `${pct}%` }} />
            </span>
            <span className="tabular-nums text-[var(--ink)]">
              {n} <span className="text-[var(--text-faint)]">· {pct}%</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function SocialRunCharts({ rows, capacity }: { rows: SocialRunRow[]; capacity: number }) {
  const stats = useMemo(() => {
    const dates = rows.map((r) => new Date(r.createdAt));

    // Altas por día: desde el primer día con alta (o desde hace 60 días, si es anterior) hasta hoy, con los días vacíos a cero.
    const perDay = new Map<string, number>();
    for (const d of dates) perDay.set(dayKey(d), (perDay.get(dayKey(d)) ?? 0) + 1);
    const today = dayKey(new Date());
    const first = [...perDay.keys()].sort()[0] ?? today;
    const all = daysBetween(first, today);
    const days: Col[] = all.slice(-MAX_DAYS).map((k) => ({ key: k, label: shortDay(k), n: perDay.get(k) ?? 0, highlight: k === today }));

    // Altas por hora del día (0–23), sumando todos los días.
    const perHour = Array.from({ length: 24 }, () => 0);
    for (const d of dates) perHour[hourOf(d)] += 1;
    const peak = Math.max(...perHour);
    const hours: Col[] = perHour.map((n, h) => ({ key: String(h), label: `${h}h`, n, highlight: peak > 0 && n === peak }));

    // Reparto por sexo, de más a menos.
    const perSex = new Map<string, number>();
    for (const r of rows) perSex.set(r.sexLabel, (perSex.get(r.sexLabel) ?? 0) + 1);
    const sex = [...perSex.entries()].sort((a, b) => b[1] - a[1]);

    return { days, hours, sex, truncated: all.length > MAX_DAYS };
  }, [rows]);

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Plazas ocupadas">
        <Occupancy taken={rows.length} capacity={capacity} />
      </Panel>
      {rows.length === 0 ? (
        <p className="flex items-center rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-4 py-3.5 text-sm text-[var(--text-dim)]">
          {"// el resto de gráficas aparecen con la primera inscripción"}
        </p>
      ) : (
        <Panel title="Reparto por sexo">
          <Split items={stats.sex} total={rows.length} />
        </Panel>
      )}
      {rows.length > 0 && (
        <>
          <Panel title="Altas por día" note={stats.truncated ? `últimos ${MAX_DAYS} días · hoy en color` : "hoy en color"}>
            <Columns cols={stats.days} ariaLabel="Altas por día" unit="altas" />
          </Panel>
          <Panel title="Altas por hora del día" note="hora de Madrid · la hora punta en color">
            <Columns cols={stats.hours} ariaLabel="Altas por hora del día" unit="altas" />
          </Panel>
        </>
      )}
    </div>
  );
}
