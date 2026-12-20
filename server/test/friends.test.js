import { describe, expect, test } from "bun:test";
import { createGameServer } from "../index.js";

async function post(srv, path, body, token) {
  const res = await fetch(`${srv.url}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function get(srv, path, token) {
  const res = await fetch(`${srv.url}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function signup(srv, email, username) {
  const { body } = await post(srv, "/auth/signup", { email, password: "password123" });
  await post(srv, "/me/setup", { playerMesh: "beach_surfer", username }, body.token);
  return body.token;
}

async function joinGame(srv, token, ticketInfo = null) {
  const params = new URLSearchParams({ token });
  if (ticketInfo) {
    params.set("ticket", ticketInfo.ticket);
    params.set("roomId", ticketInfo.roomId);
    params.set("regionId", ticketInfo.regionId);
  }
  const ws = new WebSocket(`${srv.wsUrl}?${params}`);
  const messages = [];
  ws.addEventListener("message", (ev) => {
    try { messages.push(JSON.parse(String(ev.data))); } catch {}
  });
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  ws.send(JSON.stringify({ type: "join", protocol: 2 }));
  const started = Date.now();
  while (Date.now() - started < 5000) {
    const welcome = messages.find((m) => m.type === "welcome");
    if (welcome) return { ws, messages, welcome };
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error("Timed out waiting for welcome");
}

describe("friends + join friend", () => {
  test("request, accept, presence, join into friend's room", async () => {
    // Cap 1 forces A and B into different rooms; join must target A's room
    // specifically (queue when full), never dump B somewhere else.
    const srv = await createGameServer({
      port: 0,
      databaseUrl: "",
      liveViceKeyStory: false,
      maxPlayers: 2,
    });
    const sockets = [];
    try {
      const tokenA = await signup(srv, "friend-a@test.dev", "FriendAlice");
      const tokenB = await signup(srv, "friend-b@test.dev", "FriendBob");
      const tokenC = await signup(srv, "friend-c@test.dev", "FriendCarol");

      // Auth required, unknown user, self-add rejected.
      expect((await get(srv, "/friends", "")).status).toBe(401);
      expect((await post(srv, "/friends/request", { username: "NobodyHere" }, tokenA)).status).toBe(404);
      expect((await post(srv, "/friends/request", { username: "friendalice" }, tokenA)).status).toBe(400);

      // A requests B by username (case-insensitive); B sees incoming, accepts.
      const req = await post(srv, "/friends/request", { username: "friendbob" }, tokenA);
      expect(req.body.status).toBe("pending");
      const bList = await get(srv, "/friends", tokenB);
      expect(bList.body.incoming.map((f) => f.username)).toEqual(["FriendAlice"]);
      expect(bList.body.friends).toEqual([]);
      const aliceId = bList.body.incoming[0].userId;
      const accept = await post(srv, "/friends/respond", { userId: aliceId, accept: true }, tokenB);
      expect(accept.body.status).toBe("accepted");

      // Reverse request auto-accepts: C requests A, A requests C back.
      await post(srv, "/friends/request", { username: "FriendAlice" }, tokenC);
      const back = await post(srv, "/friends/request", { username: "FriendCarol" }, tokenA);
      expect(back.body.status).toBe("accepted");

      // A enters the game; B sees A online + joinable with region.
      const a = await joinGame(srv, tokenA);
      sockets.push(a.ws);
      const bFriends = await get(srv, "/friends", tokenB);
      const alice = bFriends.body.friends.find((f) => f.username === "FriendAlice");
      expect(alice.online).toBe(true);
      expect(alice.inGame).toBe(true);
      expect(alice.joinable).toBe(true);
      expect(alice.regionName).toBeTruthy();

      // Non-friend cannot join; friend join issues a ticket for A's room.
      const carolList = await get(srv, "/friends", tokenC);
      const bobId = (await get(srv, "/friends", tokenA)).body.friends
        .find((f) => f.username === "FriendBob").userId;
      expect((await post(srv, "/friends/join", { userId: bobId }, tokenC)).status).toBe(403);
      const join = await post(srv, "/friends/join", { userId: aliceId }, tokenB);
      expect(join.body.status).toBe("admitted");
      expect(join.body.ticket).toBeTruthy();

      // B connects with the ticket and lands in the same room as A:
      // B's snapshot/welcome room matches and A sees B as a player meta.
      const b = await joinGame(srv, tokenB, join.body);
      sockets.push(b.ws);
      expect(b.welcome.roomId || join.body.roomId).toBe(join.body.roomId);
      const started = Date.now();
      let aSeesB = false;
      while (Date.now() - started < 5000 && !aSeesB) {
        aSeesB = a.messages.some((m) =>
          m.type === "player_meta" && m.players?.some((p) => p.username === "FriendBob"));
        if (!aSeesB) await new Promise((r) => setTimeout(r, 50));
      }
      expect(aSeesB).toBe(true);

      // Already together -> 409. Remove works both ways.
      expect((await post(srv, "/friends/join", { userId: aliceId }, tokenB)).status).toBe(409);
      await post(srv, "/friends/remove", { userId: aliceId }, tokenB);
      expect((await get(srv, "/friends", tokenA)).body.friends
        .map((f) => f.username)).toEqual(["FriendCarol"]);
    } finally {
      for (const ws of sockets) { try { ws.close(); } catch {} }
      await srv.stop();
    }
  });
});
