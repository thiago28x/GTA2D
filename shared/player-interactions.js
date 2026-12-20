/**
 * Player-to-player interaction inside a room: give money, race and duel
 * challenges with optional cash stakes (escrowed on create/accept,
 * winner takes the pot, refunds on decline/expire/draw).
 *
 * Duel is the only PvP damage in the game: combat only targets your
 * active duel opponent, and duel hits never raise wanted level.
 */
import { S2C } from "./protocol.js";
import { encodeMessage } from "./protocol.js";
import { getRandomRoadsideSpawn } from "./island-math.js";

export const GIVE_MAX = 10000;
export const STAKE_MAX = 5000;
const GIVE_RANGE = 12;
const CHALLENGE_RANGE = 30;
const INVITE_TTL_MS = 30000;
const RACE_TIMEOUT_MS = 180000;
const DUEL_TIMEOUT_MS = 180000;
const RACE_FINISH_RADIUS = 7;

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const cleanAmount = (v, max) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
};

export function createPlayerInteractions(room) {
  const challenges = new Map(); // id -> challenge
  let seq = 0;

  function send(player, payload) {
    try { player?.sendFn?.(encodeMessage({ type: S2C.PLAYER_EVENT, ...payload })); } catch {}
  }
  function fail(player, message) {
    send(player, { event: "action_error", message });
    return { ok: false, message };
  }
  function challengeOf(playerId) {
    for (const c of challenges.values()) {
      if (c.fromId === playerId || c.toId === playerId) return c;
    }
    return null;
  }
  function publicChallenge(c, viewerId) {
    const otherId = c.fromId === viewerId ? c.toId : c.fromId;
    const other = room.players.get(otherId);
    return {
      challengeId: c.id,
      kind: c.kind,
      stake: c.stake,
      state: c.state,
      otherId,
      otherName: other?.username || c.names[otherId] || "Player",
      finish: c.finish || null,
      expiresAt: c.state === "pending" ? c.expiresAt : c.endsAt,
    };
  }

  async function moveMoney(player, delta, reason, keySuffix) {
    if (!delta) return { ok: true, money: player.money };
    const result = await room.store.applyEconomyTx({
      playerId: player.id,
      idempotencyKey: `interact:${keySuffix}:${player.id}`,
      deltaMoney: delta,
      reason,
      meta: {},
    });
    if (result?.ok) player.money = result.money;
    return result;
  }

  async function giveMoney(from, to, amountRaw) {
    const amount = cleanAmount(amountRaw, GIVE_MAX);
    if (!amount) return fail(from, `Amount must be $1–$${GIVE_MAX}.`);
    if (dist(from, to) > GIVE_RANGE) return fail(from, `Get closer to ${to.username} to hand over cash.`);
    const key = crypto.randomUUID();
    const debit = await moveMoney(from, -amount, "give_money", `${key}:out`);
    if (!debit?.ok) return fail(from, debit?.error === "INSUFFICIENT_FUNDS" ? "Not enough cash." : "Transfer failed.");
    const credit = await moveMoney(to, amount, "receive_money", `${key}:in`);
    if (!credit?.ok) {
      await moveMoney(from, amount, "give_money_refund", `${key}:refund`);
      return fail(from, "Transfer failed — refunded.");
    }
    send(from, { event: "money_sent", toName: to.username, amount, money: from.money });
    send(to, { event: "money_received", fromName: from.username, amount, money: to.money });
    return { ok: true };
  }

  function pickRaceFinish(from, to) {
    const mid = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
    let best = null;
    for (let i = 0; i < 40; i++) {
      const spot = getRandomRoadsideSpawn(Math.random, room.map);
      const d = dist(mid, spot);
      if (d >= 250 && d <= 750) return { x: Math.round(spot.x), z: Math.round(spot.z) };
      if (!best || Math.abs(d - 450) < Math.abs(dist(mid, best) - 450)) best = spot;
    }
    return best ? { x: Math.round(best.x), z: Math.round(best.z) } : null;
  }

  async function createChallenge(from, to, kind, stakeRaw) {
    if (kind !== "race" && kind !== "duel") return fail(from, "Unknown challenge.");
    const stake = cleanAmount(stakeRaw ?? 0, STAKE_MAX);
    if (stake === null) return fail(from, `Stake must be $0–$${STAKE_MAX}.`);
    if (dist(from, to) > CHALLENGE_RANGE) return fail(from, `Get closer to ${to.username} to challenge them.`);
    if (challengeOf(from.id)) return fail(from, "Finish your current challenge first.");
    if (challengeOf(to.id)) return fail(from, `${to.username} is already in a challenge.`);
    if (from.interior || to.interior) return fail(from, "Challenges happen outside.");
    const id = `ch_${++seq}_${crypto.randomUUID().slice(0, 8)}`;
    if (stake > 0) {
      const debit = await moveMoney(from, -stake, "challenge_stake", `${id}:stake`);
      if (!debit?.ok) return fail(from, debit?.error === "INSUFFICIENT_FUNDS" ? "Not enough cash for that stake." : "Stake failed.");
    }
    const challenge = {
      id, kind, stake,
      fromId: from.id, toId: to.id,
      names: { [from.id]: from.username, [to.id]: to.username },
      state: "pending",
      expiresAt: Date.now() + INVITE_TTL_MS,
      endsAt: null,
      finish: kind === "race" ? pickRaceFinish(from, to) : null,
    };
    if (kind === "race" && !challenge.finish) {
      if (stake > 0) await moveMoney(from, stake, "challenge_refund", `${id}:refund`);
      return fail(from, "Couldn't find a race finish nearby.");
    }
    challenges.set(id, challenge);
    send(to, { event: "challenge_invite", ...publicChallenge(challenge, to.id) });
    send(from, { event: "challenge_sent", ...publicChallenge(challenge, from.id) });
    return { ok: true, challengeId: id };
  }

  async function settle(challenge, winnerId, reason) {
    challenges.delete(challenge.id);
    const pot = challenge.stake * 2;
    for (const pid of [challenge.fromId, challenge.toId]) {
      const player = room.players.get(pid);
      if (!player) continue;
      let payout = 0;
      if (winnerId === pid && challenge.state === "active") payout = pot;
      else if (!winnerId) payout = challenge.stake; // draw/expire: refund own stake
      else if (winnerId && challenge.state === "pending" && pid === challenge.fromId) payout = challenge.stake;
      if (payout > 0) {
        await moveMoney(player, payout, winnerId === pid ? "challenge_win" : "challenge_refund",
          `${challenge.id}:pay`);
      }
      send(player, {
        event: "challenge_ended",
        challengeId: challenge.id,
        kind: challenge.kind,
        stake: challenge.stake,
        reason,
        won: winnerId === pid,
        draw: !winnerId,
        otherName: challenge.names[pid === challenge.fromId ? challenge.toId : challenge.fromId],
        payout,
        money: player.money,
      });
    }
    if (challenge.kind === "duel") {
      for (const pid of [challenge.fromId, challenge.toId]) {
        const player = room.players.get(pid);
        if (player && !player.pendingRespawn) player.law.hp = 100;
      }
    }
    // W/L only for challenges that actually started and had a winner.
    if (winnerId && challenge.state === "active") {
      const winKey = challenge.kind === "race" ? "racesWon" : "duelsWon";
      const loseKey = challenge.kind === "race" ? "racesLost" : "duelsLost";
      const winner = room.players.get(winnerId);
      const loserId = challenge.fromId === winnerId ? challenge.toId : challenge.fromId;
      const loser = room.players.get(loserId);
      if (winner) room.bumpStat?.(winner, winKey);
      if (loser) room.bumpStat?.(loser, loseKey);
      else void room.store.bumpStats?.(loserId, { [loseKey]: 1 });
    }
  }

  async function respondChallenge(player, challengeId, accept) {
    const challenge = challenges.get(challengeId);
    if (!challenge || challenge.toId !== player.id || challenge.state !== "pending") {
      return fail(player, "That challenge is gone.");
    }
    if (!accept) {
      await settle(challenge, player.id, "declined");
      return { ok: true };
    }
    const from = room.players.get(challenge.fromId);
    if (!from) {
      await settle(challenge, null, "opponent_left");
      return fail(player, "Your opponent left.");
    }
    if (challenge.stake > 0) {
      const debit = await moveMoney(player, -challenge.stake, "challenge_stake", `${challenge.id}:stake`);
      if (!debit?.ok) {
        await settle(challenge, player.id, "declined");
        return fail(player, "Not enough cash for that stake.");
      }
    }
    challenge.state = "active";
    challenge.endsAt = Date.now() + (challenge.kind === "race" ? RACE_TIMEOUT_MS : DUEL_TIMEOUT_MS);
    if (challenge.kind === "duel") {
      from.law.hp = 100;
      player.law.hp = 100;
    }
    send(from, { event: "challenge_started", ...publicChallenge(challenge, from.id) });
    send(player, { event: "challenge_started", ...publicChallenge(challenge, player.id) });
    return { ok: true };
  }

  async function handleAction(playerId, msg) {
    const from = room.players.get(playerId);
    if (!from || from.pendingRespawn || from.storyFreeze) return { ok: false };
    const action = String(msg?.action || "");
    if (action === "respond") return respondChallenge(from, String(msg.challengeId || ""), msg.accept === true);
    if (action === "cancel") {
      const challenge = challengeOf(playerId);
      if (challenge?.state === "pending" && challenge.fromId === playerId) {
        await settle(challenge, null, "cancelled");
        return { ok: true };
      }
      return fail(from, "Nothing to cancel.");
    }
    const to = room.players.get(String(msg?.targetId || ""));
    if (!to || to.id === from.id) return fail(from, "That player isn't here.");
    // Give cash disabled (Thiago, 2026-12-20): no reason for it.
    // if (action === "give") return giveMoney(from, to, msg.amount);
    if (action === "challenge") return createChallenge(from, to, String(msg.kind || ""), msg.stake);
    return fail(from, "Unknown action.");
  }

  /** Active duel opponent for combat targeting, or null. */
  function duelOpponent(player) {
    const challenge = challengeOf(player.id);
    if (!challenge || challenge.kind !== "duel" || challenge.state !== "active") return null;
    const otherId = challenge.fromId === player.id ? challenge.toId : challenge.fromId;
    return room.players.get(otherId) || null;
  }

  async function onDuelKill(winner, loser) {
    const challenge = challengeOf(winner.id);
    if (!challenge || challenge.kind !== "duel" || challenge.state !== "active") return;
    loser.law.hp = 100;
    const spawn = getRandomRoadsideSpawn(Math.random, room.map);
    room.respawn(loser, spawn);
    winner.kills = (winner.kills ?? 0) + 1;
    await settle(challenge, winner.id, "knockout");
  }

  /** Per-tick: expire invites, race finish, timeouts. */
  function step() {
    const now = Date.now();
    for (const challenge of [...challenges.values()]) {
      if (challenge.state === "pending" && now > challenge.expiresAt) {
        void settle(challenge, null, "expired");
        continue;
      }
      if (challenge.state !== "active") continue;
      if (now > challenge.endsAt) {
        void settle(challenge, null, "timeout");
        continue;
      }
      if (challenge.kind === "race" && challenge.finish) {
        for (const pid of [challenge.fromId, challenge.toId]) {
          const player = room.players.get(pid);
          if (player && !player.interior && dist(player, challenge.finish) <= RACE_FINISH_RADIUS) {
            void settle(challenge, pid, "finish");
            break;
          }
        }
      }
    }
  }

  /** Disconnect: pending refunds, active forfeits to the opponent. */
  function onPlayerLeave(playerId) {
    const challenge = challengeOf(playerId);
    if (!challenge) return;
    if (challenge.state === "active") {
      const winnerId = challenge.fromId === playerId ? challenge.toId : challenge.fromId;
      void settle(challenge, winnerId, "opponent_left");
    } else {
      void settle(challenge, null, "opponent_left");
    }
  }

  return { handleAction, duelOpponent, onDuelKill, step, onPlayerLeave, challenges };
}
