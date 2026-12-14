import "server-only";
import nodemailer from "nodemailer";

type EmailPayload = { from: string; to: string; subject: string; html: string; text?: string };
type DeliveryResult =
  | { sent: true }
  | { sent: false; reason: "EMAIL_NOT_CONFIGURED" | "SMTP_DELIVERY_FAILED" | "API_DELIVERY_FAILED" };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] ?? character);
}

function smtpConfiguration() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  if (!host || !user || !password) return null;

  const port = Number(process.env.SMTP_PORT ?? 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;

  return {
    host,
    port,
    secure: process.env.SMTP_SECURE?.trim().toLowerCase() === "true",
    auth: { user, pass: password },
  };
}

function applicationUrl() {
  const configured = process.env.APP_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  return vercelHost ? `https://${vercelHost}` : "http://localhost:3000";
}

function reportDeliveryError(provider: "smtp" | "resend", error: unknown) {
  const details = error && typeof error === "object" ? error as {
    code?: unknown;
    command?: unknown;
    responseCode?: unknown;
    message?: unknown;
  } : null;

  // No se registran destinatarios, contraseñas, tokens ni contenido del mensaje.
  console.error("[email] Error de entrega", {
    provider,
    code: typeof details?.code === "string" ? details.code : undefined,
    command: typeof details?.command === "string" ? details.command : undefined,
    responseCode: typeof details?.responseCode === "number" ? details.responseCode : undefined,
    message: typeof details?.message === "string" ? details.message : "Error desconocido",
  });
}

async function deliver(payload: EmailPayload): Promise<DeliveryResult> {
  const smtp = smtpConfiguration();
  if (smtp) {
    try {
      const transporter = nodemailer.createTransport({
        ...smtp,
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        socketTimeout: 25_000,
        tls: { servername: smtp.host, minVersion: "TLSv1.2" },
      });
      await transporter.sendMail(payload);
      return { sent: true };
    } catch (error) {
      reportDeliveryError("smtp", error);
      return { sent: false, reason: "SMTP_DELIVERY_FAILED" };
    }
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { sent: false, reason: "EMAIL_NOT_CONFIGURED" };

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: payload.from, to: [payload.to], subject: payload.subject, html: payload.html, text: payload.text }),
    });
    if (response.ok) return { sent: true };
    reportDeliveryError("resend", new Error(`HTTP ${response.status}`));
    return { sent: false, reason: "API_DELIVERY_FAILED" };
  } catch (error) {
    reportDeliveryError("resend", error);
    return { sent: false, reason: "API_DELIVERY_FAILED" };
  }
}

