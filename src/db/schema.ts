import { sql } from "drizzle-orm";
import { pgTable, text, integer, bigint, timestamp, uuid, date, pgEnum, boolean, uniqueIndex, index } from "drizzle-orm/pg-core";

export const modalityEnum = pgEnum("modality", ["trekking", "andarines"]);
export const paymentStatusEnum = pgEnum("payment_status", ["pending", "confirmed", "cancelled"]);

export const registrations = pgTable("registrations", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),

  modality: modalityEnum("modality").notNull(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  dni: text("dni").notNull(),
  birthDate: date("birth_date").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  // Añadidas después de las primeras filas: esas filas tienen '' (por eso son
  // NOT NULL DEFAULT '' y no un NOT NULL a secas, que habría roto el ALTER).
  address: text("address").notNull().default(""),
  emergencyPhone: text("emergency_phone").notNull().default(""),
  // Talla de camiseta. Nullable: las filas anteriores a este campo no la tienen;
  // el formulario la exige para las nuevas.
  shirtSize: text("shirt_size"),
  club: text("club"),

  // Licencia federativa: el precio depende de ello. licenseVerified arranca
  // en false y lo pone a true quien revise la licencia (de momento a mano).
  federated: boolean("federated").notNull().default(false),
  licenseNumber: text("license_number"),
  licenseVerified: boolean("license_verified").notNull().default(false),

  priceCents: integer("price_cents").notNull(),
  paymentReference: text("payment_reference").notNull().unique(),
  paymentStatus: paymentStatusEnum("payment_status").notNull().default("pending"),
  paymentUpdatedBy: text("payment_updated_by"),
  paymentUpdatedAt: timestamp("payment_updated_at", { withTimezone: true }),

  privacyConsentAt: timestamp("privacy_consent_at", { withTimezone: true }).notNull(),
  // Consentimiento al tratamiento de datos por el grupo deportivo organizador.
  // Nullable: las filas anteriores a esta casilla no lo tienen.
  clubConsentAt: timestamp("club_consent_at", { withTimezone: true }),

  // Borrado lógico: una fila con deleted_at no cuenta para plazas, DNI ni
  // confirmación, y no sale en el panel. Toda lectura de negocio filtra IS NULL.
  deletedAt: timestamp("deleted_at", { withTimezone: true }),

  // Estado del correo de confirmación según Resend (webhook): delivered, bounced,
  // delayed, complained o failed. Nulo = sin dato todavía. Lo usa el panel para avisar.
  emailStatus: text("email_status"),
  emailStatusAt: timestamp("email_status_at", { withTimezone: true }),
}, (t) => [
  // Creado a mano en la Neon real; se declara aquí para que drizzle-kit no lo
  // borre ni lo recree distinto.
  uniqueIndex("registrations_dni_active_uniq")
    .on(t.dni)
    .where(sql`${t.deletedAt} IS NULL AND ${t.paymentStatus} <> 'cancelled'`),
]);

export type Registration = typeof registrations.$inferSelect;
export type NewRegistration = typeof registrations.$inferInsert;

// Intentos de login en /admin, para limitar por IP y frenar fuerza bruta —
// no hace falta borrar filas antiguas: el volumen de un panel de dos
// personas es insignificante y las consultas siempre acotan por fecha.
export const adminLoginAttempts = pgTable("admin_login_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  ip: text("ip").notNull(),
  attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
});

// Fila única (id fijo "singleton"): el patrón de puntos 3x3, primera puerta
// de /admin. Solo se guarda hash+sal, nunca el patrón en claro — se
// configura dibujándolo dentro del panel ya autenticado por contraseña, así
// que nadie puede fijarlo antes que Javier/Carlos.
export const adminPatternConfig = pgTable("admin_pattern_config", {
  id: text("id").primaryKey().default("singleton"),
  patternHash: text("pattern_hash"),
  patternSalt: text("pattern_salt"),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
});

// Analítica propia de la web (ver src/lib/analytics.ts): una fila por visita, clic, sección vista o paso del embudo. ANÓNIMA: no hay
// IP ni nada personal; `visitor` es un código que cambia cada día. Las filas de más de RETENTION_DAYS se borran solas. Creada a mano en la
// Neon real (docs/db/2026-12-analitica.sql); se declara aquí para que drizzle-kit no la borre.
export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    visitor: text("visitor").notNull(),
    pv: text("pv").notNull(), // identificador de la carga de página (aleatorio)
    type: text("type").notNull(), // pv | eng | click | view | funnel
    path: text("path").notNull(),
    name: text("name"),
    val: text("val"),
    // Solo en las filas "pv": de dónde llega, con qué dispositivo y desde qué país.
    source: text("source"),
    device: text("device"),
    browser: text("browser"),
    os: text("os"),
    country: text("country"),
    // Solo en las filas "eng": segundos con la página visible y % máximo de scroll.
    dur: integer("dur"),
    scroll: integer("scroll"),
  },
  (t) => [index("analytics_events_at_idx").on(t.at), index("analytics_events_type_at_idx").on(t.type, t.at)]
);
