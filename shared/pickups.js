import { STREET_CASH_COOLDOWN_MS } from "./economy-balance.js";
// Event-driven world pickups (system #6).
//
// Performance contract: no per-tick polling, no broadcasts. The client
// renders nearby pickups, detects proximity locally and sends one claim;
// the server validates distance/respawn/not-full and replies. Taken notices
// go only to players inside the interest radius.
//
// Spawns derive from building anchors (shared/island-layout.js) with
// deterministic IDs, so editor move/delete moves/removes pickups and both
// peers derive the identical set from the same map.

import { backPointForAnchor, doorPointForAnchor, interiorTypeForAnchor } from "./interiors.js";

export const CASH_PICKUP_RANGE = Object.freeze({ min:50, max:100, step:10 });

export const PICKUP_CLAIM_RADIUS = 1.9;
export const PICKUP_CLAIM_TOLERANCE = 0.7;
export const POLICE_SIDEARM_DROP = Object.freeze({
  type: "sidearm_drop", weaponId: "pistol", amount: 6, color: 0xf2c144,
  chance: 0.35, lifetimeSec: 30, cooldownSec: 35, cooldownRadius: 14, roomLimit: 12,
});

export const PICKUP_TYPES = Object.freeze({
  health: Object.freeze({ label: "Health", amount: 50, respawnMs: 60_000, color: 0xe03c3c }),
  armor: Object.freeze({ label: "Armor", amount: 50, respawnMs: 90_000, color: 0x4da3ff }),
  ammo: Object.freeze({ label: "Ammo", amount: 0, respawnMs: 120_000, color: 0xf2c144 }),
  weapon: Object.freeze({ label: "9mm Pistol", amount: 12, respawnMs: 120_000, color: 0xf2c144 }),
  money: Object.freeze({ label: "Cash", amount: 0, respawnMs: STREET_CASH_COOLDOWN_MS, color: 0x54d17a }),
});

// Caps keep dense maps from flooding the world; selection is deterministic
// (sorted by anchor id), so client and server always agree.
const PICKUP_CAPS = Object.freeze({ health: 2, armor: 1, ammo: 2, weapon: 1, money: 4 });

// Keep only one bonus per location and never stack bonuses from nearby lots.
const MIN_BONUS_SPACING = 9;
function overlapsBonus(point, placed) {
  return placed.some(other => other.anchorId === point.anchorId ||
    Math.hypot(other.x - point.x, other.z - point.z) < MIN_BONUS_SPACING);
}

const AMMO_WEAPONS = Object.freeze([
  Object.freeze({ weaponId: "pistol", amount: 36 }),
  Object.freeze({ weaponId: "smg", amount: 90 }),
  Object.freeze({ weaponId: "shotgun", amount: 18 }),
  Object.freeze({ weaponId: "rifle", amount: 60 }),
]);

export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function isHospital(anchor) {
  return anchor.presetKey === "hospital" || String(anchor.signText || "").toUpperCase() === "HOSPITAL";
}
function isPolice(anchor) {
  return anchor.presetKey === "policeStation" || String(anchor.signText || "").toUpperCase() === "POLICE";
}
function isMarina(anchor) {
  return (
    anchor.presetKey === "redban" ||
    anchor.category === "marina" ||
    ["MARINA", "BOATS", "REDBAN"].includes(String(anchor.signText || "").toUpperCase())
  );
}
function isCommercial(anchor) {
  return anchor.category === "commercial" || anchor.category === "shops" || anchor.archetype === "commercialHall";
}
function isResidential(anchor) {
  return ["family", "stilt", "trailer", "rich"].includes(anchor.category) ||
    ["bungalow", "porchCottage", "stiltHouse", "mobileHome", "trailerHome", "mansion"].includes(anchor.archetype);
}

/**
 * Derive the pickup set for a map's building anchors.
 * Returns [{ id, type, anchorId, x, z, amount, weaponId? }].
 */
export function derivePickups(buildingAnchors = []) {
  const byType = { health: [], armor: [], ammo: [], weapon: [], money: [] };
  const anchors = [...buildingAnchors].sort((a, b) => String(a.id).localeCompare(String(b.id)));

  for (const anchor of anchors) {
    if (isHospital(anchor)) {
      const p = doorPointForAnchor(anchor, 1.6);
      byType.health.push({ anchor, ...p });
    } else if (interiorTypeForAnchor(anchor) === "diner") {
      // Beside the diner door, not on the enter ring.
      const p = doorPointForAnchor(anchor, 1.0);
      const rightX = Math.cos(anchor.rotY || 0);
      const rightZ = -Math.sin(anchor.rotY || 0);
      byType.health.push({ anchor, x: p.x + rightX * 2.6, z: p.z + rightZ * 2.6 });
    }
    if (isPolice(anchor)) {
      const p = doorPointForAnchor(anchor, 1.6);
      byType.armor.push({ anchor, ...p });
      byType.weapon.push({ anchor, ...backPointForAnchor(anchor, 1.6) });
    }
    if (isMarina(anchor) || isCommercial(anchor)) {
      byType.ammo.push({ anchor, ...backPointForAnchor(anchor, 1.4) });
      byType.weapon.push({ anchor, ...backPointForAnchor(anchor, 1.5, -(anchor.radiusX || 3) * 0.45) });
    }
    if (isResidential(anchor) || isCommercial(anchor)) {
      byType.money.push({ anchor, ...backPointForAnchor(anchor, 1.4, (anchor.radiusX || 3) * 0.55) });
    }
  }

  const pickups = [];
  for (const [type, spots] of Object.entries(byType)) {
    let count = 0;
    for (const spot of spots) {
      if (count >= PICKUP_CAPS[type]) break;
      const id = `pickup:${spot.anchor.id}:${type}`;
      const pickup = {
        id,
        type,
        anchorId: spot.anchor.id,
        x: Math.round(spot.x * 100) / 100,
        z: Math.round(spot.z * 100) / 100,
        amount: PICKUP_TYPES[type].amount,
      };
      if (overlapsBonus(pickup, pickups)) continue;
      if (type === "ammo") {
        const choice = AMMO_WEAPONS[hashString(id) % AMMO_WEAPONS.length];
        pickup.weaponId = choice.weaponId;
        pickup.amount = choice.amount;
      } else if (type === "weapon") {
        pickup.weaponId = "pistol";
        pickup.amount = PICKUP_TYPES.weapon.amount;
      } else if (type === "money") {
        pickup.amount = CASH_PICKUP_RANGE.min + (hashString(id) % (1 + (CASH_PICKUP_RANGE.max - CASH_PICKUP_RANGE.min) / CASH_PICKUP_RANGE.step)) * CASH_PICKUP_RANGE.step;
      }
      pickups.push(pickup);
      count++;
    }
  }
  return pickups;
}