export async function sendAccountInvitation(input: { email: string; name: string; token: string; code: string }): Promise<DeliveryResult> {
  const from = process.env.EMAIL_FROM?.trim();
  if (!from) return { sent: false, reason: "EMAIL_NOT_CONFIGURED" };
  const baseUrl = applicationUrl();
  const activationUrl = `${baseUrl}/activar-cuenta?token=${encodeURIComponent(input.token)}`;
  const codeUrl = `${baseUrl}/activar-cuenta`;
  const siteName = new URL(baseUrl).hostname;
  const firstName = input.name.trim().split(/\s+/)[0] || "socio";
  const safeName = escapeHtml(firstName);
  const safeUrl = escapeHtml(activationUrl);
  const safeCodeUrl = escapeHtml(codeUrl);
  const safeCode = escapeHtml(input.code);
  const safeSiteName = escapeHtml(siteName);
  const safeBaseUrl = escapeHtml(baseUrl);
  const logoUrl = escapeHtml(`${baseUrl}/branding/malabrigo-club-resort.png`);
  const subject = "Activa tu cuenta de Malabrigo Club Resort";
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#121722;font-family:Arial,Helvetica,sans-serif;color:#102033;">
  <div style="display:none;font-size:1px;line-height:1px;color:#121722;max-height:0;max-width:0;opacity:0;overflow:hidden;">Tu acceso a Malabrigo Club Resort está listo. Crea tu contraseña con el enlace seguro.</div>
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="width:100%;table-layout:fixed;border-collapse:collapse;background:#121722;"><tr><td align="center" style="padding:12px 12px;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="width:100%;max-width:600px;table-layout:fixed;border-collapse:collapse;border:1px solid #354154;border-radius:18px;overflow:hidden;background:#ffffff;">
      <tr><td align="center" style="background:#071b2b;padding:16px 20px 14px;border-bottom:3px solid #cda64f;">
        <img src="${logoUrl}" width="76" alt="Malabrigo Club Resort" style="display:block;width:76px;max-width:100%;height:auto;border:0;border-radius:10px;background:#ffffff;">
        <p style="margin:8px 0 0;color:#e9c777;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">Malabrigo Club Resort</p>
      </td></tr>
      <tr><td align="center" style="padding:22px 26px 20px;">
        <h1 style="margin:0 0 12px;color:#071b2b;font-family:Georgia,'Times New Roman',serif;font-size:32px;font-weight:400;line-height:1.2;">Hola, ${safeName}</h1>
        <p style="margin:0;color:#253448;font-size:15px;line-height:1.45;">Tu acceso seguro a <strong style="color:#8c661d;">${safeSiteName}</strong> está listo. Puedes activar tu cuenta con este código o con el botón:</p>
        <div style="margin:14px auto 6px;padding:12px;max-width:320px;border-radius:12px;background:#e9eff6;color:#071b2b;font-family:Arial,Helvetica,sans-serif;font-size:32px;font-weight:700;letter-spacing:8px;line-height:1.2;">${safeCode}</div>
        <p style="margin:0;color:#506175;font-size:12px;line-height:1.4;">El código vence en 30 minutos. <a href="${safeCodeUrl}" style="color:#7a591c;text-decoration:underline;">Ingresar código</a></p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:16px auto 14px;"><tr><td align="center" bgcolor="#d9ad50" style="border-radius:10px;background:#d9ad50;"><a href="${safeUrl}" style="display:inline-block;padding:13px 26px;color:#071b2b;font-size:15px;font-weight:700;text-decoration:none;">Crear mi contraseña</a></td></tr></table>
        <p style="margin:0 0 10px;color:#506175;font-size:12px;line-height:1.4;">El enlace vence en 24 horas. El código y el enlace solo pueden utilizarse una vez.</p>
        <p style="margin:0;color:#506175;font-size:14px;line-height:1.6;">Si el botón no funciona, copia y pega este enlace en tu navegador:<br><a href="${safeUrl}" style="color:#7a591c;text-decoration:underline;overflow-wrap:anywhere;word-break:break-all;">${safeUrl}</a></p>
      </td></tr>
      <tr><td style="padding:12px 26px;background:#f2f5f8;border-top:1px solid #dce3eb;">
        <p style="margin:0;color:#506175;font-size:13px;line-height:1.6;">Si no esperabas esta invitación, puedes ignorar este correo. Nadie podrá activar tu cuenta sin acceder a este enlace.</p>
      </td></tr>
      <tr><td align="center" style="padding:12px 20px;background:#071b2b;"><p style="margin:0;color:#d2dbe4;font-size:12px;line-height:1.4;">© ${new Date().getFullYear()} Malabrigo Club Resort<br><a href="${safeBaseUrl}" style="color:#e9c777!important;text-decoration:underline;">${safeSiteName}</a></p></td></tr>
    </table>
  </td></tr></table>
</body></html>`;
  const text = `Hola, ${firstName}\n\nTu acceso seguro a ${siteName} está listo. Ingresa este código para activar tu cuenta: ${input.code}\n${codeUrl}\n\nEl código vence en 30 minutos. También puedes crear tu contraseña con este enlace:\n${activationUrl}\n\nEl enlace vence en 24 horas. El código y el enlace solo pueden utilizarse una vez.\n\nSi no esperabas esta invitación, puedes ignorar este correo.\n\nMalabrigo Club Resort`;
  return deliver({ from, to: input.email, subject, html, text });
}

export async function sendPasswordReset(input: { email: string; name: string; token: string }): Promise<DeliveryResult> {
  const from = process.env.EMAIL_FROM?.trim();
  if (!from) return { sent: false, reason: "EMAIL_NOT_CONFIGURED" };
  const url = `${applicationUrl()}/restablecer-contrasena?token=${encodeURIComponent(input.token)}`;
  return deliver({ from, to: input.email, subject: "Restablece tu contraseña de Malabrigo Club Resort", html: `<p>Hola ${escapeHtml(input.name)},</p><p>Solicitaste restablecer tu contraseña.</p><p><a href="${url}">Crear nueva contraseña</a></p><p>Este enlace vence en una hora. Si no hiciste esta solicitud, ignora este mensaje.</p>` });
}
