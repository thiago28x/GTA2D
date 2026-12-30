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
  return { ws, messages, id: messages.find(m => m.type === "welcome").playerId,
    send: packet => ws.send(JSON.stringify(packet)) };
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

test("chat safety applies to live delivery, replay, reports and moderator removal", async () => {
  const srv = await createGameServer({ port:0, databaseUrl:"", liveViceKeyStory:false });
  const clients = [];
  async function join(name) {
    const client = await joinPlayer(srv, name + "@test.dev");
    clients.push(client);
    await waitFor(client.messages, m => m.type === "chat_history");
    return client;
  }
  async function control(client, action, fields, type = "chat_history") {
    const start = client.messages.length;
    client.send({ type:"chat_control", action, ...fields });
    return waitFor(client.messages, (m, i) => i >= start && m.type === type);
  }
  try {
    const a = await join("safety-a"), b = await join("safety-b"), c = await join("safety-c");
    await srv.store.sendFriendRequest(a.id, b.id);
    await srv.store.respondFriendRequest(b.id, a.id, true);
    await srv.store.sendFriendRequest(a.id, c.id);
    expect((await control(a, "privacy", {enabled:true})).friendsOnly).toBe(true);
    a.send({type:"chat", text:"private", friendsOnly:true});
    const secret = await waitFor(b.messages, m => m.text === "private");
    expect(secret.audience).toBeUndefined();
    expect(secret.friendsOnly).toBe(true);
    c.send({type:"chat", text:"public"});
    await waitFor(b.messages, m => m.text === "public");
    expect((await control(c,"report",{messageId:secret.id},"chat_control")).notice).toMatch(/unavailable/i);
    expect(c.messages.some(m => m.text === "private")).toBe(false);
    expect((await control(a,"privacy",{enabled:false})).messages.length).toBe(2);
    expect(a.messages.some(m => m.text === "public")).toBe(false);
    const d = await join("safety-d");
    expect(d.messages.find(m => m.type === "chat_history").messages.map(m => m.text)).toEqual(["public"]);

    for (let i=0;i<2;i++)
      await control(b,"report",{messageId:secret.id},"chat_control");
    const blocked = await control(b,"block",{messageId:secret.id});
    expect(blocked.blocked[0].id).toBe(a.id);
    expect(blocked.messages.some(m => m.id === secret.id)).toBe(false);
    a.send({type:"chat",text:"blocked"});
    await waitFor(d.messages,m => m.text === "blocked");
    expect((await control(b,"unblock",{target:a.id})).blocked).toEqual([]);
    expect(b.messages.some(m => m.text === "blocked")).toBe(false);

    const url = srv.url + "/admin/chat-reports";
    expect((await fetch(url,{headers:{"X-Forwarded-For":"203.0.113.2"}})).status).toBe(403);
    const { reports } = await (await fetch(url)).json();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({id:secret.id,count:1,text:"private",fromId:a.id});
    expect((await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({id:secret.id,remove:true})})).status).toBe(200);
    await waitFor(a.messages,m => m.removed === secret.id);
    expect(await srv.store.listChatReports()).toEqual([]);
    b.send({type:"chat",text:"kill yourself"});
    await waitFor(b.messages,m => m.notice?.includes("Message blocked"));
    expect((await srv.store.listChatMessages()).map(m => m.text)).toEqual(["public","blocked"]);
  } finally {
    for (const {ws} of clients) ws.close();
    await srv.stop();
  }
}, 20000);
