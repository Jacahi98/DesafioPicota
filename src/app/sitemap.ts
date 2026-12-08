import type { MetadataRoute } from "next";
import { socialRunVisible } from "@/lib/social-run";

// Una sola página (todo el contenido vive en / con anclas), así que el
// sitemap tiene una única entrada. Si algún día hay rutas reales, se añaden
// aquí.
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: MetadataRoute.Sitemap = [
    {
      url: "https://desafiopicota.com",
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
  ];
  pages.push({ url: "https://desafiopicota.com/inscripcion", lastModified: new Date(), changeFrequency: "monthly", priority: 0.8 });
  // La Social Run solo sale en el mapa del sitio cuando es pública (oculta = no existe).
  if (socialRunVisible()) {
    pages.push({ url: "https://desafiopicota.com/social-runs", lastModified: new Date(), changeFrequency: "weekly", priority: 0.7 });
    pages.push({ url: "https://desafiopicota.com/social-run", lastModified: new Date(), changeFrequency: "weekly", priority: 0.6 });
  }
  return pages;
}
