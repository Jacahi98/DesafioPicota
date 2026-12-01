import { sql } from "drizzle-orm";
import { pgTable, text, integer, timestamp, uuid, date, pgEnum, boolean, uniqueIndex } from "drizzle-orm/pg-core";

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

// Social Run (fin de semana del 15 de enero de 2027): inscripciones aparte de las de la carrera, con su propio aforo (40).
// Creada a mano (ver docs/db/2026-12-social-run.sql). Una fila con deleted_at no cuenta para plazas ni para el correo repetido.
export const socialRunRegistrations = pgTable("social_run_registrations", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),

  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  emergencyPhone: text("emergency_phone").notNull(),
  // "tranquilo" | "medio" | "alegre": para formar los grupos.
  pace: text("pace").notNull(),

  reference: text("reference").notNull().unique(),
  privacyConsentAt: timestamp("privacy_consent_at", { withTimezone: true }).notNull(),
  // Participación voluntaria, bajo la propia responsabilidad y apto para correr.
  riskConsentAt: timestamp("risk_consent_at", { withTimezone: true }).notNull(),

  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("social_run_email_active_uniq").on(t.email).where(sql`${t.deletedAt} IS NULL`),
]);

export type SocialRunRegistration = typeof socialRunRegistrations.$inferSelect;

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
