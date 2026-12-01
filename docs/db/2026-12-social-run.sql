-- Social Run (fin de semana del 15 de enero de 2027): tabla de inscripciones.
-- ESTADO: APLICADO a la Neon real el 2026-12-01 (a mano, como el resto; este proyecto no usa migraciones de drizzle).
-- Es idempotente: ejecutarlo dos veces no cambia nada. Solo AÑADE una tabla; no toca `registrations`.

CREATE TABLE IF NOT EXISTS social_run_registrations (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at         timestamptz NOT NULL DEFAULT now(),
  first_name         text NOT NULL,
  last_name          text NOT NULL,
  email              text NOT NULL,
  phone              text NOT NULL,
  emergency_phone    text NOT NULL,
  pace               text NOT NULL,
  reference          text NOT NULL UNIQUE,
  privacy_consent_at timestamptz NOT NULL,
  risk_consent_at    timestamptz NOT NULL,
  deleted_at         timestamptz
);

-- Un correo solo puede estar en UNA fila viva. Es la red de seguridad de la base de datos; el INSERT de la aplicación
-- (src/lib/social-run-db.ts) ya lo comprueba con el mismo predicado: si uno cambia, el otro también.
CREATE UNIQUE INDEX IF NOT EXISTS social_run_email_active_uniq
  ON social_run_registrations (email)
  WHERE deleted_at IS NULL;
