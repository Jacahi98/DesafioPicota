// Mapa de la salida de la Social Run. A propósito NO es un iframe de Google: la CSP de la web (default-src 'self') lo bloquea y
// cargar Google obligaría a abrirla y a tocar la política de privacidad. Es el satélite que ya sirve la web (recortado y centrado
// en el local, public/social-run-mapa-liencres.webp) con un marcador propio; el botón abre Google Maps para llegar. Componente de servidor.
import Image from "next/image";
import { ArrowUpRight, MapPin } from "lucide-react";
import { SOCIAL_RUN } from "@/lib/social-run";

export function SocialRunMap() {
  const { place } = SOCIAL_RUN;
  return (
    <section aria-label="Cómo llegar" className="overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--paper-raised)]">
      <a
        href={place.mapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Abrir ${place.name} en Google Maps`}
        className="group relative block aspect-[16/10] w-full overflow-hidden sm:aspect-[2/1]"
      >
        <Image
          src="/social-run-mapa-liencres.webp"
          alt=""
          width={760}
          height={380}
          sizes="(min-width: 672px) 608px, 100vw"
          className="h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
        />
        {/* Velo suave arriba y abajo para que el marcador y el borde respiren sobre el satélite. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/25" />

        {/* El centro de la imagen es el local, así que el marcador va siempre en el centro (la punta, en el punto exacto). */}
        <span aria-hidden="true" className="absolute left-1/2 top-1/2">
          <span className="absolute -left-4 -top-2 h-8 w-8 rounded-full bg-[var(--accent-rose)]/40 motion-safe:animate-ping" />
          <span className="absolute -left-1.5 -top-1 h-3 w-3 rounded-full bg-[var(--accent-rose)]/60 blur-[1px]" />
          <MapPin
            size={44}
            strokeWidth={1.6}
            className="absolute -left-[22px] -top-[42px] fill-[var(--accent-rose)] text-[var(--paper-raised)] drop-shadow-md"
          />
          <span className="absolute left-5 top-[-38px] whitespace-nowrap rounded-sm bg-[var(--paper-raised)] px-3 py-1.5 text-[13px] font-semibold text-[var(--ink)] shadow-md">
            {place.name}
          </span>
        </span>
      </a>

      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">Punto de salida</p>
          <p className="mt-0.5 text-[15px] font-semibold leading-snug text-[var(--ink)]">{place.address}</p>
        </div>
        <a
          href={place.mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-sm bg-[var(--pine)] px-5 py-2.5 text-sm font-semibold text-[var(--pine-ink)] transition-opacity hover:opacity-90"
        >
          Cómo llegar <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
