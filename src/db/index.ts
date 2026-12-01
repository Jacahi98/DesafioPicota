import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

function createDb() {
  const sql = neon(process.env.DATABASE_URL!);
  return drizzle(sql, { schema });
}

let _db: ReturnType<typeof createDb> | null = null;

export function getDb() {
  if (!_db) _db = createDb();
  return _db;
}

// Base de datos de la analítica de visitas. Por defecto es la misma que la de las inscripciones; si algún día el tráfico se acerca a los
// límites gratuitos de Neon, basta con crear otro proyecto de Neon y poner su cadena en ANALYTICS_DATABASE_URL (y crear allí la tabla de
// docs/db/2026-12-analitica.sql): las inscripciones quedan a salvo y no hay que tocar código.
let _analyticsDb: ReturnType<typeof createDb> | null = null;

export function getAnalyticsDb() {
  const url = process.env.ANALYTICS_DATABASE_URL;
  if (!url) return getDb();
  if (!_analyticsDb) _analyticsDb = drizzle(neon(url), { schema });
  return _analyticsDb;
}
