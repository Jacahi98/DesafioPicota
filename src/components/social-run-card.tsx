// Tarjeta de una Social Run en la lista /social-runs. Componente de servidor. Muestra solo lo básico: cuándo (calendario), qué hora,
// dónde, cuántas plazas quedan y un botón. Los tres estados salen de los datos: sin fecha = próximamente, aforo lleno = completa.
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, MapPin } from "lucide-react";
import type { SocialRunCardData } from "@/data/social-runs";

const TZ = "Europe/Madrid";

// "2026-12-20" -> { day: "20", month: "DIC" } (mediodía para que ninguna zona horaria cambie el día).
function dateParts(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-ES", { timeZone: TZ, ...o }).format(d);
  return { day: f({ day: "numeric" }), month: f({ month: "short" }).replace(".", "").toUpperCase() };
}

type Status = "proximamente" | "abierta" | "ultimas" | "completa";

function statusOf(r: SocialRunCardData): Status {
  const left = Math.max(0, r.capacity - r.taken);
  if (r.dateISO === null || r.opensLabel) return "proximamente";
  if (left === 0) return "completa";
  return left <= 5 ? "ultimas" : "abierta";
}

const CHIP: Record<Status, { label: string; className: string }> = {
  proximamente: { label: "Próximamente", className: "border-dashed border-[var(--sea)] bg-[var(--paper-raised)] text-[var(--sea)]" },
  abierta: { label: "Plazas abiertas", className: "border-[var(--pine)] bg-[var(--paper-raised)] text-[var(--pine)]" },
  ultimas: { label: "Últimas plazas", className: "border-[var(--accent-rose)] bg-[var(--paper-raised)] text-[var(--accent-rose)]" },
  completa: { label: "Completa", className: "border-[var(--accent-rose)] bg-[var(--accent-rose)] text-[var(--paper-raised)]" },
};

// Tarjeta de DEMO: solo formas, ni una palabra en el HTML (ni título, ni fecha, ni estado, ni «ejemplo»), y la portada con nombre neutro. Así,
// aunque alguien abra los devtools, no hay nada que leer; el desenfoque es solo un remate visual. Mide lo mismo que una tarjeta real.
function DemoCard({ cover }: { cover: string | null }) {
  const bar = "block rounded-full bg-[var(--paper-sunken)]";
  return (
    <article aria-hidden="true" inert className="pointer-events-none flex w-full select-none flex-col overflow-hidden rounded-sm border border-dashed border-[var(--text-faint)] bg-[var(--paper-raised)] blur-[10px]">
      <div className="relative aspect-[16/8] w-full overflow-hidden bg-[var(--paper-sunken)]">
        {cover && <Image src={cover} alt="" width={760} height={380} sizes="(min-width: 640px) 360px, 100vw" className="h-full w-full scale-125 object-cover object-center blur-2xl" />}
        <span className="absolute left-4 top-4 h-14 w-14 rounded-sm bg-[var(--paper-raised)] shadow-md" />
        <span className="absolute right-4 top-4 h-6 w-28 rounded-full bg-[var(--paper-raised)] shadow-sm" />
      </div>
      <div className="flex flex-1 flex-col gap-4 px-5 py-5">
        <span className={`${bar} h-6 w-3/5`} />
        <div className="flex flex-col gap-3">
          <span className={`${bar} h-4 w-1/3`} />
          <span className={`${bar} h-4 w-1/2`} />
        </div>
        <div className="mt-auto flex flex-col gap-2">
          <span className={`${bar} h-3.5 w-2/5`} />
          <span className={`${bar} h-1.5 w-full`} />
        </div>
        <span className="block h-[42px] rounded-sm border border-[var(--border)]" />
      </div>
    </article>
  );
}

