import nodemailer from "nodemailer";

function smtpTransport() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.EMAIL_FROM ?? process.env.SMTP_FROM;
  if (!host) {
    throw new Error("SMTP_HOST must be configured to send verification email.");
  }
  if (!from) throw new Error("EMAIL_FROM must be configured to send verification email.");
  if (Boolean(user) !== Boolean(pass)) throw new Error("SMTP_USER and SMTP_PASS must both be set, or both be empty for an unauthenticated SMTP server.");
  const port = Number(process.env.SMTP_PORT ?? 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("SMTP_PORT must be a valid port number.");
  return {
    transport: nodemailer.createTransport({ host, port, secure: process.env.SMTP_SECURE === "true" || port === 465, ...(user && pass ? { auth: { user, pass } } : {}) }),
    from,
  };
}

/** সাধারণ ইমেইল (notification worker ব্যবহার করে)। SMTP কনফিগার না থাকলে throw করে। */
export async function sendPlainEmail(input: { to: string; subject: string; text: string }) {
  const { transport, from } = smtpTransport();
  await transport.sendMail({ from, to: input.to, subject: input.subject, text: input.text, html: `<main style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#183330"><h2 style="color:#114f4d">${escapeHtml(input.subject)}</h2><p style="white-space:pre-line">${escapeHtml(input.text)}</p></main>` });
}

export async function sendPlatformVerificationEmail(input: { email: string; name: string; roleName: string; url: string }) {
  const { transport, from } = smtpTransport();
  await transport.sendMail({
    from,
    to: input.email,
    subject: "Verify your Basha Desk platform account",
    text: `Hello ${input.name},\n\nA Platform Super Admin created a Basha Desk account for you with the ${input.roleName} role. Verify your email and set a password using this link:\n${input.url}\n\nThis link expires in 72 hours.`,
    html: `<main style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#183330"><h1 style="color:#114f4d">Verify your Basha Desk account</h1><p>Hello ${escapeHtml(input.name)},</p><p>A Platform Super Admin created an account for you with the <strong>${escapeHtml(input.roleName)}</strong> role.</p><p><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#114f4d;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">Verify email and set password</a></p><p>This link expires in 72 hours. Your account stays inactive until you complete verification.</p></main>`,
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}
