import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { bearer, err, json, privateHeaders } from "./util.js";
import { claimDiscordReward, discordLinkStatus, DISCORD_JOIN_HEAT } from "../db/discord-reward.js";
import { createRateLimiter } from "../realtime/rate-limiter.js";

// Discord join reward: OAuth2 with the guilds.join scope adds the player to
// the Turbo Vice server and proves which Discord account joined, then the
// HEAT ledger credits the one-time reward. No codes, no bot commands.
export function discordConfig(env = process.env) {
  const amount = Number(env.DISCORD_REWARD_HEAT);
  return {
    clientId: String(env.DISCORD_CLIENT_ID || "").trim(),
    clientSecret: String(env.DISCORD_CLIENT_SECRET || "").trim(),
    botToken: String(env.DISCORD_BOT_TOKEN || "").trim(),
    guildId: String(env.DISCORD_GUILD_ID || "1585674308804681811").trim(),
    inviteUrl: String(env.DISCORD_INVITE_URL || "https://discord.gg/EK69MAPy2w").trim(),
    origin: String(env.DISCORD_PUBLIC_ORIGIN || env.HEAT_PUBLIC_ORIGIN || "https://turbovice.online").trim().replace(/\/+$/, ""),
    amount: Number.isSafeInteger(amount) && amount > 0 ? amount : DISCORD_JOIN_HEAT,
  };
}

const configured = (cfg) => Boolean(cfg.clientId && cfg.clientSecret && cfg.botToken && cfg.guildId);

function signState(cfg, player, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({
    player, exp: now + 10 * 60 * 1000, nonce: randomBytes(8).toString("hex"),
  })).toString("base64url");
  const sig = createHmac("sha256", cfg.clientSecret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyState(cfg, state, now = Date.now()) {
  const [payload, sig] = String(state || "").split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", cfg.clientSecret).update(payload).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.exp > now && typeof data.player === "string" ? data.player : null;
  } catch { return null; }
}

export function createDiscordRoutes({ auth, store, env = process.env, fetchFn = fetch, claim = claimDiscordReward, status = discordLinkStatus }) {
  const cfg = discordConfig(env);
  const limiter = createRateLimiter({ max: 20, windowMs: 60000 });
  const redirectUri = `${cfg.origin}/api/discord/callback`;
  const back = (result) => new Response(null, {
    status: 303,
    headers: { Location: `/showroom.html?discord=${result}#heat`, "Cache-Control": "no-store" },
  });

  return async (req, url, cors) => {
    if (!url.pathname.startsWith("/api/discord/")) return null;
    cors = privateHeaders(cors);
    const action = url.pathname.slice("/api/discord/".length);

    if (action === "status" && req.method === "GET") {
      const user = await auth.authenticate(bearer(req)).catch(() => null);
      const link = user && store.sql ? await status(store.sql, user.id).catch(() => ({ linked: false })) : { linked: false };
      return json({
        configured: configured(cfg), amount: cfg.amount, inviteUrl: cfg.inviteUrl,
        signedIn: Boolean(user), linked: Boolean(link.linked),
      }, 200, cors);
    }

    if (action === "start" && req.method === "POST") {
      if (!configured(cfg)) return err(503, "DISCORD_NOT_CONFIGURED", "Discord reward is not enabled yet.", cors);
      if (!store.sql) return err(503, "POSTGRES_REQUIRED", "Wallet unavailable.", cors);
      const user = await auth.authenticate(bearer(req));
      if (!user) return err(401, "UNAUTHORIZED", "Sign in first.", cors);
      if (user.isImpersonation) return err(403, "IMPERSONATION_FORBIDDEN", "Not available while impersonating.", cors);
      if (!limiter.check(`discord-start:${user.id}`)) return err(429, "RATE_LIMITED", "Slow down a little.", cors);
      const authorize = new URL("https://discord.com/oauth2/authorize");
      authorize.search = new URLSearchParams({
        client_id: cfg.clientId,
        response_type: "code",
        redirect_uri: redirectUri,
        scope: "identify guilds.join",
        state: signState(cfg, user.id),
        prompt: "consent",
      }).toString();
      return json({ url: authorize.toString() }, 200, cors);
    }

    if (action === "callback" && req.method === "GET") {
      if (!configured(cfg) || !store.sql) return back("error");
      const player = verifyState(cfg, url.searchParams.get("state"));
      const code = url.searchParams.get("code");
      if (!player || !code) return back("error");
      if (!limiter.check(`discord-callback:${player}`)) return back("error");
      try {
        const tokenRes = await fetchFn("https://discord.com/api/v10/oauth2/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: cfg.clientId, client_secret: cfg.clientSecret,
            grant_type: "authorization_code", code, redirect_uri: redirectUri,
          }),
        });
        if (!tokenRes.ok) return back("error");
        const { access_token: accessToken } = await tokenRes.json();
        if (!accessToken) return back("error");

        const meRes = await fetchFn("https://discord.com/api/v10/users/@me", {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!meRes.ok) return back("error");
        const me = await meRes.json();
        if (!me?.id) return back("error");

        // 201 = added to the server, 204 = already a member. Both count.
        const joinRes = await fetchFn(`https://discord.com/api/v10/guilds/${cfg.guildId}/members/${me.id}`, {
          method: "PUT",
          headers: { Authorization: `Bot ${cfg.botToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ access_token: accessToken }),
        });
        if (joinRes.status !== 201 && joinRes.status !== 204) return back("error");

        const result = await claim(store.sql, player, String(me.id), cfg.amount);
        if (result.error === "DISCORD_ALREADY_LINKED") return back("conflict");
        if (result.error) return back("error");
        return back(result.rewarded ? "rewarded" : "already");
      } catch (e) {
        console.error("[discord] reward callback failed", e?.message || e);
        return back("error");
      }
    }

    return err(404, "NOT_FOUND", "Not found.", cors);
  };
}
