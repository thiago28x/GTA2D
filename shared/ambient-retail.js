// This is a place-specific exchange, not a crowd that can appear at
// every building whose category happens to be commercial.
const anchors={
  "vice-key-1": new Map([["house:vicelaurelboutique","fashion"]]),
  "mangrove-bay-2": new Map([["house:mb-bait","bait"]]),
  "rust-harbor-3": new Map([["house:rh-pawn","pawn"]]),
};

export function ambientRetailTheme(regionId,placedAsset){
  if(typeof placedAsset!=="string"||!Object.hasOwn(anchors,regionId))return null;
  return anchors[regionId].get(placedAsset.toLowerCase())??null;
}
