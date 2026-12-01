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
  spotsLeft,
} from "./social-run.ts";

const valido = {
  firstName: " Ana ",
  lastName: "Pérez Ruiz",
  email: "  ANA@Example.COM ",
  phone: "600123456",
  emergencyPhone: "699888777",
  pace: "medio",
  adult: true,
  riskConsent: true,
  privacyConsent: true,
};

test("el aforo es de 40 personas", () => {
  assert.equal(SOCIAL_RUN.capacity, 40);
  assert.equal(spotsLeft(0), 40);
  assert.equal(spotsLeft(39), 1);
  assert.equal(spotsLeft(40), 0);
  assert.equal(spotsLeft(55), 0); // nunca negativo
});

test("por defecto la página está oculta", () => {
  assert.equal(SOCIAL_RUN_VISIBLE, false);
});

test("socialRunVisible: oculta salvo vista previa en local", () => {
  const antes = { ...process.env };
  try {
    delete process.env.SOCIAL_RUN_PREVIEW;
    assert.equal(socialRunVisible(), false);
    (process.env as Record<string, string>).NODE_ENV = "development";
    process.env.SOCIAL_RUN_PREVIEW = "1";
    assert.equal(socialRunVisible(), true);
    // en producción la variable no sirve de nada
    (process.env as Record<string, string>).NODE_ENV = "production";
    assert.equal(socialRunVisible(), false);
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
    [{ emergencyPhone: "" }, "emergencyPhone"],
    [{ pace: "rapidisimo" }, "pace"],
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
