// Shared, versioned furnishing definitions. Footprints are metres; local +Z
// faces the room. Keep visual recipes out of this module: server movement and
// editor tools can consume the same metadata without a renderer.
import {NIGHTLIFE_FIXTURES} from "./landmark-nightlife-fixtures.js";
import {ENTERTAINMENT_FIXTURES} from "./landmark-entertainment-fixtures.js";
import {AQUARIUM_CHAPEL_FIXTURES} from "./landmark-aquarium-chapel-fixtures.js";
import {CHAPEL_FIXTURES} from "./landmark-chapel-fixtures.js";

export const HOME_PROP_CATALOG_VERSION = 7;

const prop = (label, category, w, d, h, extra = {}) =>
  Object.freeze({ label, category, w, d, h, solid: true, ...extra });
const decorative = { solid: false };
const light = (y, radius, color, strength) => Object.freeze({ y, radius, color, strength });

export const HOME_PROP_CATALOG = Object.freeze({
  ...NIGHTLIFE_FIXTURES, ...ENTERTAINMENT_FIXTURES, ...AQUARIUM_CHAPEL_FIXTURES, ...CHAPEL_FIXTURES,
  landmarkActivity:prop("Landmark activity marker","Landmarks",.01,.01,.01,{solid:false,catalogHidden:true}),
  orchardFountain: prop("Orchard fountain", "Decor", 2.26, .86, 2.34,
    { light: light(.52, 2.22, "#7adece", .64) }),
  citrusTree: prop("Potted orange tree", "Decor", .68, .68, 1.94),
  reefCabinet: prop("Reef display cabinet", "Living", 3.84, .77, 1.96,
    { light: light(1.24, 3.45, "#5ce4ea", .95) }),
  teakIsland: prop("Teak and limestone island", "Kitchen", 3.08, .88, .98),
  decoConsole: prop("Sunburst console", "Living", 2.35, .63, 2.53,
    { light: light(1.65, 2.8, "#ffbc60", .76) }),
  magnoliaHearth: prop("Magnolia fireplace and mantel", "Living", 2.36, .65, 1.76,
    { light: light(.36, 2.7, "#ff9e50", .94) }),
  sofa: prop("Three-seat sofa", "Living", 2.12, .82, .85),
  loungeChair: prop("Lounge chair", "Living", .84, .78, .81),
  coffeeTable: prop("Coffee table", "Living", 1.10, .56, .38),
  mediaConsole: prop("TV and stereo cabinet", "Living", 1.30, .39, 1.14),
  bookshelf: prop("Bookshelf", "Living", .94, .29, 1.48),
  rug: prop("Woven area rug", "Decor", 2.30, 1.52, .012, decorative),
  plant: prop("Potted rubber plant", "Decor", .42, .42, .86, decorative),
  snakePlant: prop("Potted snake plant", "Decor", .36, .36, 1.02, decorative),
  parlorPalm: prop("Potted parlor palm", "Decor", .62, .62, 1.35, decorative),
  artwork: prop("Framed print", "Decor", .72, .045, .50, decorative),
  entryBench: prop("Entry bench and cubbies", "Living", .94, .36, .75),
  floorLamp: prop("Shaded floor lamp", "Lighting", .31, .31, 1.60,
    { ...decorative, light: light(1.45, 2.55, "#ffd397", .83) }),
  tableLamp: prop("Ceramic table lamp", "Lighting", .28, .28, .55,
    { solid:false, light: light(.46, 1.65, "#ffbd77", .70) }),
  wallSconce: prop("Frosted wall sconce", "Lighting", .24, .18, .35,
    { solid:false, light: light(.20, 1.70, "#ffdfaa", .66) }),
  utilityLamp: prop("Garage strip light", "Lighting", .58, .18, .16,
    { solid:false, light: light(.05, 2.55, "#e3f4d8", .75) }),
  kitchenRun: prop("Kitchen worktop and cabinets", "Kitchen", 2.55, .61, 1.52),
  fridge: prop("Enamel refrigerator", "Kitchen", .66, .67, 1.64),
  diningSet: prop("Dining table with tucked chairs", "Kitchen", 1.86, 1.64, .76),
  bed: prop("Made double bed", "Bedroom", 1.53, 1.96, .90),
  nightstand: prop("Bedside cabinet", "Bedroom", .46, .43, .49),
  dresser: prop("Dresser", "Bedroom", 1.02, .42, .86),
  wardrobe: prop("Wardrobe", "Bedroom", 1.12, .58, 1.92),
  storageShelf: prop("Storage shelving", "Utility", .88, .40, 1.65),
  vanity: prop("Vanity, basin and mirror", "Bathroom", .74, .48, 1.30),
  toilet: prop("Porcelain toilet", "Bathroom", .43, .63, .77),
  shower: prop("Shower stall", "Bathroom", .85, .85, 1.88),
  workbench: prop("Pegboard workbench", "Garage", 1.46, .56, 1.67),
  garageRack: prop("Utility shelves", "Garage", .90, .39, 1.52),
  toolChest: prop("Rolling tool chest", "Garage", .59, .40, .96),
  garageMat: prop("Parking mat", "Garage", 2.15, 3.40, .013, decorative),
  washerDryer: prop("Washer and dryer", "Utility", 1.23, .62, .98),
  tackleRack: prop("Rod rack and tackle shelf", "Living", .80, .29, 1.92),
  boatingBoard: prop("Tide chart and family snapshots", "Decor", .87, .08, .63, decorative),
  dockCrate: prop("Dock crate and folded life vest", "Living", .49, .38, .46),
  boxFan: prop("Aqua box fan", "Utility", .44, .24, .46, decorative),
  trailerBench: prop("Patched motorhome bench", "Living", 1.55, .65, .87),
  trailerBunk: prop("Sagging trailer bunk", "Bedroom", .96, 1.47, .57),
  trailerGalley: prop("Grimy compact trailer galley", "Kitchen", 1.81, .56, 1.52),
  trailerTV: prop("Old CRT on a milk crate", "Living", .57, .40, .87),
  trailerDash: prop("Parked motorhome dashboard", "Utility", 2.04, .33, .77),
  trailerLaundry: prop("Slumped laundry basket", "Utility", .54, .38, .42),
  trailerTrash: prop("Overfilled trailer trash", "Utility", .37, .38, .49, decorative),
  trailerLitter: prop("Flattened floor litter", "Decor", .76, .56, .095, decorative),
  patioSet: prop("Lanai chairs and side table", "Porch", 1.45, 1.43, .80),
  // Shared service and industrial furniture. The same mesh and footprint
  // work in commercial interiors, residential storage and future locations.
  palletStack: prop("Pallet with taped cartons", "Industrial", 1.28, 1.18, 1.78),
  steelShelf: prop("Loaded steel shelving", "Industrial", 1.48, .50, 1.86),
  steelCabinet: prop("Industrial locker cabinet", "Industrial", .89, .48, 1.80),
  serviceCounter: prop("Service counter", "Service", 1.74, .67, 1.10),
  officeDesk: prop("Desk with papers and terminal", "Office", 1.45, .69, 1.16),
  officeChair: prop("Vinyl swivel chair", "Office", .56, .57, .98),
  fileCabinet: prop("Metal filing drawers", "Office", .51, .57, 1.30),
  oilDrum: prop("Painted steel drum", "Industrial", .58, .58, .90),
  plasticTotes: prop("Stacked plastic totes", "Industrial", .78, .56, .85),
  handTruck: prop("Hand truck with carton", "Industrial", .51, .58, 1.18),
  fishCrates: prop("Fish trays on a pallet", "Industrial", 1.05, .77, .82),
  packingTable: prop("Stainless packing table", "Industrial", 1.60, .74, 1.10),
  coldCabinet: prop("Tall commercial cooler", "Service", .90, .72, 1.95),
  utilitySink: prop("Stainless wash station", "Industrial", .88, .60, 1.30),
  serviceCart: prop("Rolling utility cart", "Service", .80, .46, .98),
  boatCradle: prop("Small boat on workshop cradle", "Marine", 1.85, 3.85, 1.48),
  engineStand: prop("Workshop engine stand", "Garage", .75, .69, 1.08),
  carLift: prop("Empty low-rise vehicle service platform", "Garage", 2.55, 4.30, .24, decorative),
  tireRack: prop("Stacked tires on steel rack", "Garage", 1.26, .54, 1.25),
  hotelReception: prop("Art Deco reception desk", "Service", 2.65, .86, 1.24),
  luggageCart: prop("Brass luggage trolley", "Service", .73, .52, 1.52),
  baitFreezer: prop("Insulated chest freezer", "Service", 1.03, .54, .84),
  noticeBoard: prop("Pinned notices and clipboard", "Decor", .97, .10, .65, decorative),
  wallVent: prop("Louvered wall vent", "Industrial", .74, .12, .50, decorative),
  serviceStrip: prop("Caged fluorescent fixture", "Lighting", 1.42, .20, .23,
    { solid:false, light:light(.08,3.4,"#cde7f0",.82) }),
  floorDrain: prop("Recessed floor drain", "Industrial", .54, .42, .012, decorative),
  shutterPanel: prop("Ribbed industrial shutter", "Industrial", 2.7, .13, 2.65, decorative),
  casinoSlot: prop("Retro slot machine", "Casino", .72, .70, 1.63, {variant:"flamingo"}),
  casinoRouletteTable: prop("Roulette table and wheel", "Casino", 2.44, 1.32, .88),
  casinoBlackjackTable: prop("Blackjack table", "Casino", 2.08, 1.16, .86),
  casinoPokerTable: prop("Poker table", "Casino", 2.26, 1.47, .86),
  casinoBaccaratTable: prop("Baccarat table", "Casino", 2.42, 1.34, .89),
  casinoCrapsTable: prop("Craps table", "Casino", 2.86, 1.49, 1.01),
  casinoChips: prop("Cards and stacked casino chips", "Casino", .29, .26, .067, decorative),
  casinoStool: prop("Velvet casino stool", "Casino", .42, .42, .55),
  casinoCashier: prop("Casino cashier desk", "Casino", 2.75, .80, .99),
  casinoStair: prop("Art Deco casino staircase", "Casino", 1.73, 4.20, 2.72),
  casinoPendant: prop("Art Deco casino pendant", "Casino", .61, .61, .35, decorative),
  casinoLantern: prop("Amber casino entry lantern", "Casino", .34, .34, .45, decorative),
  casinoUplight: prop("Casino planter uplight", "Casino", .17, .17, .14, decorative),
  casinoMezzanine: prop("Art Deco mezzanine and brass rails", "Casino", 5.30, 4.60, .24, decorative),

  steelColumn: prop("Structural steel I-column", "Architecture", .48, .48, 6.2),
  steelGirder: prop("Exposed steel roof girder", "Architecture", 8.4, .35, .36, decorative),
  mezzanineDeck: prop("Steel mezzanine deck and guardrails", "Architecture", 5.30, 4.60, .28, decorative),
  steelStair: prop("Steel industrial staircase", "Architecture", 1.45, 4.75, 3.05),
  pawnSafe: prop("Steel combination safe", "Service", 1.14, .86, 1.45),
  collectionDisplay: prop("Display case", "Retail", 1.8, .74, 1.15),
  collectionPanel: prop("Interpretive display", "Retail", 2.4, .09, 1.05, decorative),
  clothesRack: prop("Clothing rack", "Retail", 2.3, .66, 1.7),
  clothesMannequin: prop("Dress mannequin", "Retail", .56, .51, 1.68),
  collectionMirror: prop("Fitting mirror", "Retail", 1.4, .10, 2.04, decorative),


});

