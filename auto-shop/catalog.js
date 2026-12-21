import { PAINT_SWATCHES, installedPaintFinish } from "../shared/respray-paints.js";
import { VEHICLE_SPECS, isPremiumVehicle } from "../shared/vehicle-catalog.js";
import { MOONLIGHT, MOONLIGHT_WING } from "../shared/moonlight.js";
import { AFTERHOURS_STREET_PARTS } from "../shared/afterhours-street-parts.js";
import { AFTERHOURS_DECALS, NO_AFTERHOURS_DECAL } from "../shared/afterhours-decals.js";

export const CARS = [
  ["r34Skyline", "Skyline R34", "AWD tuner", "#35a4ef", 94, 155, 0.91],
  ["ae86Tofu", "AE86 Tofu", "Lightweight drift", "#e9e3ce", 78, 113, 0.66],
  ["classicMuscle", "Camero SS", "American muscle", "#e77036", 86, 135, 0.72],
  ["blueSportGT", "Nine-Eleven GT", "Rear-engine GT", "#72acf3", 99, 187, 0.88],
  ["testarossaVice", "Vice Rosa", "Eighties exotic", "#f05551", 92, 180, 0.78],
  ["redWedgeSuper", "Countash", "Poster wedge", "#f4e6bd", 88, 184, 0.74],
  ["orangeSupercar", "McLovin 720S", "Modern supercar", "#fc8234", 106, 211, 0.97],
  ["bugattiHypercar", "Baguette Chirp", "Twin-turbo hypercar", "#7562ea", 109, 253, 1.06],
  ["gt40Gulf", "GT-40oz Gulf", "Endurance legend", "#78b9dc", 102, 192, 0.91],
  ["lowrider", "Impaled ’64", "Custom cruiser", "#a93377", 74, 108, 0.58],
  ["redHatchback", "Folkswagen Gulf", "City hatchback", "#161922", 74, 102, .63],
  ["elCamino", "Chevre El Caminbro", "Muscle ute", "#f5a614", 83, 136, 0.74, "#c93318"],
  [MOONLIGHT.id, MOONLIGHT.name, "90s tuner", MOONLIGHT.color, 92, 149, 0.86],
].map(([id, name, role, color, grip, roadSpeed, launch, stripeColor]) => ({
  id, name, role, color, grip, roadSpeed, launch, stripeColor, base: VEHICLE_SPECS[id], premiumOnly:isPremiumVehicle(id),
}));

export const START_CASH = 260000;
export const STORAGE_KEY = "turbo-vice:auto-shop-lab:v1";
export const money = n => "$" + Math.round(n).toLocaleString("en-US");
const items = rows => rows.map(([id, label, price, desc, color]) => ({ id, label, price, desc, color }));
// UTC launch dates for the 30-day New badge. Any category can opt in.
const releases = new Map(["plasma-surge","sakura-wink","teal-diva","ghost-maid","straw-captain"]
  .map(id=>["vinyl:"+id, Date.UTC(2026,11,20)]));
