/**
 * Outdoor vending at the little shops (roadside stands & kiosks).
 * Menus and items come from the common catalog; the server validates
 * distance, menu membership and funds before charging.
 */
import { resolveMenu, shopForAnchor } from "./items-catalog.js";
import { blockedPurchase } from "./interior-service.js";
import { withHairLook } from "./player-look.js";
import { playerLoadout, grantWeapon, WEAPONS_BY_ID } from "./weapons.js";

export const SHOP_BUY_RADIUS = 6.5;

const fail = (code) => ({ ok: false, code });

export async function buyAtShop(store, player, anchor, { itemId, txId, hair, hairColor } = {}) {
  const shop = shopForAnchor(anchor);
  if (!shop) return fail("NOT_A_SHOP");
  if (player.interior || player.mode === "vehicle") return fail("NOT_AT_COUNTER");
  const dist = Math.hypot(player.x - anchor.x, player.z - anchor.z);
  if (dist > SHOP_BUY_RADIUS + Math.max(anchor.radiusX || 0, anchor.radiusZ || 0)) {
    return fail("TOO_FAR");
  }
  const menu = resolveMenu(shop.menuId);
  if (typeof itemId !== "string" || !Object.hasOwn(menu, itemId)) return fail("UNKNOWN_ITEM");
  const def = menu[itemId];
  if (!def || !Number.isSafeInteger(def.price) || def.price < 0) return fail("UNKNOWN_ITEM");
  if (typeof txId !== "string" || !txId || txId.length > 64) return fail("INVALID_TRANSACTION");
  const now = Date.now();
  if (now - (player.lastTransactAt || 0) < 400) return fail("RATE_LIMITED");
  player.lastTransactAt = now;
  player.loadout ??= playerLoadout();
  const blocked = blockedPurchase(def, player);
  if (blocked) return fail(blocked);
  const nextLook = def.look
    ? withHairLook(player.playerMesh, { hair, hairColor })
    : null;
  if (def.look && !nextLook) return fail("INVALID_TRANSACTION");
  try {
    const receipt = await store.applyEconomyTx({
      playerId: player.id,
      idempotencyKey: "shop:" + player.id + ":" + txId,
      reason: "shop_" + shop.menuId + "_" + itemId,
      deltaMoney: -def.price,
      ...(nextLook ? { playerMesh: nextLook } : {}),
      ...(def.weaponId ? { itemId: "weapon:" + def.weaponId, deltaQty: 1, maxQty: 1 } : {}),
      meta: { anchorId: anchor.id, menuId: shop.menuId },
    });
    if (!receipt.ok) return fail(receipt.error || "TX_FAILED");
    player.money = receipt.money;
    if (receipt.idempotentReplay) return { ok: true, idempotentReplay: true };
    const result = { ok: true, itemId, label: def.label, price: def.price };
    if (def.heal) {
      player.law.hp = def.heal === "full" ? 100 : Math.min(100, player.law.hp + def.heal);
    }
    if (def.armor) player.armor = Math.min(100, player.armor + def.armor);
    if (def.weaponId) {
      grantWeapon(player.loadout, def.weaponId);
      result.weaponId = def.weaponId;
    }
    if (def.ammo) {
      result.reserves = {};
      for (const { weaponId, amount } of def.ammo) {
        const state = player.loadout.weapons[weaponId];
        if (!state) continue;
        state.reserve = Math.min(WEAPONS_BY_ID[weaponId].reserveMax, state.reserve + amount);
        result.reserves[weaponId] = state.reserve;
      }
    }
    if (nextLook) result.playerMesh = player.playerMesh = nextLook;
    return result;
  } catch (error) {
    console.warn("Shop checkout failed", error);
    return fail("TX_FAILED");
  }
}
