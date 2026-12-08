import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { BackHome } from "@/components/back-home";
import { InscriptionTabs } from "@/components/inscription-tabs";
import { SocialRunCard } from "@/components/social-run-card";
import { SOCIAL_RUN, SOCIAL_RUN_OPENS_SHORT, socialRunOpen, socialRunVisible } from "@/lib/social-run";
import { countSocialRunRegistrations } from "@/lib/social-run-db";
import { EXAMPLE_RUNS, type SocialRunCardData } from "@/data/social-runs";

export const metadata: Metadata = {
  title: "Social Runs | Desafío Picota",
  description: "Salidas para correr juntos. Elige la tuya y apúntate.",
  alternates: { canonical: "/social-runs" },
};

// Se renderiza en cada petición: las plazas libres salen del número real de inscripciones.
export const dynamic = "force-dynamic";

export default async function SocialRunsPage() {
  // Oculta = 404, igual que /social-run (ver SOCIAL_RUN_VISIBLE en lib/social-run.ts).
  if (!socialRunVisible()) notFound();

  // Si la base falla (o la tabla aún no existe) se trata como "ninguna apuntada".
  let taken = 0;
  try {
    taken = await countSocialRunRegistrations();
  } catch {
    taken = 0;
  }

  // La única Social Run real; el resto son tarjetas de ejemplo (ver src/data/social-runs.ts).
  const real: SocialRunCardData = {
    id: "nocturna-liencres",
    title: SOCIAL_RUN.name,
    dateISO: "2026-12-20",
    time: "17:15",
    place: SOCIAL_RUN.place.name,
    capacity: SOCIAL_RUN.capacity,
    taken,
    href: "/social-run",
    cover: "/social-run-mapa-liencres.webp",
    example: false,
    partners: SOCIAL_RUN.partners.map((p) => p.name),
    opensLabel: socialRunOpen() ? null : SOCIAL_RUN_OPENS_SHORT,
  };
  const runs = [real, ...EXAMPLE_RUNS];

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-14 sm:px-8 sm:py-20">
        <BackHome />
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">Social Runs</h1>
        <InscriptionTabs current="social-runs" />

        <ul className="mt-8 grid gap-5 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
          {runs.map((run) => (
            <li key={run.id} className="flex min-w-0">
              <SocialRunCard run={run} />
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </>
  );
}
