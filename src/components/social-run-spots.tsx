// Contador visual de las plazas: un punto por plaza (relleno = ocupada). Es un componente de servidor: se pinta con el número real
// de inscripciones en cada petición.
import { SOCIAL_RUN, spotsLeft } from "@/lib/social-run";

export function SocialRunSpots({ taken }: { taken: number }) {
  const total = SOCIAL_RUN.capacity;
  const left = spotsLeft(taken);
  const filled = Math.min(total, Math.max(0, taken));
  const full = left === 0;
  const lowStock = !full && left <= 5;

  return (
    <section
      aria-label="Plazas de la Social Run"
      className="rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-5 py-6 sm:px-7"
    >
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">Plazas</p>
          <p className="mt-1 flex items-baseline gap-2 text-[var(--ink)]">
            <span className={`font-mono text-5xl font-semibold leading-none tracking-tight ${full ? "text-[var(--accent-rose)]" : "text-[var(--pine)]"}`}>
              {left}
            </span>
            <span className="text-[15px] text-[var(--text-dim)]">
              {full ? "plazas · agotadas" : left === 1 ? `plaza libre de ${total}` : `plazas libres de ${total}`}
            </span>
          </p>
        </div>
        {lowStock && (
          <span className="rounded-full border border-[var(--accent-rose)] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-rose)]">
            Últimas plazas
          </span>
        )}
      </div>

      {/* Un punto por plaza (25): 5 por fila en móvil y todos en una fila en pantallas anchas. Decorativo: el dato real ya está en el texto de arriba. */}
      <ul aria-hidden="true" className="mt-5 grid grid-cols-5 gap-x-2 gap-y-2.5 sm:grid-cols-[repeat(25,minmax(0,1fr))] sm:gap-x-1.5">
        {Array.from({ length: total }, (_, i) => (
          <li
            key={i}
            className={`mx-auto h-3 w-3 rounded-full border-2 sm:h-3.5 sm:w-3.5 ${
              i < filled ? "border-[var(--pine)] bg-[var(--pine)]" : "border-[var(--border)] bg-transparent"
            }`}
          />
        ))}
      </ul>
    </section>
  );
}
