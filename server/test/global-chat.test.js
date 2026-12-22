import { describe, expect, test } from "bun:test";
import { createGameServer } from "../index.js";

async function joinPlayer(srv, email) {
  const signup = await fetch(`${srv.url}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "password123" }),
  });
  const { token } = await signup.json();
  const ws = new WebSocket(`${srv.wsUrl}?token=${token}`);
  const messages = [];
  ws.addEventListener("message", (ev) => {
    try { messages.push(JSON.parse(String(ev.data))); } catch {}
  });
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  ws.send(JSON.stringify({ type: "join", protocol: 2 }));
  await waitFor(messages, (m) => m.type === "welcome");
  return { ws, messages };
}

async function waitFor(messages, predicate, timeoutMs = 4000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const found = messages.find(predicate);
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Timed out waiting for message");
}

describe("global chat", () => {
  test("messages cross rooms and history replays on join", async () => {
    // Cap 1 per room forces each player into a different room instance.
    const srv = await createGameServer({
      port: 0,
      databaseUrl: "",
      liveViceKeyStory: false,
      maxPlayers: 1,
    });
    const sockets = [];
    try {
      const a = await joinPlayer(srv, "chat-a@test.dev");
      sockets.push(a.ws);
      a.ws.send(JSON.stringify({ type: "chat", text: "hello from room one" }));
      const ownEcho = await waitFor(a.messages, (m) => m.type === "chat");
      expect(ownEcho.text).toBe("hello from room one");
      expect(ownEcho.id).toBeTruthy();
      expect(ownEcho.speakerNetId).toBeUndefined();

      // B lands in a different room: gets A's message via persisted history.
      const b = await joinPlayer(srv, "chat-b@test.dev");
      sockets.push(b.ws);
      const history = await waitFor(b.messages, (m) => m.type === "chat_history");
      expect(history.messages.map((m) => m.text)).toContain("hello from room one");

      // B replies live; A hears it across rooms.
      b.ws.send(JSON.stringify({ type: "chat", text: "hi from room two" }));
      const live = await waitFor(
        a.messages,
        (m) => m.type === "chat" && m.text === "hi from room two"
      );
      expect(live.username).toBeTruthy();
      expect(live.speakerNetId).toBeUndefined();

      // C joins later: full history, in order.
      const c = await joinPlayer(srv, "chat-c@test.dev");
      sockets.push(c.ws);
      const cHistory = await waitFor(c.messages, (m) => m.type === "chat_history");
      expect(cHistory.messages.map((m) => m.text)).toEqual([
        "hello from room one",
        "hi from room two",
      ]);
    } finally {
      for (const ws of sockets) { try { ws.close(); } catch {} }
      await srv.stop();
    }
  });
});
