import { sql } from "drizzle-orm";
import { getAnalyticsDb } from "@/db";
import { analyticsEvents } from "@/db/schema";
import { RETENTION_DAYS, madridDay, type EventRow } from "@/lib/analytics";
import type { DayDim, HourRow, VisitsData } from "@/lib/analytics-summary";

// Lectura y escritura de la analítica en la base de datos. La base entrega las visitas ya agrupadas por día (hora de Madrid) y
// dimensión; analytics-summary.ts las suma por periodo. Todo con el día de Madrid: un "día" empieza a medianoche de España.

const DAY = sql`to_char((at AT TIME ZONE 'Europe/Madrid')::date, 'YYYY-MM-DD')`;

type Row = { day: string; dim: string; key: string; n: number; visitors: number; dur: number; scroll: number };

export function emptyVisits(): VisitsData {
  return { generatedAt: new Date().toISOString(), today: madridDay(new Date()), days: [], hours: [], liveVisitors: 0, since: null };
}

export async function insertEvents(rows: EventRow[]): Promise<void> {
  if (rows.length === 0) return;
  await getAnalyticsDb().insert(analyticsEvents).values(rows);
}

// Borra lo que supera la retención. Se llama de vez en cuando desde la recogida; nunca rompe nada si falla.
export async function purgeOldEvents(): Promise<void> {
  await getAnalyticsDb().execute(sql`DELETE FROM analytics_events WHERE at < now() - make_interval(days => ${RETENTION_DAYS})`);
}

// Todo lo que enseña la pestaña "visitas". Si la tabla todavía no existe (o falla), devuelve vacío: el panel sigue funcionando.
export async function getVisitsData(): Promise<VisitsData> {
  const db = getAnalyticsDb();
  const desde = sql`at > now() - make_interval(days => ${RETENTION_DAYS})`;
  try {
    const [porDia, porHora, vivo, primero] = await Promise.all([
      db.execute(sql`
        WITH e AS (SELECT *, ${DAY} AS day FROM analytics_events WHERE ${desde})
        SELECT day, 'pv' AS dim, '' AS key, count(*)::int AS n, count(DISTINCT visitor)::int AS visitors, 0 AS dur, 0 AS scroll FROM e WHERE type = 'pv' GROUP BY day
        UNION ALL SELECT day, 'path', path, count(*)::int, count(DISTINCT visitor)::int, 0, 0 FROM e WHERE type = 'pv' GROUP BY day, path
        UNION ALL SELECT day, 'source', source, count(*)::int, count(DISTINCT visitor)::int, 0, 0 FROM e WHERE type = 'pv' AND source IS NOT NULL GROUP BY day, source
        UNION ALL SELECT day, 'device', coalesce(device, '?'), count(*)::int, count(DISTINCT visitor)::int, 0, 0 FROM e WHERE type = 'pv' GROUP BY day, device
        UNION ALL SELECT day, 'browser', coalesce(browser, '?'), count(*)::int, count(DISTINCT visitor)::int, 0, 0 FROM e WHERE type = 'pv' GROUP BY day, browser
        UNION ALL SELECT day, 'os', coalesce(os, '?'), count(*)::int, count(DISTINCT visitor)::int, 0, 0 FROM e WHERE type = 'pv' GROUP BY day, os
        UNION ALL SELECT day, 'country', coalesce(country, '?'), count(*)::int, count(DISTINCT visitor)::int, 0, 0 FROM e WHERE type = 'pv' GROUP BY day, country
        UNION ALL SELECT day, 'click', name, count(*)::int, count(DISTINCT visitor)::int, 0, 0 FROM e WHERE type = 'click' GROUP BY day, name
        UNION ALL SELECT day, 'view', name, count(*)::int, count(DISTINCT visitor)::int, 0, 0 FROM e WHERE type = 'view' GROUP BY day, name
        UNION ALL SELECT day, 'funnel', name, count(*)::int, count(DISTINCT visitor)::int, 0, 0 FROM e WHERE type = 'funnel' GROUP BY day, name
        UNION ALL SELECT day, 'eng', path, count(*)::int, count(DISTINCT visitor)::int, coalesce(sum(dur), 0)::int, coalesce(sum(scroll), 0)::int FROM e WHERE type = 'eng' AND dur > 0 GROUP BY day, path
      `),
      db.execute(sql`
        SELECT to_char(date_trunc('hour', at AT TIME ZONE 'Europe/Madrid'), 'YYYY-MM-DD"T"HH24:00') AS hour,
               count(*)::int AS pv, count(DISTINCT visitor)::int AS visitors
        FROM analytics_events WHERE type = 'pv' AND at > now() - interval '48 hours' GROUP BY 1 ORDER BY 1
      `),
      db.execute(sql`SELECT count(DISTINCT visitor)::int AS n FROM analytics_events WHERE at > now() - interval '5 minutes'`),
      db.execute(sql`SELECT to_char(min((at AT TIME ZONE 'Europe/Madrid')::date), 'YYYY-MM-DD') AS day FROM analytics_events`),
    ]);
    const days: DayDim[] = (porDia.rows as Row[]).map((r) => {
      const d: DayDim = { day: r.day, dim: r.dim as DayDim["dim"], key: r.key, n: Number(r.n), visitors: Number(r.visitors) };
      if (r.dim === "eng") { d.dur = Number(r.dur); d.scroll = Number(r.scroll); }
      return d;
    });
    return {
      generatedAt: new Date().toISOString(),
      today: madridDay(new Date()),
      days,
      hours: (porHora.rows as unknown as HourRow[]).map((h) => ({ hour: h.hour, pv: Number(h.pv), visitors: Number(h.visitors) })),
      liveVisitors: Number((vivo.rows[0] as { n: number } | undefined)?.n ?? 0),
      since: ((primero.rows[0] as { day: string | null } | undefined)?.day) ?? null,
    };
  } catch {
    return emptyVisits(); // la tabla no existe todavía o la base no respondió
  }
}
