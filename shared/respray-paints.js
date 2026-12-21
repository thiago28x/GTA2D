// Cash-only preset catalogue. The client submits an ID, never a price or hex.
export const PAINT_SWATCHES = Object.freeze([
  ["petrol", "Petrol teal", 650, "Deep blue-green.", "#087c83"],
  ["coral", "Vice coral", 650, "Late-night neon red.", "#f24d62"],
  ["violet", "Ultraviolet", 900, "Saturated electric purple.", "#713be6"],
  ["cream", "Bone white", 650, "Warm ivory.", "#f1dfb7"],
  ["black", "Midnight ink", 650, "Blue-black.", "#151e30"],
  ["yellow", "Mango", 800, "Bright sunset gold.", "#ffb21a"],
  ["pink", "Bubblegum", 900, "Hot Miami pink.", "#f063b8"],
].map(Object.freeze));

export const RESPRAY_TIERS = Object.freeze([
  Object.freeze({id:"basic", name:"Basic", description:"Neutral gloss"}),
  Object.freeze({id:"color", name:"Street colors", description:"Richer gloss"}),
  Object.freeze({id:"specialty", name:"Specialty finishes", description:"Afterhours finishes"}),
]);

const swatch = (id, tier, price) => {
  const [, name,,, color] = PAINT_SWATCHES.find(row => row[0] === id);
  return [id, name, tier, price, color];
};

export const RESPRAY_PAINTS = Object.freeze([
  ["gray", "Concrete gray", "basic", 100, "#8d8e85"],
  swatch("black", "basic", 100),
  swatch("cream", "basic", 100),
  swatch("petrol", "color", 350),
  swatch("coral", "color", 350),
  swatch("violet", "color", 350),
  swatch("yellow", "color", 350),
  swatch("pink", "color", 350),
  ["blue", "Steel blue", "color", 350, "#51798c"],
  ["red", "Cherry red", "color", 350, "#af433c"],
  ["brown", "Mud brown", "color", 350, "#76513a"],
  ["green", "Forest green", "color", 350, "#446348"],
  ["matte-graphite", "Matte graphite", "specialty", 850, "#343c44", "matte"],
  ["metallic-lagoon", "Metalflake lagoon", "specialty", 1500, "#168a97", "metallic"],
  ["metallic-cherry", "Metalflake cherry", "specialty", 1500, "#bc2637", "metallic"],
  ["pearl-sunset", "Sunset pearl", "specialty", 2400, "#cf678e", "pearl"],
  ["show-chrome", "Show chrome", "specialty", 3600, "#c5d8e8", "chrome"],
].map(([id, name, tier, price, color, finish = "stock"]) => Object.freeze({id, name, tier, price, color, finish})));

const byId = new Map(RESPRAY_PAINTS.map(paint => [paint.id, paint]));
const finishes = new Set(["matte", "metallic", "pearl", "chrome"]);
export const getResprayPaintById = id => typeof id === "string" ? byId.get(id) : undefined;
export const installedPaintFinish = upgrades => {
  const finish = upgrades?.build?.options?.finish ?? upgrades?.resprayFinish;
  return finishes.has(finish) ? finish : "stock";
};
// Fixed-livery or custom-atlas props are not sold a finish their shell cannot render.
const noSpecialtyFinish = new Set([
  "sandBuggy", "quadBike", "golfCart", "goKart", "lifeguardTruck", "semiTruck",
  "dumpTruck", "cementMixer", "foodTruckBurger", "foodTruckTaco", "foodTruckSushi",
  "rvCamper", "monsterTruck", "limousine", "hotRod", "classicBeetle", "pityCruiser", "repoTruck",
]);
export const canBuyResprayPaint = (paint, story, modelId) => Boolean(paint
  && (paint.tier !== "specialty" || (!story && !noSpecialtyFinish.has(modelId))));
export const resprayMenuPrices = (story, modelId) => Object.fromEntries(RESPRAY_PAINTS
  .filter(paint => canBuyResprayPaint(paint, story, modelId))
  .map(paint => [paint.id, story ? 0 : paint.price]));

// Full Afterhours builds retain all their parts. A finish on a stock car
// needs only one field in the existing upgrades JSON, not an invented build.
export function withResprayFinish(upgrades, finish) {
  const next = { ...upgrades };
  delete next.resprayFinish;
  if (next.build?.options) {
    next.build = { ...next.build, options: { ...next.build.options, paint:"stock", finish } };
  } else if (finish !== "stock") {
    next.resprayFinish = finish;
  }
  return next;
}
