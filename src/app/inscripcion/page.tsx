import type { Metadata } from "next";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { BackHome } from "@/components/back-home";
import { InscriptionTabs } from "@/components/inscription-tabs";
import { InscriptionFormat } from "@/components/inscription-format";

export const metadata: Metadata = {
  title: "Inscripción | Desafío Picota",
  description: "Cómo funcionarán las inscripciones del Desafío Picota: preinscritos el 13 de enero, abiertas a todos el 14 y cola de espera.",
  alternates: { canonical: "/inscripcion" },
};

export default function InscripcionPage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-14 sm:px-8 sm:py-20">
        <BackHome />
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">Inscripción</h1>
        <InscriptionTabs current="inscripcion" />

        <p className="mt-8 text-[15px] leading-relaxed text-[var(--text-dim)]">
          Desafío Picota se corre el 24 de abril de 2027 en Liencres, Cantabria. Las inscripciones abren el 14 de enero de
          2027 y las personas preinscritas podrán hacerlo un día antes, el 13 de enero.
        </p>

        <InscriptionFormat />
      </main>
      <Footer />
    </>
  );
}
