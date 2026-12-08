import Link from "next/link";
import { ClipboardPen, Footprints, Ticket } from "lucide-react";
import { socialRunVisible } from "@/lib/social-run";

// Los tres apartados de "Inscripción". Iconos: formulario a rellenar = preinscripción; entrada/dorsal = inscripción; huellas = Social Runs. Cada uno es su propia página (así los enlaces de los correos
// a /preinscripcion siguen funcionando) y esta fila de pestañas los une.
const TABS = [
  { id: "preinscripcion", href: "/preinscripcion", label: "Preinscripción", icon: ClipboardPen },
  { id: "inscripcion", href: "/inscripcion", label: "Inscripción", icon: Ticket },
  { id: "social-runs", href: "/social-runs", label: "Social Runs", icon: Footprints },
] as const;

export type InscriptionTabId = (typeof TABS)[number]["id"];

export function InscriptionTabs({ current }: { current: InscriptionTabId }) {
  // Las Social Runs solo tienen pestaña mientras sea pública (ver SOCIAL_RUN_VISIBLE en lib/social-run.ts).
  const tabs = TABS.filter((t) => t.id !== "social-runs" || socialRunVisible());

  return (
    <nav aria-label="Apartados de la inscripción" className="mt-8 flex flex-wrap gap-2">
      {tabs.map((t) => {
        const active = t.id === current;
        const Icon = t.icon;
        return (
          <Link
            key={t.id}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm transition-colors ${
              active
                ? "border-[var(--pine)] bg-[var(--pine)] font-semibold text-[var(--paper)]"
                : "border-[var(--border)] bg-[var(--paper-raised)] font-medium text-[var(--text-dim)] hover:border-[var(--pine)] hover:text-[var(--pine)]"
            }`}
          >
            <Icon size={16} className="shrink-0" aria-hidden="true" />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
