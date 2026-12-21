import { INTERIOR_TYPES, BARBER_LOOKS, interiorRoom, interiorColliders } from "./interiors.js";
import { BAR_LAYOUTS } from "./bar-layouts.js";
import { interiorCast, guestLines, canTalk, residentColliders } from "./interior-life.js";
import { playerLoadout, grantWeapon, WEAPONS_BY_ID } from "./weapons.js";
import { stepPlayerOnFoot } from "./player-physics.js";
import { NET_DEFAULTS } from "./protocol.js";

export const MAKE_IT_RAIN_ACTION = "make_it_rain";
export const MAKE_IT_RAIN_COST = 5;

function isBarVenue(type) {
  return type === "bar" || Object.hasOwn(BAR_LAYOUTS, type);
}

export function createVisit(type, doorId) {
  const enteredAt = Date.now();
  const cast = interiorCast(type);
  return {
    type, doorId, enteredAt, visitId:crypto.randomUUID(), cast,
    position:{...interiorRoom(type).spawn, vx:0, vz:0, animPhase:0},
    obstacles:[...interiorColliders(type), ...residentColliders(cast)], conversations:new Map(),
    credit:.2, lastMove:enteredAt, busy:false,
  };
}

// Same substeps as UserPlayer.update. Only inputs cross the wire, never
// trusted coordinates. Accumulated movement time is capped after a pause.
export function moveInside(visit, {visitId, steps}, now = Date.now()) {
  if (!visit || visitId !== visit.visitId || !Array.isArray(steps) || steps.length > 48) return false;
  let total = 0;
  for (const step of steps) {
    if (!Array.isArray(step) || step.length !== 3) return false;
    const [dt,azimuth,keys] = step;
    if (!Number.isFinite(dt) || dt <= 0 || dt > NET_DEFAULTS.MAX_CATCHUP_SECONDS ||
        !Number.isFinite(azimuth) || !Number.isInteger(keys) || keys < 0 || keys > 31) return false;
    total += dt;
  }
  const available = Math.min(1,visit.credit + Math.max(0,now-visit.lastMove)/1000);
  if (total > available + 1e-6) return false;
  visit.credit = available-total;
  visit.lastMove = now;
  const tick = 1/NET_DEFAULTS.TICK_RATE;
  for (const [dt,azimuth,keys] of steps) {
    const input = {up:keys&1, down:keys&2, left:keys&4, right:keys&8, sprint:keys&16};
    const opts = {interior:true, colliders:visit.obstacles, azimuth};
    for (let left=dt; left>1e-9; left-=tick) stepPlayerOnFoot(visit.position,input,Math.min(left,tick),opts);
  }
  return true;
}

export function blockedPurchase(def, player) {
  if (def.weaponId && player.loadout.weapons[def.weaponId]) return "ALREADY_OWNED";
  if (def.heal && !def.alwaysServe && player.law.hp >= 100) return "FULL_HP";
  if (def.armor && player.armor >= 100) return "FULL_ARMOR";
  if (def.ammo) {
    const owned = def.ammo.filter(item => player.loadout.weapons[item.weaponId]);
    if (!owned.length) return "NEED_WEAPON";
    if (owned.every(({weaponId}) => player.loadout.weapons[weaponId].reserve >= WEAPONS_BY_ID[weaponId].reserveMax)) return "FULL_AMMO";
  }
  return null;
}

const fail = code => ({ok:false, code});

