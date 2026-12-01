import { isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { socialRunRegistrations } from "@/db/schema";
import type { SocialRunInput } from "@/lib/social-run";

// Clave fija del advisory lock que serializa las altas de la Social Run (distinta de la de la carrera: no se bloquean entre sí).
const SOCIAL_RUN_LOCK_KEY = 7270424002;

// Plazas ocupadas = filas vivas (deleted_at IS NULL).
export async function countSocialRunRegistrations(): Promise<number> {
  const [row] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(socialRunRegistrations)
    .where(isNull(socialRunRegistrations.deletedAt));
  return row.n;
}

// Alta ATÓMICA con aforo y correo único. Misma técnica que register-db.ts: neon-http no tiene db.transaction, pero db.batch ejecuta
// las sentencias en UNA transacción HTTP: 1) un advisory lock de transacción serializa los envíos simultáneos; 2) el INSERT … SELECT … WHERE
// arranca después del lock y solo inserta si quedan plazas y el correo no está ya en una fila viva. Así la plaza 41 no entra ni con
// envíos a la vez. Devuelve true si insertó, false si no había plazas o el correo ya estaba (el llamador decide qué decir).
export async function insertSocialRunIfRoom(data: SocialRunInput, reference: string, capacity: number): Promise<boolean> {
  const db = getDb();
  const [, inserted] = await db.batch([
    db.execute(socialRunLockSql()),
    db.execute(socialRunInsertSql(data, reference, capacity)),
  ]);
  return inserted.rows.length === 1;
}

export function socialRunLockSql() {
  return sql`SELECT pg_advisory_xact_lock(${sql.raw(String(SOCIAL_RUN_LOCK_KEY))})`;
}

// Todos los valores van parametrizados y con cast explícito: en un INSERT … SELECT los parámetros sin tipo llegan como text.
export function socialRunInsertSql(data: SocialRunInput, reference: string, capacity: number) {
  return sql`
      INSERT INTO social_run_registrations (
        first_name, last_name, email, phone, emergency_phone, pace, reference, privacy_consent_at, risk_consent_at
      )
      SELECT
        ${data.firstName}::text, ${data.lastName}::text, ${data.email}::text, ${data.phone}::text,
        ${data.emergencyPhone}::text, ${data.pace}::text, ${reference}::text, now(), now()
      WHERE (SELECT count(*) FROM social_run_registrations WHERE deleted_at IS NULL) < ${capacity}::integer
        AND NOT EXISTS (
          SELECT 1 FROM social_run_registrations WHERE email = ${data.email}::text AND deleted_at IS NULL
        )
      RETURNING id
    `;
}
