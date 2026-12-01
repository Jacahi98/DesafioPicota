import { buildRows, parsePayload } from "@/lib/analytics";
import { insertEvents, purgeOldEvents } from "@/lib/analytics-queries";
import { clientIp } from "@/lib/client-ip";

// Recogida de la analítica propia (ver src/lib/analytics.ts). El navegador manda aquí, con sendBeacon, las visitas y los clics.
// Responde siempre 204 sin cuerpo y nunca rompe la página: si la base falla, simplemente no se mide esa visita.
//
// Solo mide en producción real (no en las vistas previas ni en local), para que las pruebas no ensucien los números.
export const dynamic = "force-dynamic";

const MAX_BYTES = 4_000;

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV !== "production" && process.env.ANALYTICS_FORCE !== "1") return new Response(null, { status: 204 });

  // Solo desde la propia web: una página de otro sitio no puede inflar las cifras con el navegador de la gente.
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? "";
  if (origin) {
    let originHost = "";
    try { originHost = new URL(origin).host; } catch { /* origen no válido */ }
    if (originHost !== host) return new Response(null, { status: 403 });
  }

  const text = await request.text();
  if (text.length > MAX_BYTES) return new Response(null, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const payload = parsePayload(body);
  if (!payload) return new Response(null, { status: 400 });

  const rows = buildRows(payload, {
    ua: request.headers.get("user-agent") ?? "",
    ip: clientIp(request.headers),
    country: request.headers.get("x-vercel-ip-country"),
    secret: process.env.ADMIN_SESSION_SECRET || "picota-analytics",
    now: new Date(),
    ownHost: host,
    adminPath: process.env.ADMIN_PATH_SECRET,
  });

  try {
    await insertEvents(rows);
    if (rows.length > 0 && Math.random() < 0.01) await purgeOldEvents();
  } catch {
    /* la tabla no existe todavía o la base no respondió: no se mide esta visita y ya */
  }
  return new Response(null, { status: 204 });
}
