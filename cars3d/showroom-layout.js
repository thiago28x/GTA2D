// Viewer-only groupings: the shared catalog and spawn rules are unchanged.
export const SHOWROOM_LOTS = [
  ["economy", "Economy & Beaters", 6, ["economy", "sedan"]],
  ["fast", "Fast Cars", 7, ["sports", "exotic", "hypercar"]],
  ["offroad", "SUVs & Off-Road", 4, ["offroad"]],
  ["classics", "Classics & Luxury", 4, ["classic", "luxury"]],
  ["work", "Trucks & Work Vehicles", 7, ["utility", "heavy"]],
  ["service", "Emergency & Service", 4, ["emergency"]],
  ["bikes", "Bikes & Karts", 4, ["motorcycle", "bicycle", "kart"]],
  ["air-sea", "Boats & Aircraft", 3, ["watercraft", "aircraft"]],
  ["special", "Specials", 4, ["special"]],
].map(([id, label, columns, categories]) => ({ id, label, columns, categories }));

const overrides = new Map(Object.entries({
  opalaDiplomata: "economy", silverLuxurySedan: "classics", yellowTaxiCab: "service",
  brownSUV: "offroad", pickupTruck: "offroad", cybertruck: "offroad", saveiro: "offroad",
  golfCart: "bikes", flintstoneCar: "special", ectoWagon: "special",
  mysteryMachine: "special", aTeamVan: "special",
}));

export function showroomLotFor({ carId, category }) {
  return overrides.get(carId) ?? SHOWROOM_LOTS.find(lot => lot.categories.includes(category))?.id ?? "special";
}

// X goes down the overhead view and -Z goes right. Leave extra space ahead
// of each bumper for the two rows of district swatches.
export function buildShowroomLayout(entries) {
  const aisle = 3, pad = 1.15, header = 2.8, lotColumns = 3;
  const buckets = new Map(SHOWROOM_LOTS.map(lot => [lot.id, []]));
  for (const entry of entries) buckets.get(showroomLotFor(entry)).push(entry);
  const lots = SHOWROOM_LOTS.filter(lot => buckets.get(lot.id).length).map(def => {
    const group = buckets.get(def.id);
    const columns = Math.min(def.columns, group.length);
    const rows = Math.ceil(group.length / columns);
    const stepX = Math.max(3, ...group.map(e => e.meta.length)) + 2.15;
    const stepZ = Math.max(1.9, ...group.map(e => e.meta.width)) + 0.85;
    return { ...def, group, columns, stepX, stepZ, depth: rows * stepX + header + pad, width: columns * stepZ + pad * 2 };
  });
  const widths = Array(lotColumns).fill(0), depths = Array(Math.ceil(lots.length / lotColumns)).fill(0);
  lots.forEach((lot, i) => {
    widths[i % lotColumns] = Math.max(widths[i % lotColumns], lot.width);
    depths[Math.floor(i / lotColumns)] = Math.max(depths[Math.floor(i / lotColumns)], lot.depth);
  });
  const offset = (sizes, i) => sizes.slice(0, i).reduce((a,b) => a + b, 0) + i * aisle;
  const totalWidth = offset(widths, widths.length) - aisle;
  return lots.map((lot, i) => {
    const minX = offset(depths, Math.floor(i / lotColumns));
    const maxZ = totalWidth / 2 - offset(widths, i % lotColumns);
    const placements = lot.group.map((entry, idx) => {
      const col = idx % lot.columns, row = Math.floor(idx / lot.columns);
      const rowCount = Math.min(lot.columns, lot.group.length - row * lot.columns);
      return { entry,
        x: minX + header + row * lot.stepX + (lot.stepX - 1.5) / 2,
        z: maxZ - lot.width / 2 + ((rowCount - 1) / 2 - col) * lot.stepZ,
      };
    });
    return { ...lot, minX, maxZ, placements };
  });
}
