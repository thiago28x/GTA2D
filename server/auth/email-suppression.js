// Email unsubscribe + suppression helpers for marketing/retention mail.
//
// How the Dec 26 early-users broadcast (and every future marketing send) MUST
// call this — one recipient per send, so headers/footer are per-player:
//
//   import { sendMarketingEmail } from "./server/auth/email-suppression.js";
//   const result = await sendMarketingEmail(
//     { store, to: player.email, subject, text, html });
//   if (result.skipped) { /* suppressed: count it, never retry */ }
//
// sendMarketingEmail checks the suppression list first and skips suppressed
// addresses without touching SES. It adds RFC 8058 one-click headers
// (List-Unsubscribe + List-Unsubscribe-Post) and appends an unsubscribe
// footer link. Transactional mail (password reset, verification, receipts)
// must keep calling sendEmail from email-service.js directly — suppression
// never blocks transactional mail.
//
// Env:
//   EMAIL_UNSUBSCRIBE_SECRET  HMAC secret for unsubscribe tokens. Set this in
//                             prod .env (any long random string). If unset,
//                             the secret is derived from
//                             AWS_SES_SECRET_ACCESS_KEY with a fixed label, so
//                             links keep working; rotating the SES key then
//                             invalidates old unsubscribe links, which is why
//                             setting EMAIL_UNSUBSCRIBE_SECRET is preferred.
//   PUBLIC_BASE_URL           e.g. https://turbovice.online (default).
//   AWS_SES_SNS_TOPIC_ARN     when set, SES event webhooks from any other
//                             SNS topic are rejected.
import { createHmac, timingSafeEqual } from "node:crypto";
import { sendEmail } from "./email-service.js";
import { normalizeEmail } from "../db/email-suppressions-store.js";

export { normalizeEmail };

function unsubscribeSecret(env = process.env) {
  if (env.EMAIL_UNSUBSCRIBE_SECRET) return env.EMAIL_UNSUBSCRIBE_SECRET;
  if (env.AWS_SES_SECRET_ACCESS_KEY) {
    // Fallback derivation (documented above): stable while the SES key lives.
    return createHmac("sha256", env.AWS_SES_SECRET_ACCESS_KEY)
      .update("turbovice-email-unsubscribe-v1")
      .digest("hex");
  }
  return "";
}

export function signUnsubscribeToken(email, { env = process.env } = {}) {
  const secret = unsubscribeSecret(env);
  if (!secret) throw new Error("EMAIL_UNSUBSCRIBE_SECRET (or AWS_SES_SECRET_ACCESS_KEY) is not set");
  return createHmac("sha256", secret)
    .update(`unsubscribe:${normalizeEmail(email)}`)
    .digest("base64url");
}

export function verifyUnsubscribeToken(email, token, { env = process.env } = {}) {
  const secret = unsubscribeSecret(env);
  if (!secret || !email || !token) return false;
  const expected = Buffer.from(signUnsubscribeToken(email, { env }));
  const given = Buffer.from(String(token));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function unsubscribeUrl(email, { env = process.env } = {}) {
  const base = String(env.PUBLIC_BASE_URL || "https://turbovice.online").replace(/\/+$/, "");
  const params = new URLSearchParams({
    e: normalizeEmail(email),
    t: signUnsubscribeToken(email, { env }),
  });
  return `${base}/api/email/unsubscribe?${params}`;
}

// RFC 8058 one-click unsubscribe headers for a single recipient.
export function unsubscribeHeaders(email, { env = process.env } = {}) {
  return {
    "List-Unsubscribe": `<${unsubscribeUrl(email, { env })}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

export async function isSuppressed(store, email) {
  return store.isEmailSuppressed(email);
}

// Marketing/retention send guard. Single recipient only (per-player
// unsubscribe link). Returns { skipped: true, reason: "suppressed" } without
// calling SES for suppressed addresses; otherwise { skipped: false, messageId }.
export async function sendMarketingEmail(
  { store, to, subject, text, html, replyTo, headers } = {},
  { env = process.env, sendImpl = sendEmail } = {},
) {
  if (!store) throw new Error("sendMarketingEmail: store is required");
  if (!to || Array.isArray(to)) throw new Error("sendMarketingEmail: single recipient `to` is required");
  if (await isSuppressed(store, to)) return { skipped: true, reason: "suppressed" };

  const url = unsubscribeUrl(to, { env });
  const footerText = `\n\n—\nDon't want these emails? Unsubscribe: ${url}`;
  const footerHtml = `<p style="color:#888;font-size:12px">Don't want these emails? <a href="${url}">Unsubscribe</a></p>`;
  const result = await sendImpl(
    {
      to,
      subject,
      text: text ? text + footerText : undefined,
      html: html ? html + footerHtml : undefined,
      replyTo,
      headers: { ...unsubscribeHeaders(to, { env }), ...headers },
    },
    { env },
  );
  return { skipped: false, messageId: result?.messageId || "" };
}

// Parse an SES notification delivered via SNS. Accepts both the classic SES
// notification format (notificationType: Bounce|Complaint) and SES event
// publishing (eventType: Bounce|Complaint). Returns
// [{ email, reason: "bounce"|"complaint" }] — permanent bounces only;
// transient/undetermined bounces are ignored (address may recover).
export function parseSesEventSuppressions(message) {
  let event = message;
  if (typeof message === "string") {
    try { event = JSON.parse(message); } catch { return []; }
  }
  if (!event || typeof event !== "object") return [];
  const type = event.notificationType || event.eventType;
  const out = [];
  if (type === "Bounce" && event.bounce?.bounceType === "Permanent") {
    for (const r of event.bounce.bouncedRecipients || []) {
      if (r?.emailAddress) out.push({ email: normalizeEmail(r.emailAddress), reason: "bounce" });
    }
  } else if (type === "Complaint") {
    for (const r of event.complaint?.complainedRecipients || []) {
      if (r?.emailAddress) out.push({ email: normalizeEmail(r.emailAddress), reason: "complaint" });
    }
  }
  return out;
}

// Only ever fetch SNS confirmation URLs on real AWS hosts (SSRF guard).
export function isAllowedSnsSubscribeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "amazonaws.com" || url.hostname.endsWith(".amazonaws.com"));
  } catch {
    return false;
  }
}
