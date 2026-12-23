// Amazon SES email adapter (SES v2 SendEmail API, SigV4-signed with node:crypto,
// no AWS SDK dependency). Used for verification, password-reset and retention mail.
//
// Required deployment secrets (prod .env, never in chat or git):
//   AWS_SES_REGION            e.g. us-east-1
//   AWS_SES_ACCESS_KEY_ID     IAM access key (AKIA...) for turbovice-ses-sender
//   AWS_SES_SECRET_ACCESS_KEY matching secret
//   EMAIL_FROM                e.g. Turbo Vice <play@turbovice.online>
// Optional:
//   EMAIL_REPLY_TO            default Reply-To address
//   AWS_SES_CONFIGURATION_SET configuration set name (bounce/complaint events)
import { createHash, createHmac } from "node:crypto";

const sha256Hex = (data) => createHash("sha256").update(data, "utf8").digest("hex");
const hmac = (key, data) => createHmac("sha256", key).update(data, "utf8").digest();

// SigV4 signer. Exported for tests (verified against AWS's documented example).
export function signRequest({ method, url, headers = {}, body = "", region, service, accessKeyId, secretAccessKey, date = new Date() }) {
  const amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const parsed = new URL(url);
  const allHeaders = { ...headers, host: parsed.host, "x-amz-date": amzDate };
  const signedHeaderNames = Object.keys(allHeaders).map((h) => h.toLowerCase()).sort();
  const canonicalHeaders = signedHeaderNames
    .map((name) => `${name}:${String(allHeaders[Object.keys(allHeaders).find((k) => k.toLowerCase() === name)]).trim()}\n`)
    .join("");
  const canonicalRequest = [
    method.toUpperCase(),
    parsed.pathname,
    parsed.search ? parsed.search.slice(1) : "",
    canonicalHeaders,
    signedHeaderNames.join(";"),
    sha256Hex(body),
  ].join("\n");
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), region), service), "aws4_request");
  const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");
  return {
    ...allHeaders,
    Authorization:
      `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, ` +
      `SignedHeaders=${signedHeaderNames.join(";")}, Signature=${signature}`,
  };
}

export class EmailNotConfiguredError extends Error {
  constructor(missing) {
    super(`Email is not configured; missing ${missing.join(", ")}`);
    this.name = "EmailNotConfiguredError";
    this.missing = missing;
    this.retryable = false;
  }
}

export class EmailSendError extends Error {
  constructor(message, { status, code, retryable }) {
    super(message);
    this.name = "EmailSendError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

function configFromEnv(env = process.env) {
  const config = {
    region: env.AWS_SES_REGION || "",
    accessKeyId: env.AWS_SES_ACCESS_KEY_ID || "",
    secretAccessKey: env.AWS_SES_SECRET_ACCESS_KEY || "",
    from: env.EMAIL_FROM || "",
    replyTo: env.EMAIL_REPLY_TO || "",
    configurationSet: env.AWS_SES_CONFIGURATION_SET || "",
  };
  const missing = [
    ["AWS_SES_REGION", config.region],
    ["AWS_SES_ACCESS_KEY_ID", config.accessKeyId],
    ["AWS_SES_SECRET_ACCESS_KEY", config.secretAccessKey],
    ["EMAIL_FROM", config.from],
  ].filter(([, value]) => !value).map(([name]) => name);
  return { config, missing };
}

export function isEmailConfigured(env = process.env) {
  return configFromEnv(env).missing.length === 0;
}

// sendEmail({ to, subject, text, html, replyTo, headers, configurationSet })
//   to: string or string[]; text and/or html required.
// Resolves { messageId }. Throws EmailNotConfiguredError when env is incomplete,
// EmailSendError (with .retryable for throttling/5xx/network failures) otherwise.
export async function sendEmail({ to, subject, text, html, replyTo, headers, configurationSet } = {}, { env = process.env, fetchImpl = fetch, now = new Date() } = {}) {
  const { config, missing } = configFromEnv(env);
  if (missing.length) throw new EmailNotConfiguredError(missing);
  const recipients = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (!recipients.length) throw new EmailSendError("sendEmail: no recipients", { retryable: false });
  if (!subject || (!text && !html)) throw new EmailSendError("sendEmail: subject and text/html body required", { retryable: false });

  const body = { Text: text ? { Data: text, Charset: "UTF-8" } : undefined, Html: html ? { Data: html, Charset: "UTF-8" } : undefined };
  const payload = {
    FromEmailAddress: config.from,
    Destination: { ToAddresses: recipients },
    ReplyToAddresses: replyTo || config.replyTo ? [replyTo || config.replyTo] : undefined,
    ConfigurationSetName: configurationSet || config.configurationSet || undefined,
    Content: {
      Simple: {
        Subject: { Data: subject, Charset: "UTF-8" },
        Body: body,
        Headers: headers ? Object.entries(headers).map(([Name, Value]) => ({ Name, Value })) : undefined,
      },
    },
  };
  const payloadJson = JSON.stringify(payload);
  const url = `https://email.${config.region}.amazonaws.com/v2/email/outbound-emails`;
  const signedHeaders = signRequest({
    method: "POST",
    url,
    headers: { "content-type": "application/json" },
    body: payloadJson,
    region: config.region,
    service: "ses",
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    date: now,
  });

  let response;
  try {
    response = await fetchImpl(url, { method: "POST", headers: signedHeaders, body: payloadJson });
  } catch (err) {
    throw new EmailSendError(`SES request failed: ${err.message}`, { retryable: true });
  }
  const responseText = await response.text();
  let parsed = {};
  try { parsed = JSON.parse(responseText); } catch { /* non-JSON error body */ }
  if (!response.ok) {
    const code = parsed.__type || parsed.code || "";
    const retryable = response.status === 429 || response.status >= 500 || /throttl|TooManyRequests/i.test(code);
    throw new EmailSendError(parsed.message || parsed.Message || `SES send failed (${response.status})`, {
      status: response.status,
      code,
      retryable,
    });
  }
  return { messageId: parsed.MessageId || "" };
}
