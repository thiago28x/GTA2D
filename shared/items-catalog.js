/**
 * Common items catalog + shop menus, shared by interior shops and the
 * little outdoor stands. One item definition, reused by every shop that
 * stocks it; a menu entry is an item id, or { id, price } to override the
 * price at that shop.
 *
 * `model` is reserved for the future little 3D counterpart of each item
 * (a soda can, a beer bottle, ...) shown on counters and in hands.
 */
import { WEAPONS_BY_ID } from "./weapons.js";
import { COLLECTING_ITEMS } from "./collecting-items.js";

const item = (label, price, extra = {}) =>
  Object.freeze({ label, price, model: null, ...extra });

export const ITEMS = Object.freeze({
  // Registered for the Items Lab; no changes to real shop menus.
  ...COLLECTING_ITEMS,
  // Drinks
  beer: item("Cold Beer", 12, { heal: 15, icon: "🍺" }),
  rum: item("Rum Runner", 20, { heal: 35, icon: "🍹" }),
  soda: item("Chilled guava soda", 7, { heal: 20, icon: "🥤" }),
  coffee: item("Coffee", 6, { heal: 15, icon: "☕" }),
  juice: item("Fresh-squeezed juice", 8, { heal: 22, icon: "🧃" }),
  honeyTea: item("Honey tea", 8, { heal: 22, icon: "🍵" }),
  smoothie: item("Mango smoothie", 11, { heal: 30, icon: "🥭" }),
  limeCooler: item("Fresh lime cooler", 9, { heal: 20, alwaysServe: true, icon: "🍋‍🟩" }),
  gingerAle: item("House ginger ale", 8, { heal: 18, alwaysServe: true, icon: "🫚" }),
  keyLimeShake: item("Key Lime Shake", 9, { heal: 26, alwaysServe: true, icon: "🥤" }),

  // Food
  snack: item("Snack", 10, { heal: 30, icon: "🍫" }),
  citrus: item("Island orange", 4, { heal: 12, icon: "🍊" }),
  loaf: item("Fresh baked loaf", 16, { heal: 50, icon: "🍞" }),
  meal: item("Meal", 20, { heal: "full", icon: "🍽️" }),
  glazedDonut: item("Glazed Donut", 8, { heal: 25, icon: "🍩" }),
  swampStack: item("Swamp Stack", 18, { heal: 55, alwaysServe: true, icon: "🍔" }),
  bayouFries: item("Bayou Fries", 6, { heal: 16, alwaysServe: true, icon: "🍟" }),
  catchOfDay: item("Catch of the day", 22, { heal: 55, alwaysServe: true, icon: "🐟" }),
  taco: item("Fish taco", 9, { heal: 28, icon: "🌮" }),
  burrito: item("Vice burrito", 14, { heal: 45, icon: "🌯" }),
  honeyJar: item("Jar of local honey", 13, { heal: 35, icon: "🍯" }),
  honeycomb: item("Honeycomb chunk", 7, { ...COLLECTING_ITEMS.honeycomb, price: 7, heal: 18, icon: "🐝" }),
  fruitCup: item("Tropical fruit cup", 9, { heal: 26, icon: "🍍" }),
  coconut: item("Chilled coconut", 6, { heal: 20, icon: "🥥" }),
  grilledFish: item("Grilled catch sandwich", 15, { heal: 48, icon: "🥪" }),
  fishFingers: item("Crispy fish fingers", 10, { heal: 30, icon: "🍤" }),
  iceCream: item("Soft serve cone", 7, { heal: 20, icon: "🍦" }),
  sundae: item("Brain Freeze sundae", 13, { heal: 38, icon: "🍨" }),
  pastry: item("Guava pastry", 8, { heal: 24, icon: "🥐" }),

  // Gear & services
  sunscreen: item("Sunscreen", 15, { heal: 20, icon: "🧴" }),
  beachKit: item("Beach Day Kit", 35, { heal: 50, icon: "🏖️" }),
  baitBucket: item("Bucket of bait", 10, { heal: 5, alwaysServe: true, icon: "🪣" }),
  haircut: item("New Look", 25, { look: true, icon: "💈" }),

  // Ammu-Nation
  revolver: item(WEAPONS_BY_ID.revolver.name, 180, { weaponId: "revolver", icon: "🔫" }),
  smg: item(WEAPONS_BY_ID.smg.name, 350, { weaponId: "smg", icon: "🔫" }),
  shotgun: item(WEAPONS_BY_ID.shotgun.name, 425, { weaponId: "shotgun", icon: "🔫" }),
  rifle: item(WEAPONS_BY_ID.rifle.name, 850, { weaponId: "rifle", icon: "🔫" }),
  sniper: item(WEAPONS_BY_ID.sniper.name, 1400, { weaponId: "sniper", icon: "🔫" }),
  rpg: item(WEAPONS_BY_ID.rpg.name, 2500, { weaponId: "rpg", icon: "🚀" }),
  armor: item("Body Armor", 250, { armor: 100, icon: "🦺" }),
  ammo9mm: item("9mm Ammo", 40, {
    icon: "🧰",
    ammo: Object.freeze([
      Object.freeze({ weaponId: "pistol", amount: 60 }),
      Object.freeze({ weaponId: "smg", amount: 128 }),
    ]),
  }),
  magnumAmmo: item("Magnum ammo", 35, {
    icon: "🧰",
    ammo: Object.freeze([Object.freeze({ weaponId: "revolver", amount: 18 })]),
  }),
  rockets: item("Rockets", 180, {
    icon: "🚀",
    ammo: Object.freeze([Object.freeze({ weaponId: "rpg", amount: 3 })]),
  }),
  shells: item("Shotgun Shells", 60, {
    icon: "🧰",
    ammo: Object.freeze([Object.freeze({ weaponId: "shotgun", amount: 24 })]),
  }),
  rifleAmmo: item("Rifle Ammo", 90, {
    icon: "🧰",
    ammo: Object.freeze([
      Object.freeze({ weaponId: "rifle", amount: 90 }),
      Object.freeze({ weaponId: "sniper", amount: 15 }),
    ]),
  }),
});

