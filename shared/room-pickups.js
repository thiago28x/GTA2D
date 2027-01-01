import { handleCollectingClaim } from "./room-collecting-pickups.js";
import { isPiratePickup } from "./pirate-authoring.js";
import { PLAYER_MODE, S2C, encodeMessage } from "./protocol.js";
import { grantWeapon, playerLoadout, WEAPONS_BY_ID } from "./weapons.js";
import { PICKUP_CLAIM_RADIUS, PICKUP_CLAIM_TOLERANCE, PICKUP_TYPES, POLICE_SIDEARM_DROP } from "./pickups.js";

/**
 * Event-driven pickup claim: the client detects proximity and claims once;
 * the server validates space/distance/respawn/not-full and grants.
 * No tick polling, taken notice only inside the interest radius.
 */
export async function handlePickupClaim(room, playerId, pickupId) {
  const player = room.players.get(playerId);
  const id = typeof pickupId === "string" ? pickupId : "";
  if(isPiratePickup(id))return room.pirates?.claim(player,id)??{ok:false,code:"UNAVAILABLE"};
  if (id.startsWith("fruit:") || id.startsWith("beach:") || id.startsWith("wildfind:")) return handleCollectingClaim(room, player, id);
  if (id.startsWith("collectible:")) {
    return handleCollectibleClaim(room, player, id);
  }
  const sidearmDrop = room.police.sidearmDrops.get(id);
  const pickup = sidearmDrop || room.pickupsById.get(id);
  const reply = (result) => {
    try {
      player?.sendFn(encodeMessage({
        type: S2C.PICKUP_RESULT,
        pickupId: pickup?.id ?? id,
        ok: Boolean(result.ok),
        code: result.code || null,
        pickupType: pickup?.type ?? null,
        amount: result.amount ?? pickup?.amount ?? 0,
        weaponId: pickup?.weaponId ?? null,
        reserve: result.reserve ?? null,
        ...(result.ok && (sidearmDrop || pickup?.type === "weapon")
          ? { mag: result.mag ?? null, grantedWeapon: result.grantedWeapon }
          : {}),
        respawnAt: result.respawnAt ?? null,
        money: player?.money,
        hp: player?.law.hp,
        armor: player?.armor,
        reserves: result.reserves ?? null,
        playerMesh: result.playerMesh ?? null,
      }));
    } catch {}
    return result;
  };
  if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
  if (!pickup) return reply({ ok: false, code: "UNKNOWN_PICKUP" });
  const now = Date.now();
  if (player.pickupPending || now - (player.lastPickupClaimAt || 0) < 150) return reply({ ok: false, code: "RATE_LIMITED" });
  player.lastPickupClaimAt = now;
  if (player.interior) return reply({ ok: false, code: "IN_INTERIOR" });
  if (player.pendingRespawn || player.storyFreeze) return reply({ok:false,code:"UNAVAILABLE"});
  if (player.mode !== PLAYER_MODE.ON_FOOT || player.vehicleId != null) {
    return reply({ ok: false, code: "NOT_ON_FOOT" });
  }
  const dist = Math.hypot(player.x - pickup.x, player.z - pickup.z);
  if (dist > PICKUP_CLAIM_RADIUS + PICKUP_CLAIM_TOLERANCE) return reply({ ok: false, code: "TOO_FAR" });
  if (sidearmDrop) {
    if (sidearmDrop.expiresTick <= room.tickCount) return reply({ ok: false, code: "EXPIRED" });
    if (!room.police.visible(player, pickup)) {
      return reply({ ok: false, code: "UNAVAILABLE" });
    }

    const loadout = (player.loadout ??= playerLoadout());
    const weaponId = POLICE_SIDEARM_DROP.weaponId;
    const weapon = WEAPONS_BY_ID[weaponId];
    const current = loadout.weapons[weaponId];
    const amount = current ? Math.min(pickup.amount, weapon.reserveMax - current.reserve) : pickup.amount;
    if (amount <= 0) return reply({ ok: false, code: "FULL_AMMO" });

    // Consume synchronously before granting, so two overlapping players
    // cannot both receive this temporary drop. No timed respawn or DB grant.
    room.police.sidearmDrops.delete(id);
    if (current) {
      current.reserve += amount;
      return reply({ ok: true, amount, reserve: current.reserve, grantedWeapon: false });
    }
    grantWeapon(loadout, weaponId);
    const granted = loadout.weapons[weaponId];
    granted.mag = Math.min(amount, weapon.magSize);
    granted.reserve = 0;
    return reply({ ok: true, amount, mag: granted.mag, reserve: 0, grantedWeapon: true });
  }

  const previousState = room.pickupState.get(pickup.id);
  const state = previousState || { respawnAt: 0, epoch: 0 };
  if (state.pending) return reply({ok:false,code:"RATE_LIMITED"});
  if (state.respawnAt > now) return reply({ ok: false, code: "RESPAWNING", respawnAt: state.respawnAt });

  let reserve = null;
  let mag = null;
  let grantedWeapon = false;
  if (pickup.type === "health" && player.law.hp >= 100) return reply({ ok: false, code: "FULL_HP" });
  if (pickup.type === "armor" && player.armor >= 100) return reply({ ok: false, code: "FULL_ARMOR" });
  if (pickup.type === "ammo") {
    const loadout = (player.loadout ??= playerLoadout());
    const weaponState = loadout.weapons[pickup.weaponId];
    const reserveMax = WEAPONS_BY_ID[pickup.weaponId]?.reserveMax ?? Infinity;
    if (!weaponState) return reply({ok:false,code:"NEED_WEAPON"});
    if (weaponState.reserve >= reserveMax) return reply({ ok: false, code: "FULL_AMMO" });
  }
  if (pickup.type === "weapon") {
    const loadout = (player.loadout ??= playerLoadout());
    const weapon = WEAPONS_BY_ID[pickup.weaponId];
    const weaponState = loadout.weapons[pickup.weaponId];
    if (weaponState && weaponState.reserve >= (weapon?.reserveMax ?? Infinity)) {
      return reply({ ok: false, code: "FULL_AMMO" });
    }
  }

  if (pickup.type === "money") {
    // A room pickup is shared, while the database serializes balances per
    // player. Reserve before the first await so two different players
    // cannot each collect the same visible cash spawn.
    const claim = { ...state, pending:true };
    room.pickupState.set(pickup.id,claim);
    let committed = false;
    try {
      const tx = await room.store.applyEconomyTx({
        playerId: player.id,
        idempotencyKey: `pickup:${crypto.randomUUID()}:${player.id}`,
        deltaMoney: pickup.amount,
        reason: "pickup_money",
        meta: { pickupId: pickup.id, regionId: room.regionId ?? room.map?.regionId ?? "vice-key-1" },
      });
      if (!tx.ok) return reply({ ok: false, code: tx.error || "TX_FAILED", respawnAt: tx.respawnAt });
      player.money = tx.money;
      committed = true;
    } catch (error) {
      console.warn("[pickup] Cash grant failed",error?.message);
      return reply({ok:false,code:"TX_FAILED"});
    } finally {
      if (!committed && room.pickupState.get(pickup.id) === claim) {
        if (previousState) room.pickupState.set(pickup.id,previousState);
        else room.pickupState.delete(pickup.id);
      }
    }
  } else if (pickup.type === "health") {
    player.law.hp = Math.min(100, player.law.hp + pickup.amount);
  } else if (pickup.type === "armor") {
    // Stored + synced now; damage absorption lands with #5 health.
    player.armor = Math.min(100, player.armor + pickup.amount);
  } else if (pickup.type === "ammo") {
    const weaponState = player.loadout.weapons[pickup.weaponId];
    const reserveMax = WEAPONS_BY_ID[pickup.weaponId]?.reserveMax ?? Infinity;
    weaponState.reserve = Math.min(reserveMax, weaponState.reserve + pickup.amount);
    reserve = weaponState.reserve;
  } else if (pickup.type === "weapon") {
    const loadout = (player.loadout ??= playerLoadout());
    const weapon = WEAPONS_BY_ID[pickup.weaponId];
    const current = loadout.weapons[pickup.weaponId];
    if (current) {
      current.reserve = Math.min(weapon.reserveMax, current.reserve + pickup.amount);
      reserve = current.reserve;
    } else {
      grantWeapon(loadout, pickup.weaponId);
      const granted = loadout.weapons[pickup.weaponId];
      granted.mag = Math.min(pickup.amount, weapon.magSize);
      granted.reserve = Math.max(0, pickup.amount - granted.mag);
      mag = granted.mag;
      reserve = granted.reserve;
      grantedWeapon = true;
    }
  }

  room.bumpStat(player, "pickupsCollected");
  const respawnAt = Date.now() + PICKUP_TYPES[pickup.type].respawnMs;
  room.pickupState.set(pickup.id, { respawnAt, epoch: state.epoch + 1 });

  // Taken notice: interest radius only, never a broadcast.
  const nearbyIds = room.grid.queryRadius(pickup.x, pickup.z, room.interestRadius);
  for (const id of nearbyIds) {
    if (id === playerId) continue;
    const other = room.players.get(id);
    if (!other || other.interior) continue;
    try {
      other.sendFn(encodeMessage({ type: S2C.PICKUP_TAKEN, pickupId: pickup.id, respawnAt }));
    } catch {}
  }
  return reply({ ok: true, respawnAt, reserve, mag, grantedWeapon });
}