export function isNewItem(slot,id,now=Date.now()){
  const released=releases.get(slot+":"+id);
  return released!==undefined && now>=released && now-released<30*86400000;
}
const premiumVinyl = (id, label, desc, color, swatch) => ({
  id, label, price:0, desc, color, swatch, premium:true, previewOnly:true,
});
const premiumNeon = (id, label, desc, color, swatch, effect) => ({
  id, label, price:0, desc, color, swatch, effect, premium:true, previewOnly:true,
});
const tiers = (name, rows) => items([["stock", "Factory " + name, 0, "Original equipment. Free to reinstall."], ...rows]);
export const DEPARTMENTS = [
  { id:"power", badge:"01", name:"Performance", detail:"Build a faster car, not just a bigger number.", slots:[
    {id:"engine", name:"Engine", options:tiers("tune", [
      AFTERHOURS_STREET_PARTS.engine,["sport","Sport cam & intake",8500,"+26% pull, sharper response."],["race","Built motor",17200,"+44% pull and more top-end."]])},
    {id:"turbo", name:"Boost", options:tiers("aspiration", [
      AFTERHOURS_STREET_PARTS.turbo,["sport","Twin-scroll turbo",12600,"Stronger mid-range pull."],["race","Big single",22800,"Lag off the line, hits hard at speed."]])},
    {id:"gearbox", name:"Transmission", options:tiers("gearing", [
      ["street","Short final drive",4800,"Quick launches; sacrifices a little top speed."],["sport","Close-ratio six-speed",9200,"Faster shifts; balanced gearing."],["race","Long-leg sequential",14800,"Pulls hardest at high speed."]])},
    {id:"brakes", name:"Brakes", options:tiers("brakes", [
      AFTERHOURS_STREET_PARTS.brakes,["sport","Big brake kit",6400,"Shorter stops; visible red calipers."],["race","Carbon ceramics",12900,"Strongest measured stops; gold calipers."]])},
    {id:"armor", name:"Armor", options:tiers("shell", [
      ["street","Door bracing",3500,"+25% durability; +70 kg."],["sport","Reinforced shell",7600,"+55% durability; +155 kg."],["race","Heavy plating",13500,"+100% durability; +285 kg."]])},
  ]},
  { id:"paint", badge:"02", name:"Paint & vinyl", detail:"Make it recognizable from across the bay.", slots:[
    {id:"paint", name:"Base color", options:items([
      ["stock","Factory color",0,"Keep the original paint."],...PAINT_SWATCHES,["custom","Custom mix",1450,"Choose any color in the picker."]])},
    {id:"finish", name:"Finish", options:items([
      ["stock","Factory gloss",0,"Clean factory reflections."],["matte","Matte",1100,"Soft, low-sheen paint."],["metallic","Metalflake",2200,"Sharp panel reflections and metallic depth."],["pearl","Iridescent pearl",5200,"Paint shifts toward your accent under angled light."],["chrome","Show chrome",9500,"Mirror finish, tinted by the base color."]])},
    {id:"accent", name:"Second color", options:items([
      ["stock","Factory trim",0,"Original secondary paint and trim."],["ice","Ice blue",500,"Cold blue trim and vinyl.","#6de4fd"],["gold","Champagne",600,"Warm gold trim and vinyl.","#ffcb6d"],["pink","Hot pink",600,"Bright pink trim and vinyl.","#ff319d"],["bone","Off-white",500,"Classic racing contrast.","#fff0d3"],["lime","Acid lime",700,"High-visibility signal green.","#bff240"],["custom","Custom accent",950,"Choose any trim and vinyl color."]])},
    {id:"vinyl", name:"Vinyls", options:[...items([
      ["stock","Factory graphics",0,"Keep the car’s original decals."],["twin","Twin rally stripes",1850,"Twin stripes across the hood, roof and deck."],["afterhours","Afterhours 86",2300,"Diagonal synthwave bands and number roundels."],["storm","Marsh Lightning",2700,"Jagged lightning over a dark lower sill."],["sunset","Vice Sunset",2800,"Sunset horizon bars and a door sunburst."],["checker","Pit Lane",3200,"Checkerboard skirts and numbered hood."],["ghost","Ghost flames",3600,"Three-tone flame tongues on doors and nose."],["topo","Contour Club",3800,"Contour lines across the hood and door panels."]]),
      {id:"arc-flash", label:"Arc Flash", price:0,
        desc:"Electric-violet forks over the front fenders, doors and hood. Try it on silver paint.",
        color:"#7657d8", swatch:"linear-gradient(115deg,#221049,#6f41e7,#e9deff,#6f41e7,#221049)",
        premium:true, previewOnly:true},
      premiumVinyl("circuit-breaker","Circuit Breaker","Mint circuit traces and solder pads on a dark panel.","#74ffd2","linear-gradient(140deg,#18262c 42%,#74ffd2 43% 54%,#18262c 55%)"),
      premiumVinyl("rip-current","Rip Current","Torn teal and hot-coral racing panels with a cream pinline.","#108c89","linear-gradient(120deg,#10333d 18%,#108c89 19% 52%,#fb7140 53% 76%,#ffca88 77%)"),
      premiumVinyl("pixel-bloom","Pixel Bloom","Violet and pink square ink dissolves into peach pixels.","#f057aa","repeating-linear-gradient(135deg,#3a246b 0 5px,#7147cf 5px 9px,#f057aa 9px 13px,#ffc691 13px 15px)"),
      {id:"itasha-ember", label:"Itasha Ember", price:0,
        desc:"Blue-haired anime racer punching through orange tribal flames. Try it on silver paint.",
        color:"#f06423", swatch:"linear-gradient(115deg,#2b3a9e,#f06423,#fff3e0,#f06423)",
        premium:true, previewOnly:true},
      premiumVinyl("tora-tiger","Tora Tiger","A roaring tiger leaping down the flank, kanji at the front door. Try it on silver paint.","#f07d18","linear-gradient(115deg,#1c140e,#f07d18,#fff3e0,#d96a12)"),
      premiumVinyl("plasma-surge","Plasma Surge","A thick violet lightning band with white-hot forks. Try it on silver paint.","#6a2be2","linear-gradient(115deg,#221049,#6a2be2,#f2eaff,#6a2be2)"),
      premiumVinyl("sakura-wink","Sakura Wink","Pink-haired itasha girl winking over star splashes. Try it on white paint.","#ff5fa2","linear-gradient(115deg,#ff5fa2,#ffd3e8,#29a7e8,#ff5fa2)"),
      premiumVinyl("teal-diva","Teal Diva","Teal twin-tail virtual singer, number 39 and pink splashes. Try it on white paint.","#17b8ad","linear-gradient(115deg,#17b8ad,#d8fffa,#ff2e88,#17b8ad)"),
      premiumVinyl("ghost-maid","Ghost Maid","Silver-haired maid with a katana over ink splashes. Try it on black paint.","#2e8b6e","linear-gradient(115deg,#1e2026,#2e8b6e,#eef2f2,#2e8b6e)"),
      premiumVinyl("straw-captain","Straw Captain","HOOD vinyl: straw-hat pirate skull in the clouds. Try it on sky blue paint.","#5db9e8","linear-gradient(115deg,#5db9e8,#ffffff,#e8b13c,#d63c2e)"),
    ]},
    {id:"decal", name:"Pixel decals", options:[
      NO_AFTERHOURS_DECAL,
      ...AFTERHOURS_DECALS.map(item=>({id:item.id,label:item.label,price:0,desc:item.description,
        premium:item.premium, previewOnly:item.premium, sprite:item.id})),
    ]},
  ]},
  { id:"style", badge:"03", name:"Body & lights", detail:"Change the silhouette. Then kill the bay lights.", slots:[
    {id:"kit", name:"Aero kit", options:items([
      ["stock","Factory bumpers",0,"Factory bodywork."],["street","Street lip",2100,"Front lip, subtle skirts and a rear diffuser."],["wide","Widebody",7200,"Bolt-on flares, taller skirts and a wide splitter."],["track","Time attack",9300,"Full splitter, fins and tall side skirts; adds grip."]])},
    {id:"hood", name:"Hood", options:items([
      ["stock","Factory hood",0,"Factory front deck."],["carbon","Carbon panel",2600,"Woven blackout hood skin."],["vents","Twin extractor",3800,"Recessed black extractor fins."],["scoop","Raised intake",4900,"Tall central intake on the hood."]])},
    {id:"wing", name:"Rear wing", options:items([
      ["stock","Factory aero",0,"Leave the original rear deck."],["duck","Ducktail",2400,"Low ducktail with mild grip gain."],["gt","GT wing",6200,"Tall two-post wing and endplates; adds grip."],["twin","Double-deck race wing",8900,"Two planes, most grip and more drag."], MOONLIGHT_WING])},
    {id:"bed", name:"Cargo bed", options:items([
      ["stock","Open cargo bed",0,"Keep the original ribbed bed and chrome rails."],
      ["rollbar","Baja roll bar",2850,"Twin steel hoops with four amber rally lamps."],
      ["tonneau","Hard tonneau",3700,"Flush color-matched cover with a matching center stripe."],
      ["liner","Spray-in liner",1450,"Textured charcoal coating for the floor, walls and wheel tubs."],
    ])},
    {id:"glass", name:"Window tint", options:items([
      ["stock","Factory glass",0,"Standard cool glass."],["smoke","Smoke",650,"Dark gray glass."],["night","Limo black",1300,"Nearly black glass."],["rose","Rose mirror",1650,"Warm reflective magenta."],["ice","Glacier mirror",1650,"Icy cyan reflective glass."]])},
    {id:"headlights", name:"Headlights", options:items([
      ["stock","Factory bulbs",0,"Warm factory lamps."],["xenon","Ice xenon",1700,"Cold white-blue beams.","#b9e8ff"],["amber","Amber rally",1900,"Warm yellow lenses.","#ffbe55"],["pink","Rose LED",2600,"Hot-pink show lights.","#ff75bf"],["mint","Mint LED",2600,"Green-tinted show lights.","#8bffca"]])},
    {id:"neon", name:"Underglow", options:[
      ...items([["stock","Off",0,"No underglow."],["violet","Ultraviolet",2100,"Violet tubes and ground spill.","#9a58ff"],["cyan","Glacier",2100,"Cyan shop-floor spill.","#25e6fa"],["pink","Vice pink",2100,"Hot-pink shop-floor spill.","#ff43a5"],["lime","Acid green",2100,"Lime shop-floor spill.","#a6ff47"],["gold","Sunburn",2100,"Amber shop-floor spill.","#ffab45"]]),
      premiumNeon("prism-pulse","Prism Pulse","A rainbow gradient that slowly breathes under the car.","#c468ff","linear-gradient(100deg,#ff6158,#ffe262,#41e6ac,#5d8dff,#e166ff)",1),
      premiumNeon("cherry-wave","Cherry Wave","Candy-red and warm-white stripes ripple along the floor.","#f0474b","repeating-linear-gradient(125deg,#f0474b 0 5px,#fff0d1 5px 9px)",2),
      premiumNeon("lagoon-drift","Lagoon Drift","Teal and deep blue drift past one another like shallow surf.","#40d4c8","linear-gradient(115deg,#397bff,#45f4ce,#397bff)",3),
      premiumNeon("vice-split","Vice Split","Cyan and magenta sweep across each other in a slow diagonal.","#d052e8","linear-gradient(122deg,#29e6ff 35%,#ac66ff 51%,#ff439b 65%)",4),
      premiumNeon("grid-runner","Grid Runner","A row of staggered mint pixels travels over a deep-blue pool.","#4494fb","repeating-linear-gradient(90deg,#3171f9 0 4px,#81ffd4 4px 8px)",5),
      premiumNeon("solar-rings","Solar Rings","Two broad amber and fuchsia rings slowly expand and overlap.","#f8798d","radial-gradient(ellipse,#ffce79 24%,#f155a7 46%,#74265f 61%)",6),
    ]},
    {id:"horn", name:"Horn", options:items([
      ["stock","Factory beep",0,"Short two-tone horn."],["euro","Euro double",800,"Bright double beep."],["freight","Freight blast",1200,"Low paired air notes."],["arcade","Coin drop",1450,"An original arcade arpeggio."],["synth","Nightcall",1680,"A rising retro synth chord."]])},
    {id:"plate", name:"Plate", options:items([
      ["stock","Vice City classic",0,"Cream plate, optional custom text."],["night","Midnight black",550,"Black plate with amber text."],["show","Show plate",900,"Teal-on-pink vanity plate."]])},
  ]},
  { id:"stance", badge:"04", name:"Wheels & stance", detail:"Fit the wheels. Dial in the ride.", slots:[
    {id:"rim", name:"Wheel design", options:items([
      ["stock","Factory alloys",0,"Original rims."],["mesh","Deep mesh",2100,"Twelve crossed spokes with a deep lip."],["five","Forged five-spoke",2800,"Five broad sculpted spokes."],["disc","Aero disc",3100,"Smooth turbofan face."],["wire","Gold wire",3700,"Thin crossed wires and a center cap."],["star","Split star",4200,"Split-spoke racing alloy."]])},
    {id:"rimColor", name:"Rim finish", options:items([
      ["stock","Factory silver",0,"Brushed silver.","#c2d2dc"],["black","Satin black",650,"Dark and understated.","#323842"],["gold","Champagne gold",1050,"Warm, polished gold.","#e5b96b"],["white","Chalk white",850,"Cream-white face.","#eee8db"],["chrome","Mirror alloy",1550,"Bright polished alloy.","#e4f4ff"],["candy","Candy violet",1300,"Bright anodized purple.","#743ce4"]])},
    {id:"diameter", name:"Rim diameter", options:items([
      ["stock","Factory fit",0,"Standard profile."],["plus1","+1 inch",900,"Bigger face, slimmer tire wall."],["plus2","+2 inch",1700,"Sport profile with noticeably more rim."],["plus4","+4 inch",2950,"Maximum show fitment; small weight penalty."]])},
    {id:"tires", name:"Tire compound", options:items([
      ["stock","Street touring",0,"Balanced factory compound."],["sport","Sport rubber",3200,"More launch grip and shorter stops."],["track","Track semi-slick",5800,"Strongest corner grip, stiffer sidewall."],["drag","Drag radial",5100,"Fastest launch; gives up corner confidence."],["drift","Low-grip drift",4200,"Less grip and longer stops; easy to slide."],["white","Whitewall cruiser",2300,"Visible whitewalls, a softer street compound."]])},
    {id:"suspension", name:"Suspension", options:items([
      ["stock","Factory ride",0,"Normal street height."],["sport","Sport springs",2600,"Slight drop, firmer handling."],["track","Track coilovers",5300,"Low, stable stance."],["slam","Show slammed",5900,"Very low; gives up some grip."],["lift","Rally lift",4500,"Higher ride, soft street response."]])},
    {id:"camber", name:"Camber", options:items([
      ["stock","Factory alignment",0,"Neutral wheel angle."],["sport","−2° street",830,"Mild tilt."],["track","−4° track",1450,"A visible track alignment."],["show","−9° show",2100,"Extreme stance; sacrifices braking and grip."]])},
    {id:"hydraulics", name:"Hydraulics", options:items([
      ["stock","None",0,"Standard suspension movement."],["low","Lowrider pumps",7400,"Bounce the body with the Hydraulics button. Compatible with the Impaled ’64."]])},
  ]},
];
export const SLOTS = DEPARTMENTS.flatMap(d => d.slots);
export const slotById = Object.fromEntries(SLOTS.map(s => [s.id, s]));
export const getOption = (slot, id) => slotById[slot]?.options.find(o => o.id === id);
export const allowed = (car, slot, id) => Boolean(getOption(slot,id)) && (
  id === "stock" || ((slot !== "hydraulics" || car.id === "lowrider") && (slot !== "bed" || car.id === "elCamino")
    && (slot !== "wing" || (car.id === MOONLIGHT.id) === (id === MOONLIGHT_WING[0])))
);
export const visibleOption = (car, slot, id) => slot !== "wing" || allowed(car,slot,id);
export const visibleSlot = (car, slot) => slot !== "bed" || car.id === "elCamino";
export function slotName(car, slot) {
  if (car.id === "elCamino" && slot === "accent") return "Stripe color";
  return slotById[slot].name;
}
export function displayOption(car, slot, option) {
  if (car.id !== "elCamino") return option;
  if (slot === "accent" && option.id === "stock") return {
    ...option, label:"Factory burnt red", desc:"Original hood and rocker stripe.", color:car.stripeColor,
  };
  if (slot === "accent" && option.id === "custom") return {
    ...option, label:"Custom stripe color", desc:"Mix a color for the hood, rocker stripe and vinyl.",
  };
  if (slot === "vinyl" && option.id === "twin") return {
    ...option, desc:"Twin stripes across the hood and roof, plus slim rocker stripes.",
  };
  return option;
}