// Placed instances reference a stable type, not a mesh. Position, rotation,
// color and (when a room needs it) dimensions can be overridden per instance.
export function homePropSpec(placement) {
  if (!placement || !Object.hasOwn(HOME_PROP_CATALOG, placement.type)) return null;
  return { ...HOME_PROP_CATALOG[placement.type], ...placement };
}

// Leave room to brush past foliage and seat edges without moving the art.
const baseScale = {
  casinoStool: .65, nightCafeChair: .7, officeChair: .75,
  aqFernGarden: .55, aqBasaltPlanter: .8,
};
export function homePropCollisionSpec(placement) {
  const spec = homePropSpec(placement);
  const scale = baseScale[spec?.type];
  if (scale) {
    spec.w *= scale;
    spec.d *= scale;
  }
  return spec;
}
export const isHomeTelevision=type=>type==="mediaConsole" || type==="trailerTV";

// Local contacts on the actual front stove ring and sink basin. Both the
// furniture mesh and the visitor use these metre offsets.
export function homeKitchenContacts({type,w,d,h}) {
  if(type==="trailerGalley")return {
    pan:{x:w*.23-.12,y:.919,z:.12},sink:{x:-w*.245,y:.93,z:.098},
    prep:{x:.015,y:.875,z:.105},flow:{x:-w*.245,y0:.910,y1:1.005,z:-.069},
  };
  if(type==="kitchenRun")return {
    pan:{x:w*.31-Math.min(w*.057,.128),y:h*.62*1.024,z:.035+d*.145},
    sink:{x:-w*.11,y:h*.62*.985+.034,z:d*.14},
    prep:{x:-w*.36,y:h*.62*.997+.013,z:Math.max(.045,d*.29)},
    flow:{x:-w*.11,y0:h*.62*.992,y1:h*.62*1.12-.017,z:-d*.102},
  };
  return null;
}