export function SocialRunCard({ run }: { run: SocialRunCardData }) {
  // Las tarjetas de demo no llevan ningún texto (ver DemoCard). Dejan de serlo con example: false en src/data/social-runs.ts.
  if (run.example) return <DemoCard cover={run.cover} />;

  const status = statusOf(run);
  const chip = CHIP[status];
  const left = Math.max(0, run.capacity - run.taken);
  const pct = run.capacity > 0 ? Math.min(100, Math.round((run.taken / run.capacity) * 100)) : 0;
  const date = run.dateISO ? dateParts(run.dateISO) : null;
  const canJoin = run.href !== null && (status === "abierta" || status === "ultimas");

  return (
    <article className="flex w-full flex-col overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--paper-raised)]">
      {/* Portada: el mapa de la salida si lo hay; si no, un fondo suave con un pin. Encima, el calendario y el estado. */}
      <div className="relative aspect-[16/8] w-full overflow-hidden bg-[var(--paper-sunken)]">
        {run.cover ? (
          <Image src={run.cover} alt="" width={760} height={380} sizes="(min-width: 640px) 360px, 100vw" className="h-full w-full object-cover object-center" />
        ) : (
          <div aria-hidden="true" className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--paper-sunken)] to-[var(--paper-raised)]">
            <MapPin size={44} strokeWidth={1.4} className="text-[var(--text-faint)] opacity-60" />
          </div>
        )}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/20" />

        <div className="absolute left-4 top-4 flex w-14 flex-col items-center rounded-sm bg-[var(--paper-raised)] px-1 py-1.5 text-center shadow-md">
          {date ? (
            <>
              <span className="font-mono text-[10px] font-semibold uppercase leading-none tracking-wider text-[var(--accent-rose)]">{date.month}</span>
              <span className="mt-1 font-mono text-2xl font-semibold leading-none text-[var(--ink)]">{date.day}</span>
            </>
          ) : (
            <>
              <span className="font-mono text-[10px] font-semibold uppercase leading-none tracking-wider text-[var(--text-faint)]">Fecha</span>
              <span className="mt-1 font-mono text-2xl font-semibold leading-none text-[var(--text-faint)]">?</span>
            </>
          )}
        </div>

        <span
          className={`absolute right-4 top-4 rounded-full border px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider shadow-sm ${chip.className}`}
        >
          {chip.label}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-4 px-5 py-5">
        <div>
          <h2 className="mt-0.5 text-xl font-semibold leading-tight tracking-tight text-[var(--ink)]">{run.title}</h2>
          {run.partners && run.partners.length > 0 && <p className="mt-0.5 text-sm text-[var(--text-faint)]">con {run.partners.join(" y ")}</p>}
        </div>

        <ul className="flex flex-col gap-2 text-[15px] text-[var(--ink)]">
          <li className="flex items-center gap-2.5">
            <Clock size={16} className="shrink-0 text-[var(--pine)]" aria-hidden="true" />
            <span className={run.time ? "" : "text-[var(--text-faint)]"}>{run.time ? `${run.time} h` : "Hora por confirmar"}</span>
          </li>
          <li className="flex items-center gap-2.5">
            <MapPin size={16} className="shrink-0 text-[var(--pine)]" aria-hidden="true" />
            <span className={run.place ? "" : "text-[var(--text-faint)]"}>{run.place ?? "Lugar por confirmar"}</span>
          </li>
        </ul>

        <div className="mt-auto">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-[var(--text-dim)]">
              {status === "proximamente" ? (run.opensLabel ? `${run.capacity} plazas · inscripción el ${run.opensLabel}` : `${run.capacity} plazas`) : status === "completa" ? "Plazas agotadas" : `${left} ${left === 1 ? "plaza libre" : "plazas libres"} de ${run.capacity}`}
            </span>
          </div>
          <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--paper-sunken)]">
            <div
              className={`h-full rounded-full ${status === "completa" || status === "ultimas" ? "bg-[var(--accent-rose)]" : "bg-[var(--pine)]"}`}
              style={{ width: `${status === "proximamente" ? 0 : pct}%` }}
            />
          </div>
        </div>

        {run.href !== null && run.opensLabel ? (
          <Link
            href={run.href}
            className="inline-flex items-center justify-center gap-1.5 rounded-sm border border-[var(--pine)] px-5 py-2.5 text-sm font-semibold text-[var(--pine)] transition-colors hover:bg-[var(--paper-sunken)]"
          >
            Abre el {run.opensLabel} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        ) : canJoin ? (
          <Link
            href={run.href!}
            className="inline-flex items-center justify-center gap-1.5 rounded-sm bg-[var(--pine)] px-5 py-2.5 text-sm font-semibold text-[var(--pine-ink)] transition-opacity hover:opacity-90"
          >
            Apuntarme <ArrowRight size={16} aria-hidden="true" />
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex cursor-not-allowed items-center justify-center rounded-sm border border-[var(--border)] px-5 py-2.5 text-sm font-semibold text-[var(--text-faint)]"
          >
            {status === "completa" ? "Completa" : status === "proximamente" ? "Próximamente" : "Apuntarme"}
          </span>
        )}
      </div>
    </article>
  );
}