async function handleCollectibleClaim(room, player, collectibleId) {
  const item = room.collectiblesById.get(collectibleId);
  const reply = (result) => {
    try {
      player?.sendFn(encodeMessage({
        type: S2C.PICKUP_RESULT,
        pickupId: collectibleId,
        ok: Boolean(result.ok),
        code: result.code || null,
        pickupType: "flamingo",
        amount: result.amount ?? 0,
        collected: player ? player.collected.size : 0,
        collectibleTotal: room.collectibles.length,
        money: player?.money,
        hp: player?.law.hp,
        armor: player?.armor,
        reserves: result.reserves ?? null,
        playerMesh: result.playerMesh ?? null,
      }));
    } catch {}
    return result;
  };
  if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
  if (!item) return reply({ ok: false, code: "UNKNOWN_PICKUP" });
  const now = Date.now();
  if (player.pickupPending || now - (player.lastPickupClaimAt || 0) < 150) return reply({ ok: false, code: "RATE_LIMITED" });
  player.lastPickupClaimAt = now;
  if (player.interior) return reply({ ok: false, code: "IN_INTERIOR" });
  if (player.pendingRespawn || player.storyFreeze) return reply({ok:false,code:"UNAVAILABLE"});
  if (player.mode !== PLAYER_MODE.ON_FOOT || player.vehicleId != null) {
    return reply({ ok: false, code: "NOT_ON_FOOT" });
  }
  if (player.collected.has(item.id)) return reply({ ok: false, code: "ALREADY_COLLECTED" });
  const dist = Math.hypot(player.x - item.x, player.z - item.z);
  if (dist > PICKUP_CLAIM_RADIUS + PICKUP_CLAIM_TOLERANCE) return reply({ ok: false, code: "TOO_FAR" });

  try {
    // The store owns one atomic flag, milestone, cash and receipt update.
    // Never hide/award a permanent collectible before that commit.
    const claim = await room.store.claimCollectible?.(player.id,item.id);
    if (!claim?.ok) return reply({ok:false,code:claim?.error||"TX_FAILED"});
    player.collected.add(item.id);
    player.money=claim.money;
    if (claim.alreadySet) return reply({ok:false,code:"ALREADY_COLLECTED"});
    return reply({ok:true,amount:claim.amount});
  } catch (error) {
    console.warn("[pickup] Collectible grant failed",error?.message);
    return reply({ok:false,code:"TX_FAILED"});
  }
}
