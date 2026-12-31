import { INTERIOR_TYPES, interiorRoom, interiorColliders } from "./interiors.js";
import { withHairLook, withOutfitLook, canWearPlayerLook } from "./player-look.js";
import { isValidMesh, normalizePlayerMesh } from "../data/player-meshes.js";
import {HOME_FRIDGE_ACTION} from "./home-storage.js";
import {HOME_SEAT_ACTION} from "./home-seats.js";
import {HOME_TV_ACTION,setHomeTelevision} from "./home-tv.js";
import {interactHomeSeat} from "./home-seat-service.js";
import {interactHomeFridge} from "./home-storage-service.js";
import {COMPANION_WARDROBE_ACTION,interactCompanionWardrobe} from "./companion-wardrobe.js";
import { WARDROBE_ACTION, WARDROBE_DEFAULT_LOOK, wardrobeAt } from "./home-wardrobe.js";
import { BAR_LAYOUTS } from "./bar-layouts.js";
import { interiorCast, guestLines, canTalk, residentColliders } from "./interior-life.js";
import { playerLoadout, grantWeapon, WEAPONS_BY_ID } from "./weapons.js";
import { residentialGarageCarCollider } from "./residential-garage-vehicles.js";
import { stepPlayerOnFoot, canPlayerMoveTo, DEFAULT_PLAYER_SPEC } from "./player-physics.js";
import { interiorFloorHeight,pointInsideFloorOutline } from "./interior-floor-profile.js";
import { NET_DEFAULTS } from "./protocol.js";

export const MAKE_IT_RAIN_ACTION = "make_it_rain";
export const MAKE_IT_RAIN_COST = 5;
export const MAKE_IT_RAIN_COMBO_WINDOW_MS = 2400;

export const MAKE_IT_RAIN_TIERS = Object.freeze([
  Object.freeze({ minCombo: 1, multiplier: 1, label: "WARMING UP", cost: 5, color: "#5ef083" }),
  Object.freeze({ minCombo: 3, multiplier: 2, label: "BIG SPENDER", cost: 10, color: "#56f0fc" }),
  Object.freeze({ minCombo: 6, multiplier: 5, label: "VIP", cost: 25, color: "#ff52a8" }),
  Object.freeze({ minCombo: 10, multiplier: 10, label: "HIGH ROLLER", cost: 50, color: "#ffd166" }),
]);

export function makeItRainTier(combo = 1) {
  let active = MAKE_IT_RAIN_TIERS[0];
  for (const tier of MAKE_IT_RAIN_TIERS) {
    if (combo >= tier.minCombo) active = tier;
  }
  return active;
}

function isBarVenue(type) {
  return type === "bar" || Object.hasOwn(BAR_LAYOUTS, type);
}

export function createVisit(type, doorId, { viaGarage = false, garageParkedVehicles = [], night = false } = {}) {
  const enteredAt = Date.now();
  const cast = interiorCast(type,{night});
  const room = interiorRoom(type);
  const spawn = viaGarage && room.garageSpawn ? room.garageSpawn : room.spawn;
  return {
    type, doorId, enteredAt, visitId:crypto.randomUUID(), cast,
    position:{...spawn, vx:0, vz:0, animPhase:0},
    obstacles:[...interiorColliders(type), ...residentColliders(cast), ...garageParkedVehicles.map(residentialGarageCarCollider)],
    garageParkedVehicles, conversations:new Map(),
    credit:.2, lastMove:enteredAt, busy:false, hostSeat:null,
  };
}