/**
 * Shop menus. Interior types and outdoor stands both resolve through
 * here, so e.g. coffee is the same item at the donut shop, the bakery
 * and Three Sips — only the price may differ per shop.
 */
export const SHOP_MENUS = Object.freeze({
  grocery: Object.freeze(["snack", "citrus", "soda", "loaf"]),
  gatorGals: Object.freeze(["swampStack", "bayouFries", "keyLimeShake"]),
  diner: Object.freeze(["meal", "coffee", "soda"]),
  ammuNation: Object.freeze([
    "revolver", "smg", "shotgun", "rifle", "sniper", "rpg",
    "armor", "ammo9mm", "magnumAmmo", "rockets", "shells", "rifleAmmo",
  ]),
  donut: Object.freeze(["glazedDonut", "coffee"]),
  barber: Object.freeze(["haircut"]),
  bar: Object.freeze(["beer", "rum"]),
  surf: Object.freeze(["sunscreen", "beachKit", "coconut"]),

  // Little outdoor shops (roadside stands & kiosks)
  honeyStand: Object.freeze(["honeyJar", "honeycomb", { id: "juice", price: 7 }]),
  fruitStand: Object.freeze(["fruitCup", "citrus", "coconut", "juice"]),
  fishStand: Object.freeze(["grilledFish", "fishFingers", "soda"]),
  baitShop: Object.freeze(["baitBucket", "snack", "soda", "beer"]),
  tacoStand: Object.freeze(["taco", "burrito", "soda", { id: "beer", price: 10 }]),
  juiceStand: Object.freeze(["juice", "smoothie", "coconut", "fruitCup"]),
  threeSips: Object.freeze(["coffee", "smoothie", "juice", "pastry"]),
  brainFreeze: Object.freeze(["iceCream", "sundae", "soda"]),
  bakery: Object.freeze(["loaf", "pastry", "glazedDonut", "coffee"]),
  fishMarket: Object.freeze(["grilledFish", "catchOfDay", "fishFingers"]),
  outfitters: Object.freeze(["sunscreen", "beachKit", "snack"]),
});

/** Building preset key -> outdoor vending menu (the little shops). */
export const STAND_MENUS = Object.freeze({
  ref5: "honeyStand",
  ref7: "fruitStand",
  fishStand: "fishStand",
  baitShop: "baitShop",
  tacoStand: "tacoStand",
  juiceStand: "juiceStand",
  three_sips: "threeSips",
  brain_freeze_bureau: "brainFreeze",
  vicePearlBakery: "bakery",
  viceNetMarket: "fishMarket",
  viceLaurelBoutique: "outfitters",
  // barberShop is NOT a stand: it has a barber interior, and the haircut
  // menu only opens inside (an outdoor stand prompt leaked the cut outside).
});

const STAND_LABELS = Object.freeze({
  honeyStand: "Honey Stand",
  fruitStand: "Fruit Stand",
  fishStand: "Fish Shack",
  baitShop: "Bait & Tackle",
  tacoStand: "Taco Stand",
  juiceStand: "Juice Bar",
  threeSips: "Three Sips",
  brainFreeze: "Brain Freeze Bureau",
  bakery: "Pearl Bakery & Coffee",
  fishMarket: "Dayboat Fish Market",
  outfitters: "Laurel Bay Outfitters",
});

/** Resolves a menu id to the transactions shape shops have always used. */
export function resolveMenu(menuId) {
  const entries = Object.hasOwn(SHOP_MENUS, menuId) ? SHOP_MENUS[menuId] : [];
  const out = {};
  for (const entry of entries) {
    const id = typeof entry === "string" ? entry : entry.id;
    const def = Object.hasOwn(ITEMS, id) ? ITEMS[id] : null;
    if (!def) continue;
    out[id] = Object.freeze(
      typeof entry === "string" ? def : { ...def, price: entry.price },
    );
  }
  return Object.freeze(out);
}

/** Outdoor vending info for a building anchor, or null if not a little shop. */
export function shopForAnchor(anchor) {
  const menuId = Object.hasOwn(STAND_MENUS, anchor?.presetKey) ? STAND_MENUS[anchor.presetKey] : null;
  if (!menuId) return null;
  return { menuId, label: anchor.signText || STAND_LABELS[menuId] || "Shop" };
}
