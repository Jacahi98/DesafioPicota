-- Social Run (domingo 20 de diciembre de 2026): tabla de inscripciones.
-- ESTADO: APLICADO a la Neon real el 2026-12-01 (a mano, como el resto; este proyecto no usa migraciones de drizzle).
-- Es idempotente: ejecutarlo dos veces no cambia nada. Solo AÑADE una tabla; no toca `registrations`.

CREATE TABLE IF NOT EXISTS social_run_registrations (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at         timestamptz NOT NULL DEFAULT now(),
  first_name         text NOT NULL,
  last_name          text NOT NULL,
  email              text NOT NULL,
  phone              text NOT NULL,
  sex                text,
  reference          text NOT NULL UNIQUE,
  privacy_consent_at timestamptz NOT NULL,
  risk_consent_at    timestamptz NOT NULL,
  deleted_at         timestamptz
);

-- APLICADO EN LA NEON REAL (2026-12-08, v0.18.0; la tabla estaba vacía): ya no se preguntan el ritmo ni el teléfono de emergencia. La tabla real tiene `pace` y `emergency_phone` NOT NULL y el INSERT de la
-- aplicación ya no la rellena, así que había que ejecutar esto en la Neon real ANTES de desplegar. Es idempotente, pero BORRA
-- esos dos datos de las inscripciones que hubiera guardadas.
ALTER TABLE social_run_registrations DROP COLUMN IF EXISTS pace;
-- Y lo mismo con el teléfono de emergencia: ya no se pide (tampoco lo rellena el INSERT).
ALTER TABLE social_run_registrations DROP COLUMN IF EXISTS emergency_phone;

-- NUEVO CAMPO (2026-12-08): sexo ("mujer" | "hombre" | "no_indica"). Añadido a la Neon real (ya aplicado). Idempotente; no toca datos.
ALTER TABLE social_run_registrations ADD COLUMN IF NOT EXISTS sex text;

-- Un correo solo puede estar en UNA fila viva. Es la red de seguridad de la base de datos; el INSERT de la aplicación
-- (src/lib/social-run-db.ts) ya lo comprueba con el mismo predicado: si uno cambia, el otro también.
CREATE UNIQUE INDEX IF NOT EXISTS social_run_email_active_uniq
  ON social_run_registrations (email)
  WHERE deleted_at IS NULL;
