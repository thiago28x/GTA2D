// Shared, versioned furnishing definitions. Footprints are metres; local +Z
// faces the room. Keep visual recipes out of this module: server movement and
// editor tools can consume the same metadata without a renderer.
export const HOME_PROP_CATALOG_VERSION = 2;

const prop = (label, category, w, d, h, extra = {}) =>
  Object.freeze({ label, category, w, d, h, solid: true, ...extra });
const decorative = { solid: false };
const light = (y, radius, color, strength) => Object.freeze({ y, radius, color, strength });

export const HOME_PROP_CATALOG = Object.freeze({
  sofa: prop("Three-seat sofa", "Living", 2.12, .82, .85),
  loungeChair: prop("Lounge chair", "Living", .84, .78, .81),
  coffeeTable: prop("Coffee table", "Living", 1.10, .56, .38),
  mediaConsole: prop("TV and stereo cabinet", "Living", 1.30, .39, 1.14),
  bookshelf: prop("Bookshelf", "Living", .94, .29, 1.48),
  rug: prop("Woven area rug", "Decor", 2.30, 1.52, .012, decorative),
  plant: prop("Potted rubber plant", "Decor", .42, .42, .86),
  snakePlant: prop("Potted snake plant", "Decor", .36, .36, 1.02),
  parlorPalm: prop("Potted parlor palm", "Decor", .62, .62, 1.35),
  artwork: prop("Framed print", "Decor", .72, .045, .50, decorative),
  entryBench: prop("Entry bench and cubbies", "Living", .94, .36, .75),
  floorLamp: prop("Shaded floor lamp", "Lighting", .31, .31, 1.60,
    { light: light(1.45, 2.55, "#ffd397", .83) }),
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
  boxFan: prop("Aqua box fan", "Utility", .44, .24, .46),
  trailerBench: prop("Patched motorhome bench", "Living", 1.55, .65, .87),
  trailerBunk: prop("Sagging trailer bunk", "Bedroom", .96, 1.47, .57),
  trailerGalley: prop("Grimy compact trailer galley", "Kitchen", 1.81, .56, 1.52),
  trailerTV: prop("Old CRT on a milk crate", "Living", .57, .40, .87),
  trailerDash: prop("Parked motorhome dashboard", "Utility", 2.04, .33, .77),
  trailerLaundry: prop("Slumped laundry basket", "Utility", .54, .38, .42),
  trailerTrash: prop("Overfilled trailer trash", "Utility", .37, .38, .49),
  trailerLitter: prop("Flattened floor litter", "Decor", .76, .56, .095, decorative),
  patioSet: prop("Lanai chairs and side table", "Porch", 1.45, 1.43, .80),
});

// Placed instances reference a stable type, not a mesh. Position, rotation,
// color and (when a room needs it) dimensions can be overridden per instance.
export function homePropSpec(placement) {
  if (!placement || !Object.hasOwn(HOME_PROP_CATALOG, placement.type)) return null;
  return { ...HOME_PROP_CATALOG[placement.type], ...placement };
}
