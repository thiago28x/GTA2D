import { test, expect } from "bun:test";
import { createGameServer } from "../index.js";
import { createVersionTracker } from "../../game3d/version-banner.js";
import { C2S, S2C, PROTOCOL_VERSION, decodeMessage, encodeMessage } from "../../shared/protocol.js";

function makeFakeVersion(release, commit = "a".repeat(40)) {
  const payload = { commit, release, startedAt: new Date().toISOString() };
  const handle = (_method, cors) => Response.json(payload, { headers: cors });
  return Object.freeze(Object.assign(handle, { commit, release }));
}

function connectAndJoin(wsUrl, token, protocol = PROTOCOL_VERSION) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsUrl}?token=${encodeURIComponent(token)}`);
    const timer = setTimeout(() => {
      try { ws.close(); } catch {}
      reject(new Error("WebSocket timed out waiting for server response"));
    }, 5000);

    ws.addEventListener("open", () => {
      ws.send(encodeMessage({ type: C2S.JOIN, protocol }));
    });
    ws.addEventListener("message", (ev) => {
      const msg = decodeMessage(ev.data);
      if (msg?.type === S2C.WELCOME || msg?.type === S2C.ERROR) {
        clearTimeout(timer);
        resolve({ ws, msg });
      }
    });
    ws.addEventListener("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

test("createVersionTracker detects production release changes only", () => {
  const seen = [];
  const tracker = createVersionTracker({
    initialRelease: "v10",
    onUpdate: (rel) => seen.push(rel),
  });

  expect(tracker.observe(null)).toBe(false);
  expect(tracker.observe("0.1.0")).toBe(false);
  expect(tracker.observe("v10")).toBe(false);
  expect(seen).toEqual([]);

  expect(tracker.observe("v11")).toBe(true);
  expect(seen).toEqual(["v11"]);

  // Does not fire twice after already notified.
  expect(tracker.observe("v12")).toBe(true);
  expect(seen).toEqual(["v11"]);
});

test("createVersionTracker learns initial release from first WELCOME when config lacks one", () => {
  const seen = [];
  const tracker = createVersionTracker({ onUpdate: (rel) => seen.push(rel) });

  expect(tracker.observe("v4")).toBe(false);
  expect(tracker.knownRelease).toBe("v4");
  expect(tracker.observe("v4")).toBe(false);
  expect(tracker.observe("v5")).toBe(true);
  expect(seen).toEqual(["v5"]);
});

test("production server sends release in game.html config and over WebSocket WELCOME/ERROR", async () => {
  const srvV1 = await createGameServer({
    host: "127.0.0.1",
    port: 0,
    devMode: false,
    serveStatic: true,
    trafficCount: 0,
    serverVersion: makeFakeVersion("v10", "1".repeat(40)),
  });

  let srvV2 = null;
  let ws1 = null;
  let ws2 = null;
  let wsMismatch = null;
  try {
    const htmlRes = await fetch(`${srvV1.url}/game.html`);
    expect(htmlRes.status).toBe(200);
    const html = await htmlRes.text();
    expect(html).toContain('"release":"v10"');
    expect(html).toContain('id="versionBanner"');
    expect(html).toContain("New version! Refresh page...");

    const signup = await fetch(`${srvV1.url}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "version-banner@test.local",
        username: "VerBanner1",
        password: "password123",
      }),
    }).then((r) => r.json());
    expect(signup.token).toBeTruthy();

    const updates = [];
    const tracker = createVersionTracker({
      initialRelease: "v10",
      onUpdate: (rel) => updates.push(rel),
    });

    const first = await connectAndJoin(srvV1.wsUrl, signup.token);
    ws1 = first.ws;
    expect(first.msg.type).toBe(S2C.WELCOME);
    expect(first.msg.serverRelease).toBe("v10");
    expect(tracker.observe(first.msg.serverRelease)).toBe(false);
    expect(updates).toEqual([]);
    ws1.close();
    ws1 = null;

    // Simulate a production deploy restarting the server on v11.
    srvV2 = await createGameServer({
      host: "127.0.0.1",
      port: 0,
      devMode: false,
      serveStatic: true,
      trafficCount: 0,
      serverVersion: makeFakeVersion("v11", "2".repeat(40)),
    });

    const signup2 = await fetch(`${srvV2.url}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "version-banner-2@test.local",
        username: "VerBanner2",
        password: "password123",
      }),
    }).then((r) => r.json());

    const second = await connectAndJoin(srvV2.wsUrl, signup2.token);
    ws2 = second.ws;
    expect(second.msg.type).toBe(S2C.WELCOME);
    expect(second.msg.serverRelease).toBe("v11");
    expect(tracker.observe(second.msg.serverRelease)).toBe(true);
    expect(updates).toEqual(["v11"]);
    ws2.close();
    ws2 = null;

    // Protocol mismatch also reports the new server release over WebSocket.
    const mismatch = await connectAndJoin(srvV2.wsUrl, signup2.token, PROTOCOL_VERSION - 1);
    wsMismatch = mismatch.ws;
    expect(mismatch.msg.type).toBe(S2C.ERROR);
    expect(mismatch.msg.code).toBe("PROTOCOL_MISMATCH");
    expect(mismatch.msg.serverRelease).toBe("v11");
    wsMismatch.close();
    wsMismatch = null;
  } finally {
    try { ws1?.close(); } catch {}
    try { ws2?.close(); } catch {}
    try { wsMismatch?.close(); } catch {}
    await srvV1.stop();
    if (srvV2) await srvV2.stop();
  }
});

test("devMode server omits production release from game.html and WebSocket WELCOME", async () => {
  const srv = await createGameServer({
    host: "127.0.0.1",
    port: 0,
    devMode: true,
    serveStatic: true,
    trafficCount: 0,
    serverVersion: makeFakeVersion("v10", "1".repeat(40)),
  });

  let ws = null;
  try {
    const html = await fetch(`${srv.url}/game.html`).then((r) => r.text());
    expect(html).not.toContain('"release":"v10"');

    const signup = await fetch(`${srv.url}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "dev-banner@test.local",
        username: "DevBanner1",
        password: "password123",
      }),
    }).then((r) => r.json());

    const res = await connectAndJoin(srv.wsUrl, signup.token);
    ws = res.ws;
    expect(res.msg.type).toBe(S2C.WELCOME);
    expect(res.msg.serverRelease).toBeUndefined();
  } finally {
    try { ws?.close(); } catch {}
    await srv.stop();
  }
});
