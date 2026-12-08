import { CONTACT_EMAIL } from "@/lib/registration";
import { escapeHtml } from "@/lib/escape-html";
import { COLOR, getResend, row } from "@/lib/email";
import { SOCIAL_RUN } from "@/lib/social-run";

type Params = { to: string; firstName: string; lastName: string; phone: string; reference: string };

// Mismas filas en el HTML y en el texto plano.
function detailRows(p: Params): [string, string][] {
  return [
    ["Localizador", p.reference],
    ["Nombre", `${p.firstName} ${p.lastName}`],
    ["Cuándo", SOCIAL_RUN.when],
    ["Dónde", SOCIAL_RUN.where],
    ["Teléfono", p.phone],
  ];
}

function html(p: Params) {
  return `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:32px 16px;background:${COLOR.paper};font-family:-apple-system,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:${COLOR.paperRaised};border:1px solid ${COLOR.border};border-radius:4px;">
            <tr>
              <td style="padding:32px 32px 8px 32px;">
                <p style="margin:0 0 4px 0;font:800 13px/1 -apple-system,Helvetica,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:${COLOR.pine};">
                  Desafío Picota · Social Run nocturna
                </p>
                <p style="margin:0 0 24px 0;font:600 10px/1 -apple-system,Helvetica,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:${COLOR.textFaint};">
                  Correr juntos · Liencres, Cantabria
                </p>
                <h1 style="margin:0 0 24px 0;font:700 22px/1.25 -apple-system,Helvetica,Arial,sans-serif;color:${COLOR.ink};">
                  ¡Ya tienes tu plaza en la Social Run nocturna, ${escapeHtml(p.firstName)}!
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  ${detailRows(p)
                    .map(([label, value], i) => row(label, value, { strong: i === 0 }))
                    .join("")}
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 32px 32px;">
                <p style="margin:0 0 12px 0;font:400 14px/1.6 -apple-system,Helvetica,Arial,sans-serif;color:${COLOR.ink};">
                  ${escapeHtml(SOCIAL_RUN.whereNote)} Si no puedes venir, avísanos para liberar tu plaza.
                </p>
                <p style="margin:0;font:400 14px/1.6 -apple-system,Helvetica,Arial,sans-serif;color:${COLOR.ink};">
                  Guarda este correo: tu localizador es <strong>${escapeHtml(p.reference)}</strong>.
                </p>
              </td>
            </tr>
          </table>
          <p style="margin:20px 0 0 0;font:400 12px/1.5 -apple-system,Helvetica,Arial,sans-serif;color:${COLOR.textFaint};">
            Referencia ${escapeHtml(p.reference)} · Desafío Picota, Liencres
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

// El correo completo (asunto, HTML y texto plano). Separado del envío para poder verlo sin mandar nada.
export function renderSocialRunEmail(p: Params) {
  return {
    subject: `Social Run nocturna: plaza confirmada — ${p.reference}`,
    html: html(p),
    text: [
      `Hola ${p.firstName},`,
      "",
      "¡Ya tienes tu plaza en la Social Run nocturna del Desafío Picota!",
      "",
      ...detailRows(p).map(([label, value]) => `  ${label}: ${value}`),
      "",
      SOCIAL_RUN.whereNote,
      "Si no puedes venir, avísanos para liberar tu plaza.",
      "",
      `Guarda este correo: tu localizador es ${p.reference}.`,
      "",
      "— Desafío Picota",
    ].join("\n"),
  };
}

// Devuelve true si el correo salió. Si falla, la inscripción ya está guardada: no se pierde nada.
export async function sendSocialRunConfirmationEmail(p: Params): Promise<boolean> {
  try {
    await getResend().emails.send({
      from: process.env.EMAIL_FROM || "Desafío Picota <onboarding@resend.dev>",
      to: p.to,
      replyTo: CONTACT_EMAIL,
      ...renderSocialRunEmail(p),
    });
    return true;
  } catch (err) {
    console.error("No se pudo enviar el email de la Social Run", err);
    return false;
  }
}

// ---- Aviso a la organización: «alguien se ha apuntado». Va a CONTACT_EMAIL; lo manda el formulario tras guardar la inscripción. ----
type OrganizerParams = Params & { sexLabel: string; taken: number };

function organizerRows(p: OrganizerParams): [string, string][] {
  const left = Math.max(0, SOCIAL_RUN.capacity - p.taken);
  return [
    ["Localizador", p.reference],
    ["Nombre", `${p.firstName} ${p.lastName}`],
    ["Email", p.to],
    ["Teléfono", p.phone],
    ["Sexo", p.sexLabel],
    ["Plazas", `${p.taken} de ${SOCIAL_RUN.capacity} (${left === 0 ? "completo" : `${left} libres`})`],
  ];
}

function organizerHtml(p: OrganizerParams) {
  return `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:32px 16px;background:${COLOR.paper};font-family:-apple-system,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:${COLOR.paperRaised};border:1px solid ${COLOR.border};border-radius:4px;">
            <tr>
              <td style="padding:32px 32px 8px 32px;">
                <p style="margin:0 0 4px 0;font:800 13px/1 -apple-system,Helvetica,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:${COLOR.pine};">
                  Desafío Picota · Social Run nocturna
                </p>
                <p style="margin:0 0 24px 0;font:600 10px/1 -apple-system,Helvetica,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:${COLOR.textFaint};">
                  Aviso para la organización
                </p>
                <h1 style="margin:0 0 24px 0;font:700 22px/1.25 -apple-system,Helvetica,Arial,sans-serif;color:${COLOR.ink};">
                  Nueva inscripción: ${escapeHtml(p.firstName)} ${escapeHtml(p.lastName)}
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 32px 32px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  ${organizerRows(p)
                    .map(([label, value], i) => row(label, value, { strong: i === 0 }))
                    .join("")}
                </table>
              </td>
            </tr>
          </table>
          <p style="margin:20px 0 0 0;font:400 12px/1.5 -apple-system,Helvetica,Arial,sans-serif;color:${COLOR.textFaint};">
            ${escapeHtml(SOCIAL_RUN.when)} · ${escapeHtml(SOCIAL_RUN.place.name)}
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function renderSocialRunOrganizerEmail(p: OrganizerParams) {
  return {
    subject: `Nueva inscripción Social Run nocturna: ${p.firstName} ${p.lastName} (${p.taken}/${SOCIAL_RUN.capacity})`,
    html: organizerHtml(p),
    text: [
      `Nueva inscripción en la Social Run nocturna (${SOCIAL_RUN.when}, ${SOCIAL_RUN.place.name}):`,
      "",
      ...organizerRows(p).map(([label, value]) => `  ${label}: ${value}`),
    ].join("\n"),
  };
}

// Mejor esfuerzo: si falla, la inscripción ya está guardada y a la persona apuntada no le afecta (solo se anota en el registro del servidor).
export async function sendSocialRunOrganizerEmail(p: OrganizerParams): Promise<boolean> {
  try {
    await getResend().emails.send({
      from: process.env.EMAIL_FROM || "Desafío Picota <onboarding@resend.dev>",
      to: CONTACT_EMAIL,
      // Responder al aviso escribe a la persona apuntada.
      replyTo: p.to,
      ...renderSocialRunOrganizerEmail(p),
    });
    return true;
  } catch (err) {
    console.error("No se pudo enviar el aviso de la Social Run a la organización", err);
    return false;
  }
}
