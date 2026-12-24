import { expect, test } from "bun:test";
import { createDiscordRoutes, discordConfig, verifyState } from "../http/discord-routes.js";

const env = {
  DISCORD_CLIENT_ID: "1234567890",
  DISCORD_CLIENT_SECRET: "test-secret",
  DISCORD_BOT_TOKEN: "test-bot-token",
  DISCORD_GUILD_ID: "1585674308804681811",
};
const auth = { authenticate: async (token) => (token === "good" ? { id: "player-1" } : null) };
const store = { sql: {} };

function discordFetch(calls, { joinStatus = 201 } = {}) {
  return async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).includes("/oauth2/token")) return Response.json({ access_token: "discord-access" });
    if (String(url).includes("/users/@me")) return Response.json({ id: "987654321" });
    if (String(url).includes("/guilds/")) return new Response(null, { status: joinStatus });
    throw new Error("unexpected fetch " + url);
  };
}

async function startUrl(routes) {
  const res = await routes(
    new Request("https://turbovice.online/api/discord/start", {
      method: "POST", headers: { Authorization: "Bearer good" },
    }),
    new URL("https://turbovice.online/api/discord/start"), {},
  );
  expect(res.status).toBe(200);
  return new URL((await res.json()).url);
}

test("discord start builds a guilds.join authorize URL bound to the player", async () => {
  const routes = createDiscordRoutes({ auth, store, env, fetchFn: discordFetch([]) });
  const url = await startUrl(routes);
  expect(url.origin + url.pathname).toBe("https://discord.com/oauth2/authorize");
  expect(url.searchParams.get("scope")).toBe("identify guilds.join");
  expect(url.searchParams.get("redirect_uri")).toBe("https://turbovice.online/api/discord/callback");
  expect(verifyState(discordConfig(env), url.searchParams.get("state"))).toBe("player-1");
  expect(verifyState(discordConfig(env), url.searchParams.get("state") + "x")).toBeNull();

  const guest = await routes(
    new Request("https://turbovice.online/api/discord/start", { method: "POST" }),
    new URL("https://turbovice.online/api/discord/start"), {},
  );
  expect(guest.status).toBe(401);
});

test("discord callback joins the guild then credits the one-time reward", async () => {
  const calls = [];
  const claims = [];
  const routes = createDiscordRoutes({
    auth, store, env, fetchFn: discordFetch(calls),
    claim: async (sql, player, discordId, amount) => {
      claims.push({ player, discordId, amount });
      return { rewarded: true, amount, balance: amount };
    },
  });
  const state = (await startUrl(routes)).searchParams.get("state");
  const res = await routes(
    new Request("https://turbovice.online/api/discord/callback?code=abc&state=" + state),
    new URL("https://turbovice.online/api/discord/callback?code=abc&state=" + state), {},
  );
  expect(res.status).toBe(303);
  expect(res.headers.get("location")).toBe("/showroom.html?discord=rewarded#heat");
  expect(claims).toEqual([{ player: "player-1", discordId: "987654321", amount: 100 }]);
  const join = calls.find((c) => c.url.includes("/guilds/"));
  expect(join.url).toContain("/guilds/1585674308804681811/members/987654321");
  expect(join.options.method).toBe("PUT");
  expect(JSON.parse(join.options.body)).toEqual({ access_token: "discord-access" });
});

test("discord callback never credits when the guild join fails or state is forged", async () => {
  let claimed = 0;
  const claim = async () => { claimed++; return { rewarded: true }; };
  const routes = createDiscordRoutes({ auth, store, env, fetchFn: discordFetch([], { joinStatus: 403 }), claim });
  const state = (await startUrl(routes)).searchParams.get("state");
  const failed = await routes(
    new Request("https://turbovice.online/api/discord/callback?code=abc&state=" + state),
    new URL("https://turbovice.online/api/discord/callback?code=abc&state=" + state), {},
  );
  expect(failed.headers.get("location")).toContain("discord=error");
  const forged = await routes(
    new Request("https://turbovice.online/api/discord/callback?code=abc&state=forged.state"),
    new URL("https://turbovice.online/api/discord/callback?code=abc&state=forged.state"), {},
  );
  expect(forged.headers.get("location")).toContain("discord=error");
  expect(claimed).toBe(0);
});

test("discord status reports configuration without leaking secrets", async () => {
  const routes = createDiscordRoutes({
    auth, store, env, fetchFn: discordFetch([]),
    status: async () => ({ linked: true }),
  });
  const res = await routes(
    new Request("https://turbovice.online/api/discord/status", { headers: { Authorization: "Bearer good" } }),
    new URL("https://turbovice.online/api/discord/status"), {},
  );
  const data = await res.json();
  expect(data).toEqual({
    configured: true, amount: 100, inviteUrl: "https://discord.gg/EK69MAPy2w",
    signedIn: true, linked: true,
  });
});

test("discord reward credits once per player and once per Discord account in Postgres", async () => {
  const { startDisposablePostgres } = await import("./helpers/disposable-postgres.js");
  const { createGameServer } = await import("../index.js");
  const { claimDiscordReward } = await import("../db/discord-reward.js");
  const pg = await startDisposablePostgres();
  let server;
  try {
    server = await createGameServer({
      databaseUrl: pg.databaseUrl, host: "127.0.0.1", port: 0, trafficCount: 0, serveStatic: true,
    });
    const signup = async (name) => (await fetch(server.url + "/auth/signup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: name + "@test.dev", password: "Password123!", username: name }),
    })).json();
    const a = await signup("discord-a"), b = await signup("discord-b");
    const sql = server.store.sql;
    const first = await claimDiscordReward(sql, a.user.id, "discord-111", 100);
    expect(first).toMatchObject({ rewarded: true, amount: 100 });
    const retry = await claimDiscordReward(sql, a.user.id, "discord-111", 100);
    expect(retry).toMatchObject({ rewarded: false, already: true, balance: first.balance });
    const altDiscord = await claimDiscordReward(sql, a.user.id, "discord-222", 100);
    expect(altDiscord.error).toBe("DISCORD_ALREADY_LINKED");
    const altPlayer = await claimDiscordReward(sql, b.user.id, "discord-111", 100);
    expect(altPlayer.error).toBe("DISCORD_ALREADY_LINKED");
    const [{ count }] = await sql`SELECT count(*)::int AS count FROM economy_transactions WHERE reason='discord_join'`;
    expect(count).toBe(1);
  } finally {
    await server?.stop?.().catch(() => {});
    await pg.stop().catch(() => {});
  }
}, 60000);