export async function interactInside(store, player, message) {
  const visit = player.interior;
  if (!visit) return fail("NOT_INSIDE");
  if (message.visitId !== visit.visitId) return fail("STALE_VISIT");
  const {actorId, action, txId} = message;
  if (action === MAKE_IT_RAIN_ACTION) {
    if (!isBarVenue(visit.type)) return fail("UNKNOWN_TRANSACTION");
    const now = Date.now();
    if (visit.busy || now - (player.lastTransactAt || 0) < 350) return fail("RATE_LIMITED");
    if (typeof txId !== "string" || !txId || txId.length > 64) return fail("INVALID_TRANSACTION");
    player.lastTransactAt = now;
    visit.busy = true;
    try {
      const receipt = await store.applyEconomyTx({
        playerId: player.id,
        idempotencyKey: "interior:" + player.id + ":" + txId,
        reason: "interior_" + visit.type + "_make_it_rain",
        deltaMoney: -MAKE_IT_RAIN_COST,
        meta: { doorId: visit.doorId },
      });
      if (!receipt.ok) return fail(receipt.error || "TX_FAILED");
      player.money = receipt.money;
      return { ok: true, cost: MAKE_IT_RAIN_COST, idempotentReplay: Boolean(receipt.idempotentReplay) };
    } catch (error) {
      console.warn("Make it rain checkout failed", error);
      return fail("TX_FAILED");
    } finally {
      visit.busy = false;
    }
  }
  const actor = visit.cast.find(a => a.id === actorId);
  if (!actor) return fail("UNKNOWN_ACTOR");
  const catalog = INTERIOR_TYPES[visit.type].transactions;
  const talking = action === "talk";
  if (!talking && (!actor.vendor || typeof action !== "string" || !Object.hasOwn(catalog, action))) {
    return fail("UNKNOWN_TRANSACTION");
  }
  if (!canTalk(visit.type,actor,visit.position)) return fail("TOO_FAR");
  const now = Date.now();
  if (visit.busy || now - (player.lastTransactAt || 0) < 400) return fail("RATE_LIMITED");
  player.lastTransactAt = now;
  if (talking) {
    const count = visit.conversations.get(actor.id) || 0;
    visit.conversations.set(actor.id,count+1);
    const [line, ...remaining] = actor.vendor ? [actor.greeting] : guestLines(visit.type,actor,count);
    return {ok:true, actorId:actor.id, line, remaining};
  }
  if (typeof txId !== "string" || !txId || txId.length>64) return fail("INVALID_TRANSACTION");
  const def = catalog[action];
  player.loadout ??= playerLoadout();
  const blocked = blockedPurchase(def,player);
  if (blocked) return fail(blocked);
  const nextLook = def.look
    ? BARBER_LOOKS[(BARBER_LOOKS.indexOf(player.playerMesh)+1)%BARBER_LOOKS.length]
    : null;
  visit.busy = true;
  try {
    const receipt = await store.applyEconomyTx({
      playerId:player.id, idempotencyKey:"interior:"+player.id+":"+txId,
      reason:"interior_"+visit.type+"_"+action, deltaMoney:-def.price,
      ...(nextLook ? {playerMesh:nextLook} : {}),
      ...(def.weaponId ? {itemId:"weapon:"+def.weaponId, deltaQty:1, maxQty:1} : {}),
      meta:{doorId:visit.doorId, actorId:actor.id, npcId:actor.npcId},
    });
    if (!receipt.ok) return fail(receipt.error || "TX_FAILED");
    player.money = receipt.money;
    if (receipt.idempotentReplay) return {ok:true,idempotentReplay:true};
    const result = {ok:true,actorId:actor.id, line:"Here you go. "+def.label+"."};
    if (def.heal) {
      player.law.hp = def.heal === "full" ? 100 : Math.min(100, player.law.hp+def.heal);
      result.line = actor.role === "Bartender" ? def.label+" coming right up." : "Enjoy your "+def.label.toLowerCase()+".";
    }
    if (def.armor) player.armor = Math.min(100,player.armor+def.armor);
    if (def.weaponId) {
      grantWeapon(player.loadout,def.weaponId);
      result.weaponId = def.weaponId;
      result.line = def.label+" is yours. Use the wheel outside.";
    }
    if (def.ammo) {
      result.reserves = {};
      for (const {weaponId,amount} of def.ammo) {
        const state = player.loadout.weapons[weaponId];
        if (!state) continue;
        state.reserve = Math.min(WEAPONS_BY_ID[weaponId].reserveMax, state.reserve+amount);
        result.reserves[weaponId] = state.reserve;
      }
    }
    if (nextLook) {
      result.playerMesh = player.playerMesh = nextLook;
      result.line = "Take a look in the mirror. What do you think?";
    }
    return result;
  } catch (error) {
    console.warn("Interior checkout failed", error);
    return fail("TX_FAILED");
  } finally {
    visit.busy = false;
  }
}