// Recreate a fresh visit and only restore a saved pose still on that room's
// current floor and clear of its furniture. Never reuse old visit IDs.
export function restoreInteriorPosition(visit, saved) {
  if (![saved?.x, saved?.z, saved?.heading, saved?.elevY].every(Number.isFinite)) return false;
  const room = interiorRoom(visit.type);
  const floor = { minX: (room.centerX ?? 0) - room.width / 2,
    maxX: (room.centerX ?? 0) + room.width / 2,
    minZ: (room.centerZ ?? 0) - room.depth / 2,
    maxZ: (room.centerZ ?? 0) + room.depth / 2 };
  const inFloor = (x,z) => [floor,...(room.floorExtensions ?? [])].some(r =>
    x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
  const { radius, boundsMargin } = DEFAULT_PLAYER_SPEC;
  const legal = (x,z) => {
    if (!inFloor(x,z) || !pointInsideFloorOutline(room.floorOutline,x,z) ||
          !canPlayerMoveTo(x,z,visit.obstacles,[], radius,boundsMargin,
          {interior:true,elevY:saved.elevY})) return null;
    const pose = {...visit.position,x,z,heading:saved.heading,elevY:saved.elevY,vx:0,vz:0};
    stepPlayerOnFoot(pose,{},1/60,{interior:true,colliders:visit.obstacles,floorProfile:room.floorProfile});
    const expected = room.floorProfile ? interiorFloorHeight(room.floorProfile,x,z) : saved.elevY;
    return Math.abs(pose.elevY-expected) <= .38 ? pose : null;
  };
  const exact = legal(saved.x,saved.z);
  if (exact) { visit.position = exact; return true; }
  // A moved cabinet or a newly parked car may occupy the previous spot.
  // Prefer the nearest clear spot on the same floor over the entrance.
  for(let distance=.15;distance<=1.5;distance+=.15)
    for(let i=0;i<16;i++){
      const angle=i*Math.PI/8;
      const pose=legal(saved.x+Math.cos(angle)*distance,saved.z+Math.sin(angle)*distance);
      if(pose){visit.position=pose;return true;}
    }
  return false;
}

// Same substeps as UserPlayer.update. Only inputs cross the wire, never
// trusted coordinates. Accumulated movement time is capped after a pause.
export function moveInside(visit, {visitId, steps}, now = Date.now()) {
  if (!visit || visitId !== visit.visitId || !Array.isArray(steps) || steps.length > 48) return false;
  let total = 0;
  for (const step of steps) {
    if (!Array.isArray(step) || (step.length !== 3 && step.length !== 5)) return false;
    const [dt,azimuth,keys,moveX,moveY] = step;
    if (step.length === 5 && (!Number.isFinite(moveX) || Math.abs(moveX) > 1 ||
        !Number.isFinite(moveY) || Math.abs(moveY) > 1)) return false;
    if (!Number.isFinite(dt) || dt <= 0 || dt > NET_DEFAULTS.MAX_CATCHUP_SECONDS ||
        !Number.isFinite(azimuth) || !Number.isInteger(keys) || keys < 0 || keys > 31) return false;
    total += dt;
  }
  const available = Math.min(1,visit.credit + Math.max(0,now-visit.lastMove)/1000);
  if (total > available + 1e-6) return false;
  visit.credit = available-total;
  visit.lastMove = now;
  const tick = 1/NET_DEFAULTS.TICK_RATE;
  const floorProfile=interiorRoom(visit.type)?.floorProfile;
  for (const [dt,azimuth,keys,moveX,moveY] of steps) {
    const input = {up:keys&1, down:keys&2, left:keys&4, right:keys&8, sprint:keys&16, moveX, moveY};
    const opts = {interior:true, colliders:visit.obstacles, azimuth, floorProfile};
    if(moveX === undefined ? keys&15 : moveX || moveY){visit.lastWalkInput=now;visit.hostSeat=null;}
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
  if (visit.propertyAccess === "tour" && message.action !== "talk") return fail("PROPERTY_TOUR_READ_ONLY");
  const {actorId, action, txId} = message;
  if(action===HOME_FRIDGE_ACTION)return interactHomeFridge(store,player,visit,message);
  if(action===HOME_SEAT_ACTION)return interactHomeSeat(player,visit,message);
  if(action===HOME_TV_ACTION)return setHomeTelevision(player,visit,message);
  if(action===COMPANION_WARDROBE_ACTION)return interactCompanionWardrobe(store,player,visit,message);
  if (action === WARDROBE_ACTION) {
    if (!wardrobeAt(visit.type, visit.position)) return fail("TOO_FAR");
    const now = Date.now();
    if (visit.busy || now - (player.lastTransactAt || 0) < 400) return fail("RATE_LIMITED");
    if (typeof txId !== "string" || !txId || txId.length > 64) return fail("INVALID_TRANSACTION");
    const previous = normalizePlayerMesh(player.playerMesh) || WARDROBE_DEFAULT_LOOK;
    // Setup's full look (including body, skin and hair) uses the same
    // playable preset allowlist as /me/setup. Keep legacy outfit requests
    // compatible without accepting arbitrary identity/preset changes.
    const nextLook = Object.hasOwn(message,"playerMesh")
      ? (typeof message.playerMesh==="string" && message.playerMesh.length<=200 && isValidMesh(message.playerMesh) ? normalizePlayerMesh(message.playerMesh) : null)
      : (message.outfit ? withOutfitLook(previous,message.outfit) : null);
    if (!nextLook || typeof store.setPlayerMesh !== "function") return fail("INVALID_TRANSACTION");
    visit.busy = true;
    player.lastTransactAt = now;
    try {
      // A free outfit uses the existing profile store, not the cash ledger.
      // Retrying a settled receipt must not revert a later wardrobe choice.
      visit.outfitReceipts ??= new Set();
      if (visit.outfitReceipts.has(txId)) return {ok:true,playerMesh:previous,idempotentReplay:true,line:"Outfit changed"};
      if(!await canWearPlayerLook(store,player.id,nextLook))return fail("OUTFIT_NOT_OWNED");
      await store.setPlayerMesh(player.id,nextLook);
      player.playerMesh = nextLook;
      visit.outfitReceipts.add(txId);
      if (visit.outfitReceipts.size > 64) visit.outfitReceipts.delete(visit.outfitReceipts.values().next().value);
      return {ok:true,playerMesh:nextLook,line:"Outfit changed"};
    } catch (error) {
      console.warn("Wardrobe save failed", error);
      return fail("TX_FAILED");
    } finally {
      visit.busy = false;
    }
  }
  if (action === MAKE_IT_RAIN_ACTION) {
    if (!isBarVenue(visit.type)) return fail("UNKNOWN_TRANSACTION");
    const now = Date.now();
    if (visit.busy || now - (player.lastTransactAt || 0) < 280) return fail("RATE_LIMITED");
    if (typeof txId !== "string" || !txId || txId.length > 64) return fail("INVALID_TRANSACTION");
    const prevCombo = visit.rainCombo;
    const isStreak = prevCombo && (now - prevCombo.lastAt) <= MAKE_IT_RAIN_COMBO_WINDOW_MS;
    const nextCombo = isStreak ? prevCombo.count + 1 : 1;
    const tier = makeItRainTier(nextCombo);
    player.lastTransactAt = now;
    visit.busy = true;
    try {
      const receipt = await store.applyEconomyTx({
        playerId: player.id,
        idempotencyKey: "interior:" + player.id + ":" + txId,
        reason: "interior_" + visit.type + "_make_it_rain",
        deltaMoney: -tier.cost,
        includeReceipt: true,
        meta: { doorId: visit.doorId, combo: nextCombo, multiplier: tier.multiplier, tier: tier.label,
          tierColor: tier.color, comboWindowMs: MAKE_IT_RAIN_COMBO_WINDOW_MS, visitId: visit.visitId, at: now },
      });
      if (!receipt.ok) {
        return {
          ok: false,
          code: receipt.error || "TX_FAILED",
          cost: tier.cost,
          multiplier: tier.multiplier,
          tierLabel: tier.label,
        };
      }
      player.money = receipt.money;
      if (receipt.idempotentReplay) {
        const original = receipt.details?.meta;
        const cost = -receipt.details?.deltaMoney;
        if (!original || !Number.isSafeInteger(original.combo) || original.combo < 1 ||
            !Number.isSafeInteger(cost) || cost <= 0) {
          // Unknown old metadata: never invent a different price or combo.
          return { ok: true, idempotentReplay: true };
        }
        const originalTier = makeItRainTier(original.combo);
        // Recover the authoritative combo if the commit succeeded but the
        // original call failed before updating this same visit. Never
        // overwrite a newer combo or restart the old window.
        if (original.visitId === visit.visitId && Number.isFinite(original.at) &&
            (!visit.rainCombo || original.at > visit.rainCombo.lastAt)) {
          visit.rainCombo = { count: original.combo, lastAt: original.at };
        }
        return {
          ok: true, cost, combo: original.combo,
          multiplier: original.multiplier ?? originalTier.multiplier,
          tierLabel: original.tier ?? originalTier.label,
          tierColor: original.tierColor ?? originalTier.color,
          comboWindowMs: original.comboWindowMs ?? MAKE_IT_RAIN_COMBO_WINDOW_MS,
          idempotentReplay: true,
        };
      }
      visit.rainCombo = { count: nextCombo, lastAt: now };
      return {
        ok: true,
        cost: tier.cost,
        combo: nextCombo,
        multiplier: tier.multiplier,
        tierLabel: tier.label,
        tierColor: tier.color,
        comboWindowMs: MAKE_IT_RAIN_COMBO_WINDOW_MS,
        idempotentReplay: false,
      };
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
    if (actor.companion) return fail("UNKNOWN_TRANSACTION");
    const [line, ...remaining] = actor.vendor ? [actor.greeting] : guestLines(visit.type,actor,count);
    return {ok:true, actorId:actor.id, line, remaining};
  }
  if (typeof txId !== "string" || !txId || txId.length>64) return fail("INVALID_TRANSACTION");
  const def = catalog[action];
  player.loadout ??= playerLoadout();
  const blocked = blockedPurchase(def,player);
  if (blocked) return fail(blocked);
  const nextLook = def.look
    ? withHairLook(player.playerMesh, { hair: message.hair, hairColor: message.hairColor })
    : null;
  if (def.look && !nextLook) return fail("INVALID_TRANSACTION");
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
