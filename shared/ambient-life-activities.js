import { BEACH_WALKERS } from "./beach-walkers.js";
import { npcJobHasAmbientRole } from "./npc-jobs.js";
// Presentation-only outdoor habits. They never award items, money, affection
// or quest progress. The server chooses and reserves; the client animates pose.
const day = [.29, .78], broadDay = [.23, .84], late = [.69, 1, 0, .15], lateShift = [.76, 1, 0, .23];
const waterFacing = new Set(["fish","birdwatch","lookwater","lantern"]);
const rule = (id, seconds, hours, weight, role = null, pair = false) =>
  Object.freeze({ id, pose: "life:" + id, seconds, hours, weight, role, pair, waterFacing:waterFacing.has(id) });

export const AMBIENT_ACTIVITIES = Object.freeze({
  sunbathe: rule("sunbathe", [18, 34], day, 8, "swim"),
  stretch: rule("stretch", [5, 10], broadDay, 6, "active"),
  seasnap: rule("seasnap", [5, 9], day, 5),
  sunblock: rule("sunblock", [7, 9], [.38,.69], 3, "swim"),
  shop: rule("shop", [7, 14], broadDay, 8),
  pricecheck: rule("pricecheck", [6, 9], [.31,.82], 6),
  haggle: rule("haggle", [9, 14], [.31,.82], 9, null, true),
  snack: rule("snack", [10, 18], [.27, .9], 7),
  gossip: rule("gossip", [9, 17], [.28, .92], 6, null, true),
  danceoff: rule("danceoff", [8, 14], late, 8, "social", true),
  smoke: rule("smoke", [12, 24], late, 1),
  fish: rule("fish", [17, 30], [.19, .85], 10, "water"),
  birdwatch: rule("birdwatch", [10, 18], [.18, .68], 6),
  netmend: rule("netmend", [10, 18], broadDay, 9, "work"),
  baitcheck: rule("baitcheck", [6, 12], [.2, .78], 6),
  swat: rule("swat", [6, 8], [.20,.38,.67,.87], 3),
  clipboard: rule("clipboard", [9, 17], [.25, .76], 8, "work"),
  lunchbox: rule("lunchbox", [8, 11], [.44,.59], 4, "work"),
  inspect: rule("inspect", [7, 13], [.23, .8], 7, "work"),
  breaktime: rule("breaktime", [12, 23], [.23, 1, 0, .06], 8),
  grumble: rule("grumble", [8, 16], late, 9, null, true),
  doze: rule("doze", [12, 23], lateShift, 8),
  benchchat: rule("benchchat", [12, 19], [.29,.88], 5, null, true),
  nightshift: rule("nightshift", [8, 15], lateShift, 8, "work"),
  lantern: rule("lantern", [9, 17], [.80, 1, 0, .24], 8, "water"),
  coinflip: rule("coinflip", [7, 13], [.20, 1], 5, null, true),
  lookwater: rule("lookwater", [8, 16], [.18, .88], 5),
});

export const AMBIENT_ACTIVITY_BY_POSE = Object.freeze(Object.assign(
  Object.create(null),
  Object.fromEntries(Object.values(AMBIENT_ACTIVITIES).map(activity => [activity.pose, activity])),
  {"life:shop.exit":AMBIENT_ACTIVITIES.shop,"life:sunbathe.towel":AMBIENT_ACTIVITIES.sunbathe,
    "life:doze.seated":AMBIENT_ACTIVITIES.doze,"life:breaktime.seated":AMBIENT_ACTIVITIES.breaktime,"life:snack.seated":AMBIENT_ACTIVITIES.snack,
    "life:benchchat.left":AMBIENT_ACTIVITIES.benchchat,"life:benchchat.right":AMBIENT_ACTIVITIES.benchchat,"life:gossip.listen":AMBIENT_ACTIVITIES.gossip,"life:grumble.listen":AMBIENT_ACTIVITIES.grumble,
    "life:coinflip.watch":AMBIENT_ACTIVITIES.coinflip,"life:haggle.consider":AMBIENT_ACTIVITIES.haggle},
));