export const CAMINBRO_RECIPES = Object.freeze([
  { id:"harbor", name:"Harbor Runner", colors:["#087c83","#fff0d3"], plate:"HARBOR",
    parts:{paint:"petrol",accent:"bone",finish:"metallic",bed:"rollbar",headlights:"amber",
      rim:"mesh",rimColor:"chrome",tires:"sport",suspension:"lift",glass:"smoke",engine:"street"} },
  { id:"gold", name:"Gold Coast", colors:["#151e30","#ffcb6d"], plate:"GOLD CST",
    parts:{paint:"black",accent:"gold",finish:"metallic",bed:"tonneau",wing:"duck",glass:"rose",
      rim:"wire",rimColor:"gold",diameter:"plus2",tires:"white",suspension:"sport",brakes:"sport"} },
  { id:"strip", name:"Neon Strip", colors:["#713be6","#bff240"], plate:"1 4 MILE",
    parts:{paint:"violet",accent:"lime",finish:"metallic",vinyl:"twin",kit:"wide",hood:"scoop",wing:"gt",
      bed:"liner",headlights:"mint",neon:"lime",plate:"night",rim:"five",rimColor:"black",diameter:"plus4",
      tires:"drag",suspension:"track",brakes:"race",engine:"race",gearbox:"sport",turbo:"sport"} },
]);
export const normalHex = (v, fallback) => typeof v==="string" && /^#[0-9a-f]{6}$/i.test(v || "") ? v.toLowerCase() : fallback;
export const cleanPlate = value => String(value ?? "").toUpperCase().replace(/[^A-Z0-9 -]/g,"").slice(0,8);
export const stock = car => ({ options: Object.fromEntries(SLOTS.map(s=>[s.id,"stock"])),
  baseColor: car.color, accentColor:car.stripeColor ?? "#ffe0a3", number: 86, plateText:car.id === "elCamino" ? "EL-59" : "VICE" });
