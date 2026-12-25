// Email unsubscribe + SES event webhook routes.
//
//   GET  /api/email/unsubscribe?e=<email>&t=<token>  confirmation page
//   POST /api/email/unsubscribe?e=<email>&t=<token>  perform unsubscribe
//        (also the RFC 8058 one-click target: mail clients POST
//        "List-Unsubscribe=One-Click" as the body — body is ignored)
//   POST /api/email/ses-events                       SNS -> SES bounce/complaint
//
// Remaining AWS console setup (the turbovice-ses-sender IAM user is send-only
// and cannot do this; needs the account owner in the console):
//   1. SES console (us-east-1) -> Configuration sets -> create
//      "turbovice-retention", add event destination: SNS topic, event types
//      Bounce + Complaint. Set AWS_SES_CONFIGURATION_SET=turbovice-retention
//      in prod .env so sends carry it.
//   2. SNS console -> create topic (e.g. turbovice-ses-events), subscribe
//      HTTPS endpoint https://turbovice.online/api/email/ses-events.
//      This route auto-confirms the subscription.
//   3. Set AWS_SES_SNS_TOPIC_ARN=<topic arn> in prod .env to pin the topic.
import { err, json, privateHeaders, readTextBounded } from "./util.js";
import {
  isAllowedSnsSubscribeUrl,
  normalizeEmail,
  parseSesEventSuppressions,
  verifyUnsubscribeToken,
} from "../auth/email-suppression.js";

const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function page(title, bodyHtml, status, cors) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${escapeHtml(title)} — Turbo Vice</title></head>` +
    `<body style="font-family:system-ui,sans-serif;background:#0b1020;color:#e8ecf8;` +
    `display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0">` +
    `<main style="max-width:420px;padding:32px;text-align:center">${bodyHtml}</main></body></html>`;
  return new Response(html, {
    status,
    headers: { ...privateHeaders(cors), "Content-Type": "text/html; charset=utf-8" },
  });
}

export function createEmailRoutes({ store, env = process.env, fetchImpl = fetch } = {}) {
  return async function handle(req, url, cors) {
    if (url.pathname === "/api/email/unsubscribe") {
      const email = normalizeEmail(url.searchParams.get("e"));
      const token = url.searchParams.get("t") || "";
      // Same 400 for missing/invalid: no hint whether the address exists.
      if (!email || !verifyUnsubscribeToken(email, token, { env })) {
        return page("Invalid link",
          `<h1>Invalid link</h1><p>This unsubscribe link is not valid.</p>`, 400, cors);
      }
      if (req.method === "GET") {
        const action = `/api/email/unsubscribe?e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}`;
        return page("Unsubscribe",
          `<h1>Unsubscribe?</h1><p>Stop Turbo Vice update emails to <b>${escapeHtml(email)}</b>?</p>` +
          `<form method="post" action="${action}">` +
          `<button type="submit" style="background:#ffcf3f;border:0;border-radius:8px;` +
          `padding:12px 24px;font-size:16px;cursor:pointer">Unsubscribe</button></form>` +
          `<p style="color:#9aa4c0;font-size:13px">Account emails like password resets still arrive.</p>`,
          200, cors);
      }
      if (req.method === "POST") {
        // Idempotent: repeat clicks / one-click retries are fine.
        await store.suppressEmail({ email, reason: "unsubscribe", source: "unsubscribe-link" });
        return page("Unsubscribed",
          `<h1>You're unsubscribed</h1><p>No more Turbo Vice update emails to <b>${escapeHtml(email)}</b>.</p>`,
          200, cors);
      }
      return err(405, "method_not_allowed", "Method not allowed.", privateHeaders(cors));
    }

    if (url.pathname === "/api/email/ses-events" && req.method === "POST") {
      const { text, bad } = await readTextBounded(req, 256 * 1024);
      if (bad) return err(400, "bad_request", "Invalid body.", privateHeaders(cors));
      let sns;
      try { sns = JSON.parse(text); } catch {
        return err(400, "bad_request", "Invalid JSON.", privateHeaders(cors));
      }
      const expectedTopic = env.AWS_SES_SNS_TOPIC_ARN || "";
      if (expectedTopic && sns.TopicArn !== expectedTopic) {
        return err(403, "forbidden", "Unknown topic.", privateHeaders(cors));
      }
      if (sns.Type === "SubscriptionConfirmation") {
        if (!isAllowedSnsSubscribeUrl(sns.SubscribeURL)) {
          return err(400, "bad_request", "Invalid SubscribeURL.", privateHeaders(cors));
        }
        await fetchImpl(sns.SubscribeURL);
        return json({ ok: true, confirmed: true }, 200, privateHeaders(cors));
      }
      if (sns.Type === "Notification") {
        const suppressions = parseSesEventSuppressions(sns.Message);
        for (const s of suppressions) {
          await store.suppressEmail({ ...s, source: "ses-sns" });
        }
        return json({ ok: true, suppressed: suppressions.length }, 200, privateHeaders(cors));
      }
      return json({ ok: true, ignored: true }, 200, privateHeaders(cors));
    }

    return null;
  };
}
