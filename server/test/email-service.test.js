import { describe, expect, test } from "bun:test";
import { EmailNotConfiguredError, EmailSendError, isEmailConfigured, sendEmail, signRequest } from "../auth/email-service.js";

const ENV = {
  AWS_SES_REGION: "us-east-1",
  AWS_SES_ACCESS_KEY_ID: "AKIAEXAMPLE",
  AWS_SES_SECRET_ACCESS_KEY: "secret-example",
  EMAIL_FROM: "Turbo Vice <play@turbovice.online>",
};

describe("signRequest", () => {
  test("matches AWS's documented SigV4 example", () => {
    const headers = signRequest({
      method: "GET",
      url: "https://iam.amazonaws.com/?Action=ListUsers&Version=2010-05-08",
      headers: { "content-type": "application/x-www-form-urlencoded; charset=utf-8" },
      body: "",
      region: "us-east-1",
      service: "iam",
      accessKeyId: "AKIDEXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
      date: new Date("2015-08-30T12:36:00Z"),
    });
    expect(headers.Authorization).toContain(
      "Credential=AKIDEXAMPLE/20150830/us-east-1/iam/aws4_request",
    );
    expect(headers.Authorization).toContain(
      "Signature=5d672d79c15b13162d9279b0855cfba6789a8edb4c82c400e06b5924a6f2b5d7",
    );
  });
});

describe("sendEmail", () => {
  test("posts a signed SES v2 payload and returns the message id", async () => {
    let seen;
    const fetchImpl = async (url, init) => {
      seen = { url, init };
      return new Response(JSON.stringify({ MessageId: "msg-123" }), { status: 200 });
    };
    const result = await sendEmail(
      { to: "player@example.com", subject: "Welcome", text: "hi", html: "<p>hi</p>" },
      { env: ENV, fetchImpl, now: new Date("2026-12-23T02:30:00Z") },
    );
    expect(result.messageId).toBe("msg-123");
    expect(seen.url).toBe("https://email.us-east-1.amazonaws.com/v2/email/outbound-emails");
    expect(seen.init.headers.Authorization).toContain("Credential=AKIAEXAMPLE/20261223/us-east-1/ses/aws4_request");
    const payload = JSON.parse(seen.init.body);
    expect(payload.FromEmailAddress).toBe("Turbo Vice <play@turbovice.online>");
    expect(payload.Destination.ToAddresses).toEqual(["player@example.com"]);
    expect(payload.Content.Simple.Subject.Data).toBe("Welcome");
    expect(payload.Content.Simple.Body.Text.Data).toBe("hi");
  });

  test("throws EmailNotConfiguredError listing missing env vars", async () => {
    expect(isEmailConfigured({})).toBe(false);
    expect(isEmailConfigured(ENV)).toBe(true);
    await expect(sendEmail({ to: "a@b.c", subject: "s", text: "t" }, { env: {} }))
      .rejects.toBeInstanceOf(EmailNotConfiguredError);
  });

  test("maps throttling to a retryable EmailSendError", async () => {
    const fetchImpl = async () =>
      new Response(JSON.stringify({ __type: "TooManyRequestsException", message: "slow down" }), { status: 429 });
    const err = await sendEmail({ to: "a@b.c", subject: "s", text: "t" }, { env: ENV, fetchImpl }).catch((e) => e);
    expect(err).toBeInstanceOf(EmailSendError);
    expect(err.retryable).toBe(true);
    expect(err.status).toBe(429);
  });
});
