// Art-review collection only. Deliberately not a shop, traffic, property,
// date-gift or entitlement catalog. No asset is for sale or spawned by this list.
export const HOLIDAY_2026 = Object.freeze([
  {id:"xmas-countash-noel",name:"Countash Noel",kind:"car",line:"Candy-red ’80s exotica · champagne details",module:"exotics"},
  {id:"xmas-skyline-arctic",name:"Skyline Arctic",kind:"car",line:"Ice-blue tuner · crystalline racing accents",module:"exotics"},
  {id:"xmas-mistletoe-lowrider",name:"Mistletoe Lowrider",kind:"car",line:"Emerald custom cruiser · ivory and gold",module:"classics"},
  {id:"xmas-santas-getaway",name:"Santa’s Getaway",kind:"car",line:"Vintage getaway car · festive cargo",module:"classics"},
  {id:"xmas-holly-palms",name:"Holly Palms Estate",kind:"home",line:"Mediterranean Christmas · resort-level tropical luxury",module:"mansion"},
  {id:"xmas-candy-bungalow",name:"Candy Cane Bungalow",kind:"home",line:"Coastal cottage · coral, cream and Christmas charm",module:"homes"},
  {id:"xmas-santas-hideout",name:"Santa’s Hideout",kind:"home",line:"Florida trailer · wonderfully excessive decorations",module:"homes"},
  {id:"xmas-velvet-kiss",name:"Velvet Kiss",kind:"dress",line:"Rich burgundy eveningwear · velvet tailoring",module:"dresses"},
  {id:"xmas-champagne-christmas",name:"Champagne Christmas",kind:"dress",line:"Shimmering cocktail dress · sculptural gold",module:"dresses"},
  {id:"xmas-mistletoe-muse",name:"Mistletoe Muse",kind:"dress",line:"Emerald satin · refined gold jewelry",module:"dresses"},
].map(Object.freeze));

export function holiday2026Asset(id) { return HOLIDAY_2026.find(asset=>asset.id===id) ?? null; }

// Public seasonal preview: homes are deliberately not included. No prices or purchase rights.
export const HOLIDAY_2026_SHOWROOM = Object.freeze(HOLIDAY_2026.filter(asset => asset.kind === "car" || asset.kind === "dress"));