// Upgraded rooms use genuinely wall-mounted sconces, prints and garage
// task lights. Put the mounting face on the nearest wall and keep upper
// wall fixtures in the same cutaway visibility group as that wall.
export function mountHomeFixture(p,walls,localCutaway=false) {
  const mountY={artwork:1.21,wallSconce:1.43,utilityLamp:1.82}[p.type];
  if(mountY===undefined||p.y!==undefined)return p;
  let best;
  const facing=[Math.sin(p.heading??0),Math.cos(p.heading??0)];
  for(const w of walls){
    if(w.entryDoor||w.garageDoor||w.door||w.kind==="rail"||w.kind==="screen"||w.kind==="sill")continue;
    const dx=w.x2-w.x1,dz=w.z2-w.z1,length=Math.hypot(dx,dz);
    if(length<p.w+.08)continue;
    let nx=-dz/length,nz=dx/length;
    if(Math.abs(nx*facing[0]+nz*facing[1])<.8)continue;
    // The fixture is on the prop's actual side of the wall, even when an
    // original garage strip-light placement has the opposite facing.
    if(nx*(p.x-w.x1)+nz*(p.z-w.z1)<0){nx=-nx;nz=-nz;}
    const raw=((p.x-w.x1)*dx+(p.z-w.z1)*dz)/(length*length);
    const t=Math.max(p.w*.54/length,Math.min(1-p.w*.54/length,raw));
    const x=w.x1+t*dx,z=w.z1+t*dz;
    const distance=Math.hypot(x-p.x,z-p.z);
    if(distance>.58||best&&distance>=best.distance)continue;
    best={w,x,z,nx,nz,distance};
  }
  if(!best)return p;
  const {w,x,z,nx,nz}=best;
  const outer=w.kind!=="partition", offset=(outer?.145:.115)/2+p.d/2+.012;
  return {...p,x:x+nx*offset,z:z+nz*offset,heading:Math.atan2(nx,nz),
    y:outer||localCutaway?Math.min(mountY,w.height-p.h-.09):Math.min(mountY,1-p.h-.06),
    ...(localCutaway?{mountWall:w}:outer?{cutawayFixture:{normalX:-nx,normalZ:-nz}}:{})};
}
