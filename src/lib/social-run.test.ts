// Pruebas de la lógica pura de la Social Run. Uso: node --experimental-strip-types --test src/lib/social-run.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  SOCIAL_RUN,
  SOCIAL_RUN_VISIBLE,
  SOCIAL_RUN_REFERENCE_PATTERN,
  generateSocialRunReference,
  socialRunSchema,
  socialRunVisible,
  socialRunOpen,
  SOCIAL_RUN_OPENS_AT,
  spotsLeft,
} from "./social-run.ts";

const valido = {
  firstName: " Ana ",
  lastName: "Pérez Ruiz",
  email: "  ANA@Example.COM ",
  phone: "600123456",
  adult: true,
  sex: "mujer",
  riskConsent: true,
  privacyConsent: true,
};

test("el aforo es de 25 personas", () => {
  assert.equal(SOCIAL_RUN.capacity, 25);
  assert.equal(spotsLeft(0), 25);
  assert.equal(spotsLeft(24), 1);
  assert.equal(spotsLeft(25), 0);
  assert.equal(spotsLeft(55), 0); // nunca negativo
});

test("la Social Run es pública (interruptor activado en la v0.18.0)", () => {
  assert.equal(SOCIAL_RUN_VISIBLE, true);
});

test("socialRunVisible: con el interruptor activado es visible siempre, con o sin vista previa", () => {
  const antes = { ...process.env };
  try {
    delete process.env.SOCIAL_RUN_PREVIEW;
    assert.equal(socialRunVisible(), true);
    (process.env as Record<string, string>).NODE_ENV = "production";
    assert.equal(socialRunVisible(), true);
  } finally {
    for (const k of ["NODE_ENV", "SOCIAL_RUN_PREVIEW"]) {
      if (antes[k] === undefined) delete process.env[k];
      else process.env[k] = antes[k];
    }
  }
});

test("validación: acepta un envío correcto y normaliza", () => {
  const r = socialRunSchema.safeParse(valido);
  assert.ok(r.success);
  assert.equal(r.data.firstName, "Ana");
  assert.equal(r.data.email, "ana@example.com");
});

test("validación: cada campo obligatorio falla con su mensaje", () => {
  const casos: [Partial<Record<string, unknown>>, string][] = [
    [{ firstName: "  " }, "firstName"],
    [{ lastName: "" }, "lastName"],
    [{ email: "no-es-un-correo" }, "email"],
    [{ phone: "12345" }, "phone"],
    [{ phone: "512345678" }, "phone"], // tiene que empezar por 6, 7 o 9
    [{ sex: "otro" }, "sex"],
    [{ adult: false }, "adult"],
    [{ riskConsent: false }, "riskConsent"],
    [{ privacyConsent: false }, "privacyConsent"],
  ];
  for (const [cambio, campo] of casos) {
    const r = socialRunSchema.safeParse({ ...valido, ...cambio });
    assert.equal(r.success, false, campo);
    if (!r.success) assert.ok(r.error.issues.some((i) => i.path[0] === campo), `debería fallar ${campo}`);
  }
});

test("localizador: formato SR- + 6 caracteres sin ambiguos y todos distintos", () => {
  const vistos = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const ref = generateSocialRunReference();
    assert.match(ref, SOCIAL_RUN_REFERENCE_PATTERN);
    assert.ok(!/[01OI]/.test(ref.slice(3)));
    vistos.add(ref);
  }
  assert.ok(vistos.size > 495);
});

test("las inscripciones abren el 10 de diciembre de 2026 a las 10:00 (hora de Madrid)", () => {
  assert.equal(SOCIAL_RUN_OPENS_AT.toISOString(), "2026-12-10T09:00:00.000Z");
  assert.equal(socialRunOpen(new Date("2026-12-08T18:00:00Z")), false); // hoy: cerradas
  assert.equal(socialRunOpen(new Date("2026-12-10T08:59:59Z")), false); // un segundo antes
  assert.equal(socialRunOpen(new Date("2026-12-10T09:00:00Z")), true); // en punto
  assert.equal(socialRunOpen(new Date("2026-12-20T16:00:00Z")), true); // el día de la carrera
});
