import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { BackHome } from "@/components/back-home";
import { InscriptionTabs } from "@/components/inscription-tabs";
import { SocialRunForm } from "@/components/social-run-form";
import { SocialRunSpots } from "@/components/social-run-spots";
import { SocialRunMap } from "@/components/social-run-map";
import { SocialRunPartners } from "@/components/social-run-partners";
import { SOCIAL_RUN, SOCIAL_RUN_OPENS_LABEL, socialRunOpen, socialRunVisible, spotsLeft } from "@/lib/social-run";
import { countSocialRunRegistrations } from "@/lib/social-run-db";

export const metadata: Metadata = {
  title: "Night Social Run | Desafío Picota",
  description: "Salida nocturna para correr juntos el domingo 20 de diciembre. 25 plazas.",
  alternates: { canonical: "/social-run" },
};

// Se renderiza en cada petición: el contador de plazas sale siempre del número real de inscripciones.
export const dynamic = "force-dynamic";

const FACTS = [
  { icon: CalendarDays, label: "Cuándo", value: SOCIAL_RUN.whenShort },
  { icon: MapPin, label: "Dónde", value: SOCIAL_RUN.where },
] as const;

export default async function SocialRunPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  // Oculta = 404, igual que una página que no existe (ver SOCIAL_RUN_VISIBLE en lib/social-run.ts).
  if (!socialRunVisible()) notFound();

  // Si la base falla (o la tabla aún no existe) se trata como "ninguna apuntada": el servidor sigue siendo la autoridad y rechaza el envío.
  let taken = 0;
  try {
    taken = await countSocialRunRegistrations();
  } catch {
    taken = 0;
  }
  // SOLO en local: ?demo=27 enseña el contador con 27 apuntadas, para revisar el diseño sin datos.
  if (process.env.NODE_ENV !== "production") {
    const demo = Number((await searchParams).demo);
    if (Number.isInteger(demo) && demo >= 0) taken = demo;
  }
  const soldOut = spotsLeft(taken) === 0;
  const open = socialRunOpen();

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-14 sm:px-8 sm:py-20">
        <BackHome />
        <InscriptionTabs current="social-runs" />
        <Link href="/social-runs" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--pine)] transition-colors hover:text-[var(--accent-rose)]">
          <ArrowLeft size={14} aria-hidden="true" /> Todas las Social Runs
        </Link>

        <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-tight text-[var(--ink)] sm:text-5xl">
          Night Social Run
        </h1>

        <SocialRunPartners />

        <dl className="mt-9 grid gap-3 sm:grid-cols-2">
          {FACTS.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.label} className="flex gap-3.5 rounded-sm border border-[var(--border)] bg-[var(--paper-raised)] px-4 py-4">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[var(--pine)] text-[var(--pine)]">
                  <Icon size={17} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--sea)]">{f.label}</dt>
                  <dd className="mt-0.5 text-[15px] font-semibold leading-snug text-[var(--ink)]">{f.value}</dd>
                </div>
              </div>
            );
          })}
        </dl>

        <div className="mt-6">
          <SocialRunMap />
        </div>

        <div className="mt-6">
          <SocialRunSpots taken={taken} />
        </div>

        <div className="mt-10">
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">{!open ? "Inscripción" : soldOut ? "Completo" : "Apúntate"}</h2>
          {!open ? (
            <p
              role="status"
              className="mt-4 rounded-sm border-2 border-dashed border-[var(--sea)] bg-[var(--paper-raised)] px-5 py-4 text-[15px] text-[var(--ink)]"
            >
              <strong>Las inscripciones abren el {SOCIAL_RUN_OPENS_LABEL}.</strong> Vuelve entonces para apuntarte: hay {SOCIAL_RUN.capacity} plazas.
            </p>
          ) : soldOut ? (
            <p
              role="status"
              className="mt-4 rounded-sm border-2 border-[var(--accent-rose)] bg-[var(--paper-raised)] px-5 py-4 text-[15px] text-[var(--ink)]"
            >
              La Night Social Run está completa: las {SOCIAL_RUN.capacity} plazas están ocupadas. ¡Gracias a todo el mundo que se ha apuntado!
            </p>
          ) : (
            <>
              <p className="mt-2 text-[15px] leading-relaxed text-[var(--text-dim)]">
                Rellena tus datos y tendrás tu plaza al momento. Te llegará un correo con tu localizador.
              </p>
              <div className="mt-6">
                <SocialRunForm />
              </div>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
