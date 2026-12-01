-- Analítica propia de la web: tabla nueva. Se aplica a mano a la base real (Neon), igual que los cambios de 2026-10.
-- Idempotente: si se ejecuta otra vez no cambia nada. NO toca ninguna tabla existente (solo crea una nueva).
--
-- Qué guarda: una fila por visita (`pv`), clic (`click`), sección vista (`view`), paso del embudo (`funnel`) o dato de
-- participación (`eng`). ANÓNIMA: no hay IP ni agente de usuario completo; `visitor` es un código que cambia cada día
-- (HMAC con un secreto del servidor), así que no permite seguir a nadie de un día a otro. Las filas de más de 180 días se
-- borran solas (src/lib/analytics-queries.ts).

CREATE TABLE IF NOT EXISTS analytics_events (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at        timestamptz NOT NULL DEFAULT now(),
  visitor   text NOT NULL,
  pv        text NOT NULL,
  type      text NOT NULL,
  path      text NOT NULL,
  name      text,
  val       text,
  source    text,
  device    text,
  browser   text,
  os        text,
  country   text,
  dur       integer,
  scroll    integer
);

CREATE INDEX IF NOT EXISTS analytics_events_at_idx ON analytics_events (at);
CREATE INDEX IF NOT EXISTS analytics_events_type_at_idx ON analytics_events (type, at);