export function caminbroRecipe(car, id) {
  const recipe = CAMINBRO_RECIPES.find(r=>r.id===id);
  return car.id === "elCamino" && recipe
    ? sanitize(car, { options:recipe.parts, plateText:recipe.plate })
    : null;
}
export function sanitize(car, input) {
  const safe = stock(car);
  for (const s of SLOTS) {
    const id=input?.options?.[s.id];
    if (allowed(car,s.id,id)) safe.options[s.id]=id;
  }
  safe.baseColor=normalHex(input?.baseColor,safe.baseColor);
  safe.accentColor=normalHex(input?.accentColor,safe.accentColor);
  safe.number=Math.min(99,Math.max(0,Math.round(Number(input?.number ?? 86)||0)));
  safe.plateText=cleanPlate(input?.plateText ?? safe.plateText);
  return safe;
}
export function loadSave(storage) {
  let raw;
  try { raw=JSON.parse(storage.getItem(STORAGE_KEY)); } catch {}
  const cash=Number.isInteger(raw?.cash) && raw.cash >= 0 && raw.cash <= START_CASH ? raw.cash : START_CASH;
  const cars={};
  for(const car of CARS) {
    const source=raw?.cars?.[car.id], installed=car.premiumOnly?stock(car):sanitize(car,source?.installed);
    const owned={};
    for(const s of SLOTS) {
      if(getOption(s.id,installed.options[s.id])?.previewOnly) installed.options[s.id]="stock";
      owned[s.id]=[...new Set(
        ["stock", installed.options[s.id], ...(!car.premiumOnly && Array.isArray(source?.owned?.[s.id]) ? source.owned[s.id] : [])]
          .filter(id=>allowed(car,s.id,id)&&!getOption(s.id,id)?.previewOnly)
      )];
    }
    cars[car.id]={installed,owned};
  }
  return {cash,cars,selected:CARS.some(c=>c.id===raw?.selected)?raw.selected:CARS[0].id};
}
export function quote(car, record, setup) {
  const copy=sanitize(car,setup), changes=[];
  for(const {id} of SLOTS) {
    const option=copy.options[id];
    if(option===record.installed.options[id]) continue;
    const part=displayOption(car,id,getOption(id,option));
    const before=displayOption(car,id,getOption(id,record.installed.options[id])).label;
    changes.push({slot:id,name:slotName(car,id),before,label:part.label,price:record.owned[id].includes(option)?0:part.price});
  }
  for(const [key,name] of [["baseColor","Custom paint mix"],["accentColor",car.id === "elCamino" ? "Custom stripe color" : "Custom accent"],["number","Vinyl number"],["plateText","Plate lettering"]]) {
    if(copy[key]!==record.installed[key]) changes.push({name,before:String(record.installed[key]),label:String(copy[key]),price:0});
  }
  return {setup:copy,changes,total:changes.reduce((sum,c)=>sum+c.price,0),
    previewOnly:car.premiumOnly||SLOTS.some(({id})=>getOption(id,copy.options[id])?.previewOnly)};
}
export function install(save, car, draft) {
  const record=save.cars[car.id], order=quote(car,record,draft);
  if(car.premiumOnly) return {ok:false,reason:"Premium car. Ownership checkout is not available in this preview."};
  if(order.previewOnly) return {ok:false,reason:"Premium parts are preview only."};
  if(!order.changes.length) return {ok:false,reason:"Nothing to install."};
  if(order.total>save.cash) return {ok:false,reason:"Not enough shop credits."};
  save.cash-=order.total;
  record.installed=order.setup;
  for(const {id} of SLOTS) if(!record.owned[id].includes(order.setup.options[id])) record.owned[id].push(order.setup.options[id]);
  return {ok:true,...order};
}

// Reconstruct a live build, including vehicles upgraded before full builds existed.
export function liveRecord(car, vehicle, entitlements = []) {
  const installed = sanitize(car, vehicle.upgrades?.build);
  installed.options.finish = installedPaintFinish(vehicle.upgrades);
  const owned = {};
  for (const {id, options} of SLOTS) {
    const legacy = vehicle.upgrades?.[id];
    if (typeof legacy === "string" && legacy.startsWith(id+":") && allowed(car,id,legacy.slice(id.length+1))) {
      installed.options[id] = legacy.slice(id.length+1);
    }
    owned[id] = options.filter(o => o.premium
      ? entitlements.includes(id+":"+o.id)
      : o.id === "stock" || o.id === installed.options[id] || vehicle.parts?.[id]?.includes(o.id)
    ).map(o => o.id);
  }
  return {installed,owned};
}
