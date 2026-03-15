// ------------------------------------------------------------------
// config/email.js — Nodemailer transport
// Production: configure SMTP_HOST/PORT/USER/PASS in .env
// Development: logs the email to console when SMTP is not configured
//              (Ethereal test account or just stdout)
// ------------------------------------------------------------------
import nodemailer from "nodemailer";
import env from "./env.js";
import logger from "./logger.js";

function createTransport() {
  if (env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT || 587,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER
        ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
        : undefined,
    });
  }

  // No SMTP configured — use a no-op transport that logs to stdout.
  // This lets the app run in dev without an email server while making
  // it obvious that emails are not being sent for real.
  logger.warn("SMTP not configured — emails will be logged to console only");
  return {
    sendMail: async (opts) => {
      logger.info({ to: opts.to, subject: opts.subject, text: opts.text }, "[DEV EMAIL]");
      return { messageId: "dev-" + Date.now() };
    },
  };
}

const transport = createTransport();

/**
 * Send an email. Throws on delivery failure (caller decides whether to surface it).
 */
export async function sendEmail({ to, subject, html, text }) {
  await transport.sendMail({
    from: env.EMAIL_FROM,
    to,
    subject,
    html,
    text,
  });
}

/** Verification email with a signed link */
export function verificationEmail(name, token) {
  const url = `${env.APP_URL}/verify-email?token=${token}`;
  return {
    subject: "Verify your TaskFlow email address",
    text: `Hi ${name},\n\nClick the link below to verify your email address. The link expires in 24 hours.\n\n${url}\n\nIf you did not create a TaskFlow account, you can safely ignore this email.`,
    html: `<p>Hi ${name},</p>
<p>Click the button below to verify your email address. The link expires in <strong>24 hours</strong>.</p>
<p><a href="${url}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:6px;font-weight:500">Verify email</a></p>
<p>Or paste this link into your browser:<br><a href="${url}">${url}</a></p>
<p style="color:#6b7280;font-size:13px">If you did not create a TaskFlow account, you can safely ignore this email.</p>`,
  };
}

/** Password reset email with a signed link */
export function passwordResetEmail(name, token) {
  const url = `${env.APP_URL}/reset-password?token=${token}`;
  return {
    subject: "Reset your TaskFlow password",
    text: `Hi ${name},\n\nClick the link below to reset your password. The link expires in 1 hour.\n\n${url}\n\nIf you did not request a password reset, you can safely ignore this email.`,
    html: `<p>Hi ${name},</p>
<p>Click the button below to reset your password. The link expires in <strong>1 hour</strong>.</p>
<p><a href="${url}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:6px;font-weight:500">Reset password</a></p>
<p>Or paste this link into your browser:<br><a href="${url}">${url}</a></p>
<p style="color:#6b7280;font-size:13px">If you did not request this reset, you can safely ignore this email. Your password will not change.</p>`,
  };
}
