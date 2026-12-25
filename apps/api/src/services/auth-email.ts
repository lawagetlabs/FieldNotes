import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env";

type EmailTemplate = { subject: string; text: string; html: string };

let transporter: Transporter | undefined;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  })[character]!);
}

function actionUrl(path: string, token: string): string {
  const url = new URL(path, env.WEB_ORIGIN);
  url.searchParams.set("token", token);
  return url.toString();
}

function createTransport(): Transporter {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD || !env.SMTP_FROM) {
    throw new Error("SMTP_HOST, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM must be configured");
  }
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    tls: { minVersion: "TLSv1.2" }
  });
}

function getTransport(): Transporter {
  transporter ??= createTransport();
  return transporter;
}

export function verificationEmailTemplate(name: string, url: string): EmailTemplate {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(url);
  return {
    subject: "Verify your FIELDNOTES email",
    text: `Hello ${name},\n\nVerify your email address to finish creating your FIELDNOTES account:\n${url}\n\nThis link expires in 30 minutes and can only be used once. If you did not create this account, you can ignore this email.`,
    html: `<p>Hello ${safeName},</p><p>Verify your email address to finish creating your FIELDNOTES account.</p><p><a href="${safeUrl}">Verify email address</a></p><p>This link expires in 30 minutes and can only be used once. If you did not create this account, you can ignore this email.</p>`
  };
}

export function passwordResetEmailTemplate(name: string, url: string): EmailTemplate {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(url);
  return {
    subject: "Reset your FIELDNOTES password",
    text: `Hello ${name},\n\nUse this link to reset your FIELDNOTES password:\n${url}\n\nThis link expires in 30 minutes and can only be used once. If you did not request a reset, you can ignore this email.`,
    html: `<p>Hello ${safeName},</p><p>Use the link below to reset your FIELDNOTES password.</p><p><a href="${safeUrl}">Reset password</a></p><p>This link expires in 30 minutes and can only be used once. If you did not request a reset, you can ignore this email.</p>`
  };
}

async function send(to: string, template: EmailTemplate): Promise<void> {
  await getTransport().sendMail({
    from: env.SMTP_FROM,
    to,
    subject: template.subject,
    text: template.text,
    html: template.html
  });
}

export async function sendSmtpSmokeEmail(): Promise<void> {
  await send(env.SMTP_FROM, {
    subject: "FIELDNOTES SMTP delivery test",
    text: "This is a delivery test for the FIELDNOTES transactional email configuration.",
    html: "<p>This is a delivery test for the FIELDNOTES transactional email configuration.</p>"
  });
}

export async function sendVerificationEmail(email: string, name: string, token: string): Promise<void> {
  await send(email, verificationEmailTemplate(name, actionUrl("/verify-email", token)));
}

export async function sendPasswordResetEmail(email: string, name: string, token: string): Promise<void> {
  await send(email, passwordResetEmailTemplate(name, actionUrl("/reset-password", token)));
}