// Pairs share elapsed scene time but never mirror the exact same role.
export function ambientPairPose(activity, actorIndex, elapsed){
  if(activity.id==="benchchat")return actorIndex===0?"life:benchchat.left":"life:benchchat.right";
  if(activity.id==="coinflip")return actorIndex===0?activity.pose:"life:coinflip.watch";
  if(activity.id==="haggle")return actorIndex===0?activity.pose:"life:haggle.consider";
  if(activity.id==="gossip"||activity.id==="grumble"){
    const speaker=Math.floor(elapsed/4.9)%2;
    if(speaker!==actorIndex)return activity.pose+".listen";
  }
  return activity.pose;
}

export const AMBIENT_ISLANDS = Object.freeze({
  "vice-key-1": {
    beach: ["sunbathe", "stretch", "seasnap", "sunblock"],
    towel: ["sunbathe"],
    promenade: ["stretch", "seasnap", "lookwater"],
    market: ["shop", "snack", "pricecheck", "haggle"],
    cafe: ["snack", "gossip"],
    bench: ["snack"],
    social: ["gossip", "danceoff", "coinflip"],
    bank: ["fish", "lookwater"],
    gear: ["baitcheck", "netmend"],
  },
  "mangrove-bay-2": {
    beach: ["lookwater", "birdwatch", "fish"],
    promenade: ["birdwatch", "lookwater", "swat"],
    market: ["baitcheck", "shop", "pricecheck", "haggle"],
    cafe: ["snack", "gossip"],
    bench: ["snack"],
    social: ["gossip", "birdwatch", "coinflip"],
    bank: ["fish", "birdwatch", "lantern", "swat"],
    gear: ["netmend", "baitcheck", "lantern"],
  },
  "rust-harbor-3": {
    beach: ["lookwater", "breaktime"],
    promenade: ["lookwater", "breaktime"],
    market: ["shop", "inspect", "pricecheck", "haggle"],
    cafe: ["breaktime", "snack", "grumble"],
    social: ["grumble", "gossip", "breaktime", "coinflip"],
    bench: ["doze", "breaktime", "benchchat"],
    bank: ["fish", "lookwater", "breaktime"],
    industrial: ["clipboard", "inspect", "breaktime", "nightshift", "lunchbox"],
  },
});

const roles = {
  swim: new Set([...BEACH_WALKERS,"swimmer_max","beach_surfer","lifeguard_ray"]),
  active: new Set(["jogger_woman","yoga_maya","swimmer_max","beach_surfer","lifeguard_ray","skater_kid","hiker_sam"]),
  work: new Set(["dock_worker","marina_fisher","mechanic_bob","trailer_jim","postman_al","biker_heavy","pawn_clerk","chef_heavy"]),
  water: new Set(["marina_fisher","dock_worker","sailor_girl","trailer_jim","tropical_dad","hiker_sam"]),
  social: new Set(["night_clubber","retro_rocker","neon_club","diva_noite","afro_groove","garota_cidade","biker_heavy"]),
};

export function ambientRoleWeight(activity, actor) {
  if (!activity.role) return 1;
  if (roles[activity.role]?.has(actor.presetId)) return 1;
  // Swimwear scenes stay strictly outfit-gated; beachgoers never take work shifts.
  if (activity.role === "swim") return 0;
  if (actor.routineId === "beach" && activity.role === "work") return 0;
  if (npcJobHasAmbientRole(actor, activity.role)) return 1;
  if (activity.role === "active") return 0;
  return .27;
}

export function ambientHourAllowed(activity, worldTime) {
  if (!Number.isFinite(worldTime)) return false;
  for (let i = 0; i < activity.hours.length; i += 2) {
    if (worldTime >= activity.hours[i] && worldTime < activity.hours[i + 1]) return true;
  }
  return false;
}

// These gestures require two-bone hand contact. Other standing ambient
// poses retain the ordinary lightweight street rig.
export function ambientPrecisionHands(pose){
  return pose==="life:sunblock"||pose==="life:lunchbox"||pose==="life:smoke";
}
