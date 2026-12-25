import { describe, expect, test } from "bun:test";
import {
  isAllowedSnsSubscribeUrl,
  isSuppressed,
  parseSesEventSuppressions,
  sendMarketingEmail,
  signUnsubscribeToken,
  unsubscribeHeaders,
  unsubscribeUrl,
  verifyUnsubscribeToken,
} from "../auth/email-suppression.js";
import { memoryEmailSuppressionMethods } from "../db/email-suppressions-store.js";
import { createEmailRoutes } from "../http/email-routes.js";

const ENV = { EMAIL_UNSUBSCRIBE_SECRET: "test-secret", PUBLIC_BASE_URL: "https://turbovice.online" };

function memoryStore() {
  const store = Object.create(memoryEmailSuppressionMethods);
  store._initEmailSuppressions();
  return store;
}

describe("unsubscribe token", () => {
  test("sign/verify round-trips and is case-insensitive on email", () => {
    const token = signUnsubscribeToken("Player@Example.com", { env: ENV });
    expect(verifyUnsubscribeToken("player@example.com", token, { env: ENV })).toBe(true);
    expect(verifyUnsubscribeToken("other@example.com", token, { env: ENV })).toBe(false);
    expect(verifyUnsubscribeToken("player@example.com", "bogus", { env: ENV })).toBe(false);
    expect(verifyUnsubscribeToken("player@example.com", "", { env: ENV })).toBe(false);
  });

  test("falls back to deriving from the SES secret when no dedicated secret", () => {
    const env = { AWS_SES_SECRET_ACCESS_KEY: "ses-secret-example" };
    const token = signUnsubscribeToken("a@b.co", { env });
    expect(verifyUnsubscribeToken("a@b.co", token, { env })).toBe(true);
  });

  test("headers carry RFC 8058 one-click unsubscribe", () => {
    const headers = unsubscribeHeaders("a@b.co", { env: ENV });
    expect(headers["List-Unsubscribe"]).toStartWith("<https://turbovice.online/api/email/unsubscribe?");
    expect(headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(unsubscribeUrl("a@b.co", { env: ENV })).toContain("e=a%40b.co");
  });
});

describe("suppression store + send guard", () => {
  test("suppress is normalized and idempotent, first reason wins", async () => {
    const store = memoryStore();
    await store.suppressEmail({ email: " A@B.co ", reason: "unsubscribe", source: "link" });
    await store.suppressEmail({ email: "a@b.co", reason: "complaint", source: "ses-sns" });
    expect(await isSuppressed(store, "a@B.CO")).toBe(true);
    expect((await store.getEmailSuppression("a@b.co")).reason).toBe("unsubscribe");
    expect(await isSuppressed(store, "c@d.co")).toBe(false);
  });

  test("sendMarketingEmail skips suppressed and adds headers/footer otherwise", async () => {
    const store = memoryStore();
    await store.suppressEmail({ email: "gone@example.com", reason: "bounce" });
    let calls = [];
    const sendImpl = async (msg) => { calls.push(msg); return { messageId: "m1" }; };

    const skipped = await sendMarketingEmail(
      { store, to: "Gone@Example.com", subject: "s", text: "hi" }, { env: ENV, sendImpl });
    expect(skipped).toEqual({ skipped: true, reason: "suppressed" });
    expect(calls.length).toBe(0);

    const sent = await sendMarketingEmail(
      { store, to: "ok@example.com", subject: "s", text: "hi", html: "<p>hi</p>" }, { env: ENV, sendImpl });
    expect(sent).toEqual({ skipped: false, messageId: "m1" });
    expect(calls[0].headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(calls[0].text).toContain("/api/email/unsubscribe?");
    expect(calls[0].html).toContain("Unsubscribe");
  });
});

describe("unsubscribe routes", () => {
  test("GET confirms, POST unsubscribes idempotently, bad token is 400", async () => {
    const store = memoryStore();
    const handle = createEmailRoutes({ store, env: ENV });
    const url = new URL(unsubscribeUrl("player@example.com", { env: ENV }));

    const get = await handle(new Request(url), url, {});
    expect(get.status).toBe(200);
    expect(await store.isEmailSuppressed("player@example.com")).toBe(false);

    const post = await handle(
      new Request(url, { method: "POST", body: "List-Unsubscribe=One-Click" }), url, {});
    expect(post.status).toBe(200);
    expect(await store.isEmailSuppressed("player@example.com")).toBe(true);

    const again = await handle(new Request(url, { method: "POST" }), url, {});
    expect(again.status).toBe(200);

    const bad = new URL("https://turbovice.online/api/email/unsubscribe?e=player@example.com&t=nope");
    expect((await handle(new Request(bad), bad, {})).status).toBe(400);
    expect((await handle(new Request(bad, { method: "POST" }), bad, {})).status).toBe(400);
  });
});

describe("SES SNS events", () => {
  test("permanent bounce and complaint suppress; transient bounce ignored", () => {
    const bounce = (bounceType) => JSON.stringify({
      notificationType: "Bounce",
      bounce: { bounceType, bouncedRecipients: [{ emailAddress: "Dead@Example.com" }] },
    });
    expect(parseSesEventSuppressions(bounce("Permanent")))
      .toEqual([{ email: "dead@example.com", reason: "bounce" }]);
    expect(parseSesEventSuppressions(bounce("Transient"))).toEqual([]);
    expect(parseSesEventSuppressions(bounce("Undetermined"))).toEqual([]);

    const complaint = {
      eventType: "Complaint",
      complaint: { complainedRecipients: [{ emailAddress: "mad@example.com" }] },
    };
    expect(parseSesEventSuppressions(complaint))
      .toEqual([{ email: "mad@example.com", reason: "complaint" }]);
    expect(parseSesEventSuppressions("not json")).toEqual([]);
  });

  test("webhook suppresses recipients, pins topic, guards SubscribeURL", async () => {
    const store = memoryStore();
    const env = { ...ENV, AWS_SES_SNS_TOPIC_ARN: "arn:aws:sns:us-east-1:123:turbovice-ses-events" };
    let fetched = [];
    const handle = createEmailRoutes({
      store, env, fetchImpl: async (u) => { fetched.push(u); return new Response("ok"); },
    });
    const post = (body) => {
      const url = new URL("https://turbovice.online/api/email/ses-events");
      return handle(new Request(url, { method: "POST", body: JSON.stringify(body) }), url, {});
    };

    const ok = await post({
      Type: "Notification", TopicArn: env.AWS_SES_SNS_TOPIC_ARN,
      Message: JSON.stringify({
        notificationType: "Complaint",
        complaint: { complainedRecipients: [{ emailAddress: "mad@example.com" }] },
      }),
    });
    expect(ok.status).toBe(200);
    expect(await store.isEmailSuppressed("mad@example.com")).toBe(true);

    const wrongTopic = await post({ Type: "Notification", TopicArn: "arn:aws:sns:us-east-1:123:other", Message: "{}" });
    expect(wrongTopic.status).toBe(403);

    const confirm = await post({
      Type: "SubscriptionConfirmation", TopicArn: env.AWS_SES_SNS_TOPIC_ARN,
      SubscribeURL: "https://sns.us-east-1.amazonaws.com/?Action=ConfirmSubscription",
    });
    expect(confirm.status).toBe(200);
    expect(fetched.length).toBe(1);

    const evil = await post({
      Type: "SubscriptionConfirmation", TopicArn: env.AWS_SES_SNS_TOPIC_ARN,
      SubscribeURL: "https://evil.example.com/confirm",
    });
    expect(evil.status).toBe(400);
    expect(fetched.length).toBe(1);
    expect(isAllowedSnsSubscribeUrl("http://sns.us-east-1.amazonaws.com/x")).toBe(false);
  });
});
