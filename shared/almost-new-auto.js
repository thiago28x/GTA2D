export const ALMOST_NEW_AUTO = Object.freeze({
  lotW: 24, lotD: 19, bodyW: 17.4, bodyD: 6.4, bodyZ: -4.95,
  displayW: 2.74, displayD: 4.5, displayZ: 2.65,
  displayX: Object.freeze([-6.25, 0, 6.25]),
});

// The old mockups sat 0.26 m back from the centre of the display bases.
export const almostNewAutoSpots = ALMOST_NEW_AUTO.displayX.map((x, i) => ({
  id: `display-bay-${i + 1}`,
  label: `Display Bay ${i + 1}`,
  offset: [x, ALMOST_NEW_AUTO.displayZ - 0.26],
  headingOffset: 0,
  allowedCategories: ["beater"],
  allowedModels: [],
  spawnChance: 1,
  respawnDelay: 60,
}));

export function almostNewAutoBodyParts(scale = 1) {
  const {lotW,bodyW,bodyD,bodyZ}=ALMOST_NEW_AUTO;
  const part=(x,z,w,d)=>({x:x*scale,z:z*scale,halfW:w*scale/2,halfD:d*scale/2,heading:0});
  return [
    part(0,bodyZ,bodyW,bodyD),
    part(-lotW/2+.68,5.4,.42,.47),
  ];
}
