import { SOCIAL_RUN } from "@/lib/social-run";

// Banner «Con …»: los logos de Avista y Jenduda, con quienes se hace la Night Social Run, como en el cartel.
export function SocialRunPartners() {
  const names = SOCIAL_RUN.partners.map((p) => p.name).join(" y ");
  return (
    <aside aria-label={`Con ${names}`} className="mt-6 overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--paper-raised)]">
      <p className="bg-[var(--pine)] px-5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--pine-ink)]">
        Con
      </p>
      <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 px-5 py-5">
        {SOCIAL_RUN.partners.map((p, i) => (
          <span key={p.name} className="flex items-center gap-8">
            {i > 0 && (
              <span aria-hidden="true" className="text-3xl font-semibold leading-none text-[var(--text-faint)]">
                &amp;
              </span>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.logo} alt={p.name} width={p.width} height={p.height} decoding="async" className={`${p.imgClass} w-auto`} />
          </span>
        ))}
      </div>
    </aside>
  );
}