// ---------------------------------------------------------------------------
// Golden flamingo collectibles: up to 6 hidden spots per region, $100 each, milestone
// bonuses, per-player persistence (player_flags). Same event-driven claim
// path as pickups; never respawn for a player who collected one.
// ---------------------------------------------------------------------------

export const COLLECTIBLE_COUNT = 6;
export const COLLECTIBLE_REWARD = 100;
export const COLLECTIBLE_MILESTONES = Object.freeze({ 5: 250, 10: 500, 15: 750, 20: 1000 });

function isWaterTower(anchor) {
  return anchor.presetKey === "key_lento_water_tower" || anchor.archetype === "waterTower";
}
function isTrailer(anchor) {
  return anchor.category === "trailer" || anchor.archetype === "mobileHome" || anchor.archetype === "trailerHome";
}

/**
 * Derive up to COLLECTIBLE_COUNT flamingo spots from building anchors and
 * pier defs. Candidate spots are anchor-relative (backs, corners, pier
 * ends, water-tower base). Collectibles use the same spacing rule as
 * ordinary pickups and can fall below the cap if there is no room.
 * Returns [{ id, anchorId, x, z }].
 */
export function deriveCollectibles(buildingAnchors = [], pierDefs = []) {
  const candidates = [];
  const add = (anchorId, slot, point, priority) => {
    candidates.push({
      id: `collectible:${anchorId}:${slot}`,
      anchorId,
      x: Math.round(point.x * 100) / 100,
      z: Math.round(point.z * 100) / 100,
      priority,
    });
  };

  for (const anchor of buildingAnchors) {
    const rx = anchor.radiusX || 3;
    if (isMarina(anchor)) {
      add(anchor.id, "back-left", backPointForAnchor(anchor, 2.3, -rx * 0.85), 0);
      add(anchor.id, "back-right", backPointForAnchor(anchor, 2.3, rx * 0.85), 0);
    } else if (isWaterTower(anchor)) {
      add(anchor.id, "base", backPointForAnchor(anchor, 1.6), 0);
      add(anchor.id, "base-side", backPointForAnchor(anchor, 0.4, rx + 1.2), 1);
    } else if (isTrailer(anchor)) {
      // Trailers are scenery anchors only (safehouse deferred).
      add(anchor.id, "back", backPointForAnchor(anchor, 1.3), 1);
    } else if (isCommercial(anchor)) {
      add(anchor.id, "back", backPointForAnchor(anchor, 1.5, rx * 0.45), 1);
      add(anchor.id, "back-corner", backPointForAnchor(anchor, 1.2, rx * 0.9), 2);
    } else if (isHospital(anchor) || isPolice(anchor)) {
      add(anchor.id, "back", backPointForAnchor(anchor, 1.4), 2);
    } else if (isResidential(anchor)) {
      add(anchor.id, "back", backPointForAnchor(anchor, 1.3, rx * 0.5), 3);
    }
  }
  for (const pier of pierDefs) {
    const rotY = pier.rotY || 0;
    const endDist = Math.max(0, (pier.length || 10) / 2 - 1.4);
    add(
      pier.id,
      "end",
      {
        x: pier.x + Math.sin(rotY) * endDist,
        z: (pier.zCenter ?? pier.shoreZ ?? 0) + Math.cos(rotY) * endDist,
      },
      1,
    );
  }

  candidates.sort(
    (a, b) => a.priority - b.priority || hashString(a.id) - hashString(b.id),
  );

  const pickups = derivePickups(buildingAnchors);
  const chosen = [];
  for (const cand of candidates) {
    if (chosen.length >= COLLECTIBLE_COUNT) break;
    if (overlapsBonus(cand, pickups) || overlapsBonus(cand, chosen)) continue;
    chosen.push(cand);
  }
  return chosen
    .slice(0, COLLECTIBLE_COUNT)
    .map(({ id, anchorId, x, z }) => ({ id, anchorId, x, z }));
}
