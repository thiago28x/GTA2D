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

export const PICKUP_CLAIM_RADIUS = 1.9;
export const PICKUP_CLAIM_TOLERANCE = 0.7;

export const PICKUP_TYPES = Object.freeze({
  health: Object.freeze({ label: "Health", amount: 50, respawnMs: 60_000, color: 0xe03c3c }),
  armor: Object.freeze({ label: "Armor", amount: 50, respawnMs: 90_000, color: 0x4da3ff }),
  ammo: Object.freeze({ label: "Ammo", amount: 0, respawnMs: 120_000, color: 0xf2c144 }),
  money: Object.freeze({ label: "Cash", amount: 0, respawnMs: 180_000, color: 0x54d17a }),
});

// Caps keep dense maps from flooding the world; selection is deterministic
// (sorted by anchor id), so client and server always agree.
const PICKUP_CAPS = Object.freeze({ health: 6, armor: 4, ammo: 8, money: 12 });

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
  const byType = { health: [], armor: [], ammo: [], money: [] };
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
    }
    if (isMarina(anchor) || isCommercial(anchor)) {
      byType.ammo.push({ anchor, ...backPointForAnchor(anchor, 1.4) });
    }
    if (isResidential(anchor) || isCommercial(anchor)) {
      byType.money.push({ anchor, ...backPointForAnchor(anchor, 1.4, (anchor.radiusX || 3) * 0.55) });
    }
  }

  const pickups = [];
  for (const [type, spots] of Object.entries(byType)) {
    for (const spot of spots.slice(0, PICKUP_CAPS[type])) {
      const id = `pickup:${spot.anchor.id}:${type}`;
      const pickup = {
        id,
        type,
        anchorId: spot.anchor.id,
        x: Math.round(spot.x * 100) / 100,
        z: Math.round(spot.z * 100) / 100,
        amount: PICKUP_TYPES[type].amount,
      };
      if (type === "ammo") {
        const choice = AMMO_WEAPONS[hashString(id) % AMMO_WEAPONS.length];
        pickup.weaponId = choice.weaponId;
        pickup.amount = choice.amount;
      } else if (type === "money") {
        pickup.amount = 50 + (hashString(id) % 6) * 10; // $50-$100
      }
      pickups.push(pickup);
    }
  }
  return pickups;
}
