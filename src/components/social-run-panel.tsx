"use client";

import { useMemo, useState } from "react";
import { releaseSocialRunSpotAction } from "@/app/panel/actions";

// Pestaña «social run» del panel: quién está apuntado (de las 40 plazas), cuántos por ritmo, buscador, exportación a CSV y liberar plaza.
// Solo se monta si la Social Run es visible (ver lib/social-run.ts): oculta = el panel ni la menciona.

export type SocialRunRow = {
  id: string;
  createdAt: string; // ISO
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  emergencyPhone: string;
  pace: string;
  paceLabel: string;
  reference: string;
};

const TZ = "Europe/Madrid";
const when = (iso: string) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: TZ, hourCycle: "h23", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function csvOf(rows: SocialRunRow[]) {
  const head = ["fecha", "nombre", "apellidos", "email", "telefono", "telefono_emergencia", "ritmo", "localizador"];
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = rows.map((r) => [when(r.createdAt), r.firstName, r.lastName, r.email, r.phone, r.emergencyPhone, r.paceLabel, r.reference].map(esc).join(","));
  return "﻿" + [head.join(","), ...lines].join("\r\n");
}

function downloadCsv(rows: SocialRunRow[]) {
  const url = URL.createObjectURL(new Blob([csvOf(rows)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "social-run-inscritos.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// Dos pasos para no liberar una plaza de un clic sin querer: primero pide confirmación, luego manda el formulario de servidor.
function ReleaseButton({ id, name }: { id: string; name: string }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="py-1.5 text-xs text-[var(--accent-rose)] underline underline-offset-2">
        [ liberar plaza ]
      </button>
    );
  }
  return (
    <form action={releaseSocialRunSpotAction} className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <input type="hidden" name="id" value={id} />
      <span className="text-xs text-[var(--ink)]">¿Liberar la plaza de {name}?</span>
      <button type="submit" className="py-1.5 text-xs font-semibold text-[var(--accent-rose)] underline underline-offset-2">
        [ sí, liberar ]
      </button>
      <button type="button" onClick={() => setAsking(false)} className="py-1.5 text-xs text-[var(--text-dim)] underline underline-offset-2">
        [ no ]
      </button>
    </form>
  );
}

export function SocialRunPanel({ rows, capacity }: { rows: SocialRunRow[]; capacity: number }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const t = norm(q.trim());
    if (!t) return rows;
    return rows.filter((r) => norm(`${r.firstName} ${r.lastName} ${r.email} ${r.phone} ${r.reference}`).includes(t));
  }, [rows, q]);

  const byPace = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.paceLabel, (m.get(r.paceLabel) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);
  const max = Math.max(1, ...byPace.map(([, n]) => n));
  const left = Math.max(0, capacity - rows.length);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          ["apuntados", `${rows.length}`],
          ["plazas libres", `${left}`],
          ["aforo", `${capacity}`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-3 py-2.5 sm:px-4 sm:py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sea)] sm:text-[11px]">{label}</p>
            <p className={`mt-1 text-lg sm:text-xl ${label === "plazas libres" && left === 0 ? "text-[var(--accent-rose)]" : "text-[var(--ink)]"}`}>{value}</p>
          </div>
        ))}
      </div>

      {byPace.length > 0 && (
        <section className="rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-4 py-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">por ritmo</p>
          <ul className="flex flex-col gap-1.5 text-sm">
            {byPace.map(([label, n]) => (
              <li key={label} className="grid grid-cols-[5.5rem_1fr_2rem] items-center gap-3">
                <span className="text-[var(--text-dim)]">{label}</span>
                <span className="h-2 rounded-full bg-[var(--paper-sunken)]">
                  <span className="block h-2 rounded-full bg-[var(--pine)]" style={{ width: `${(n / max) * 100}%` }} />
                </span>
                <span className="text-right tabular-nums text-[var(--ink)]">{n}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="buscar nombre, correo, teléfono o localizador_"
          aria-label="Buscar en la Social Run"
          className="min-w-0 flex-1 rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-3.5 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--pine)]"
        />
        <button
          type="button"
          onClick={() => downloadCsv(rows)}
          disabled={rows.length === 0}
          className="text-sm text-[var(--pine)] underline underline-offset-2 disabled:opacity-50"
        >
          [ descargar csv ]
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-4 py-6 text-center text-sm text-[var(--text-dim)]">
          {"// todavía no hay nadie apuntado"}
        </p>
      ) : filtered.length === 0 ? (
        <p className="px-1 py-4 text-sm text-[var(--text-dim)]">{"// nada coincide con la búsqueda"}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {filtered.map((r) => (
            <li key={r.id} className="rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-[15px] font-semibold text-[var(--ink)]">
                  {r.firstName} {r.lastName}{" "}
                  <span className="ml-1 inline-block rounded-sm border border-[var(--sea)] px-1.5 py-px align-middle text-[10px] font-semibold uppercase leading-snug tracking-wider text-[var(--sea)]">
                    {r.paceLabel}
                  </span>
                </p>
                <p className="text-xs text-[var(--text-faint)]">
                  {r.reference} · {when(r.createdAt)}
                </p>
              </div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm [overflow-wrap:anywhere]">
                <dt className="text-[var(--text-faint)]">correo</dt>
                <dd className="text-[var(--ink)]">
                  <a href={`mailto:${r.email}`} className="underline underline-offset-2">
                    {r.email}
                  </a>
                </dd>
                <dt className="text-[var(--text-faint)]">teléfono</dt>
                <dd className="text-[var(--ink)]">{r.phone}</dd>
                <dt className="text-[var(--text-faint)]">emergencia</dt>
                <dd className="text-[var(--ink)]">{r.emergencyPhone}</dd>
              </dl>
              <div className="mt-2">
                <ReleaseButton id={r.id} name={`${r.firstName} ${r.lastName}`} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
