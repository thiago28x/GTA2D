/**
 * Player-to-player interaction inside a room: give money, race and duel
 * challenges with optional cash stakes (escrowed on create/accept,
 * winner takes the pot, refunds on decline/expire/draw).
 *
 * Duel is the only PvP damage in the game: combat only targets your
 * active duel opponent, and duel hits never raise wanted level.
 */
import { S2C, wireNumber } from "./protocol.js";
import { encodeMessage } from "./protocol.js";
import { getRandomRoadsideSpawn } from "./island-math.js";

export const GIVE_MAX = 10000;
export const STAKE_MAX = 5000;
export const STAKE_MIN_LEVEL = 3;
const GIVE_RANGE = 12;
const CHALLENGE_RANGE = 30;
const INVITE_TTL_MS = 30000;
const RACE_TIMEOUT_MS = 180000;
const DUEL_TIMEOUT_MS = 180000;
const RACE_FINISH_RADIUS = 7;
const RETRY_MS = 1000;

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const cleanAmount = (v, max) => {
  const n = Math.floor(wireNumber(v));
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
};

export function createPlayerInteractions(room) {
  const challenges = new Map(); // id -> challenge
  let seq = 0;
  let stopping = false;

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
    if (result?.ok) {
      player.money = result.money;
      // A response may complete after an actor was replaced. Account cash,
      // unlike challenge membership, belongs to the current live actor.
      const current=room.players.get(player.id);
      if(current&&current!==player)current.money=result.money;
    }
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
    if (stake>0 && ((from.level??1)<STAKE_MIN_LEVEL || (to.level??1)<STAKE_MIN_LEVEL))
      return fail(from,"Cash stakes unlock at level 3 for both players. You can still challenge for free.");
    if (dist(from, to) > CHALLENGE_RANGE) return fail(from, `Get closer to ${to.username} to challenge them.`);
    if (challengeOf(from.id)) return fail(from, "Finish your current challenge first.");
    if (challengeOf(to.id)) return fail(from, `${to.username} is already in a challenge.`);
    if (from.interior || to.interior) return fail(from, "Challenges happen outside.");
    const id = `ch_${++seq}_${crypto.randomUUID()}`;
    const finish = kind === "race" ? pickRaceFinish(from, to) : null;
    if (kind === "race" && !finish) return fail(from, "Couldn't find a race finish nearby.");
    // Reserve both parties before the first async debit. Otherwise two
    // simultaneous invites can both pass challengeOf() and fund separate pots.
    const challenge = {
      id,kind,stake,fromId:from.id,toId:to.id,
      names:{[from.id]:from.username,[to.id]:to.username},
      actors:{[from.id]:from,[to.id]:to},
      state:"creating",funded:new Set(),expiresAt:null,endsAt:null,finish,
    };
    challenges.set(id,challenge);
    return startFunding(challenge,from,"create");
  }

  function sameActors(c) {
    return [c.fromId,c.toId].every(id=>{
      const actor=c.actors[id];
      return room.players.get(id)===actor && !actor.interior && !actor.pendingRespawn && !actor.storyFreeze;
    });
  }

  function startFunding(c,actor,phase) {
    c.funding={actor,phase,promise:null,retryAt:0};
    return advanceFunding(c);
  }

  function advanceFunding(c) {
    const funding=c.funding;
    if(!funding || challenges.get(c.id)!==c)return Promise.resolve({ok:false});
    if(funding.promise)return funding.promise;
    // Keep the reservation when a DB response is ambiguous. Retry the same
    // immutable idempotency key rather than dropping a possibly-paid stake.
    const work=Promise.resolve().then(async()=>{
      let debit;
      try{
        if(c.stake>0&&room.store.mode==="postgres"){
          debit=await room.store.fundChallengeEscrow({
            challengeId:c.id,serverId:room.serverInstanceId,fromId:c.fromId,toId:c.toId,
            playerId:funding.actor.id,stake:c.stake,
          });
          if(Number.isFinite(debit?.money)){
            funding.actor.money=debit.money;
            const current=room.players.get(funding.actor.id);
            if(current&&current!==funding.actor)current.money=debit.money;
          }
        }else debit=await moveMoney(funding.actor,-c.stake,"challenge_stake",`${c.id}:stake`);
      }catch{
        funding.retryAt=Date.now()+RETRY_MS;
        return {ok:false,pending:true};
      }
      c.funding=null;
      if(!debit?.ok){
        if(funding.phase==="create"){
          challenges.delete(c.id);
          return fail(funding.actor,debit?.error==="INSUFFICIENT_FUNDS"?"Not enough cash for that stake.":"Stake failed.");
        }
        await settle(c,null,"declined");
        return fail(funding.actor,"Not enough cash for that stake.");
      }
      if(c.stake>0)c.funded.add(funding.actor.id);
      if(c.left || !sameActors(c)){
        await settle(c,null,"opponent_left");
        return fail(funding.actor,"Your opponent left.");
      }
      if(funding.phase==="create"){
        c.state="pending";
        c.expiresAt=Date.now()+INVITE_TTL_MS;
        send(c.actors[c.toId],{event:"challenge_invite",...publicChallenge(c,c.toId)});
        send(c.actors[c.fromId],{event:"challenge_sent",...publicChallenge(c,c.fromId)});
        return {ok:true,challengeId:c.id};
      }
      c.state="active";
      c.endsAt=Date.now()+(c.kind==="race"?RACE_TIMEOUT_MS:DUEL_TIMEOUT_MS);
      if(c.kind==="duel"){
        c.actors[c.fromId].law.hp=100;
        c.actors[c.toId].law.hp=100;
      }
      for(const id of [c.fromId,c.toId])send(c.actors[id],{event:"challenge_started",...publicChallenge(c,id)});
      return {ok:true};
    }).finally(()=>{if(c.funding===funding)funding.promise=null;});
    funding.promise=work;
    return work;
  }

  function settle(c,winnerId,reason) {
    if(challenges.get(c.id)!==c)return Promise.resolve(false);
    if(!c.settlement){
      const active=c.state==="active";
      const winner=active?winnerId:null;
      const pot=c.stake*c.funded.size;
      const payouts=new Map([c.fromId,c.toId].map(id=>[id,
        winner?(winner===id?pot:0):c.funded.has(id)?c.stake:0]));
      c.settlement={active,winner,reason,payouts,paid:new Set(),promise:null,retryAt:0};
      c.state="settling";
    }
    return advanceSettlement(c);
  }

  function advanceSettlement(c) {
    const plan=c.settlement;
    if(!plan || challenges.get(c.id)!==c)return Promise.resolve(false);
    if(plan.promise)return plan.promise;
    const work=Promise.resolve().then(async()=>{
      if(c.stake>0&&room.store.mode==="postgres"){
        try{
          const settled=await room.store.settleChallengeEscrow({
            challengeId:c.id,serverId:room.serverInstanceId,winnerId:plan.winner,reason:plan.reason,
          });
          if(!settled?.ok){plan.retryAt=Date.now()+RETRY_MS;return false;}
          // A lost owner session may already have been refunded by recovery.
          // Always honor the actual durable outcome, not the old local winner.
          plan.winner=settled.winnerId;
          plan.reason=settled.reason;
          plan.payouts=new Map(settled.payouts.map(row=>[row.playerId,row.payout]));
          for(const row of settled.payouts){
            plan.paid.add(row.playerId);
            const player=room.players.get(row.playerId);
            if(player&&Number.isFinite(row.money))player.money=row.money;
          }
        }catch{plan.retryAt=Date.now()+RETRY_MS;return false;}
      }
      for(const [id,payout] of plan.payouts){
        if(!payout||plan.paid.has(id))continue;
        try{
          const result=await moveMoney(room.players.get(id)??{id,money:0},payout,
            plan.winner===id?"challenge_win":"challenge_refund",`${c.id}:pay`);
          if(!result?.ok){plan.retryAt=Date.now()+RETRY_MS;return false;}
          plan.paid.add(id);
        }catch{plan.retryAt=Date.now()+RETRY_MS;return false;}
      }
      // Both accounting receipts are now confirmed. Only now retire the
      // challenge, notify players, and award actual win/loss counters.
      challenges.delete(c.id);
      for(const [id,payout] of plan.payouts){
        const player=room.players.get(id);
        if(!player)continue;
        send(player,{event:"challenge_ended",challengeId:c.id,kind:c.kind,stake:c.stake,
          reason:plan.reason,won:plan.winner===id,draw:!plan.winner,
          otherName:c.names[id===c.fromId?c.toId:c.fromId],payout,money:player.money});
        if(c.kind==="duel"&&!player.pendingRespawn)player.law.hp=100;
      }
      if(plan.winner&&plan.active){
        const winKey=c.kind==="race"?"racesWon":"duelsWon";
        const loseKey=c.kind==="race"?"racesLost":"duelsLost";
        const winner=room.players.get(plan.winner);
        const loserId=c.fromId===plan.winner?c.toId:c.fromId;
        const loser=room.players.get(loserId);
        if(winner) {
          room.bumpStat?.(winner,winKey);
          if(plan.reason==="knockout")winner.kills=(winner.kills??0)+1;
        }
        if(loser)room.bumpStat?.(loser,loseKey);
        else await room.store.bumpStats?.(loserId,{[loseKey]:1})?.catch?.(()=>{});
      }
      return true;
    }).finally(()=>{plan.promise=null;});
    plan.promise=work;
    return work;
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
    if (Date.now() > challenge.expiresAt) {
      await settle(challenge,null,"expired");
      return fail(player,"That challenge is gone.");
    }
    if (!sameActors(challenge) || challenge.actors[player.id]!==player) {
      await settle(challenge,null,"opponent_left");
      return fail(player,"Your opponent left.");
    }
    challenge.state="accepting";
    return startFunding(challenge,player,"accept");
  }

  async function handleAction(playerId, msg) {
    const from = room.players.get(playerId);
    if (stopping || !from || from.pendingRespawn || from.storyFreeze) return { ok: false };
    const action = typeof msg?.action === "string" ? msg.action : "";
    if (action === "respond") {
      if (typeof msg.challengeId !== "string" || typeof msg.accept !== "boolean") {
        return fail(from, "Unknown action.");
      }
      return respondChallenge(from, msg.challengeId, msg.accept);
    }
    if (action === "cancel") {
      const challenge = challengeOf(playerId);
      if (challenge?.state === "pending" && challenge.fromId === playerId) {
        await settle(challenge, null, "cancelled");
        return { ok: true };
      }
      return fail(from, "Nothing to cancel.");
    }
    const to = typeof msg?.targetId === "string" ? room.players.get(msg.targetId) : null;
    if (!to || to.id === from.id) return fail(from, "That player isn't here.");
    // Give cash disabled (Thiago, 2026-12-20): no reason for it.
    // if (action === "give") return giveMoney(from, to, msg.amount);
    if (action === "challenge") return createChallenge(from, to, typeof msg.kind === "string" ? msg.kind : "", msg.stake);
    return fail(from, "Unknown action.");
  }

  /** Active duel opponent for combat targeting, or null. */
  function duelOpponent(player) {
    const challenge = challengeOf(player.id);
    if (!challenge || challenge.kind !== "duel" || challenge.state !== "active" ||
        challenge.actors[player.id]!==player) return null;
    const otherId = challenge.fromId === player.id ? challenge.toId : challenge.fromId;
    const other=room.players.get(otherId);
    return other===challenge.actors[otherId] ? other : null;
  }

  async function onDuelKill(winner, loser) {
    const challenge = challengeOf(winner.id);
    if (!challenge || challenge.kind !== "duel" || challenge.state !== "active") return;
    loser.law.hp = 100;
    const spawn = getRandomRoadsideSpawn(Math.random, room.map);
    room.respawn(loser, spawn);
    await settle(challenge, winner.id, "knockout");
  }

  /** Per-tick: expire invites, race finish, timeouts. */
  function step() {
    const now = Date.now();
    for (const challenge of [...challenges.values()]) {
      if(challenge.funding){
        if(!challenge.funding.promise && now>=challenge.funding.retryAt)void advanceFunding(challenge);
        continue;
      }
      if(challenge.settlement){
        if(!challenge.settlement.promise && now>=challenge.settlement.retryAt)void advanceSettlement(challenge);
        continue;
      }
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
    const challenge=challengeOf(playerId);
    if(!challenge)return Promise.resolve();
    if(challenge.funding){
      challenge.left=true;
      return advanceFunding(challenge);
    }
    if(challenge.settlement)return advanceSettlement(challenge);
    if(challenge.state==="active"){
      return settle(challenge,challenge.fromId===playerId?challenge.toId:challenge.fromId,"opponent_left");
    }
    return settle(challenge,null,"opponent_left");
  }

  async function stop() {
    stopping=true;
    // Normal room shutdown is a draw/refund. Keep retryable records in
    // memory during transient failures; durable crash recovery is separate.
    await Promise.allSettled([...challenges.values()].map(async c=>{
      if(c.funding){c.left=true;await advanceFunding(c);}
      if(challenges.has(c.id)&&!c.funding)await settle(c,null,"cancelled");
    }));
  }

  return {handleAction,duelOpponent,onDuelKill,step,onPlayerLeave,stop,
    hasPendingWork:()=>challenges.size>0,challenges};

}
