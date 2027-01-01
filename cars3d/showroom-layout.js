// Viewer-only groupings: the shared catalog and spawn rules are unchanged.
export const SHOWROOM_LOTS = [
  ["economy", "Economy & Beaters", 6, ["economy", "sedan"]],
  ["fast", "Fast Cars", 7, ["sports", "exotic", "hypercar"]],
  ["offroad", "SUVs & Off-Road", 4, ["offroad"]],
  ["classics", "Classics & Luxury", 4, ["classic", "luxury"]],
  ["work", "Trucks & Work Vehicles", 7, ["utility", "heavy"]],
  ["service", "Emergency & Service", 4, ["emergency"]],
  ["bikes", "Bikes & Karts", 4, ["motorcycle", "bicycle", "kart"]],
  ["watercraft", "Watercraft", 3, ["watercraft"]],
  ["aircraft", "Planes & Helicopters", 3, ["aircraft"]],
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
    // Cars with a detailed show model get a double-width bay: detailed and
    // low-poly versions park side by side.
    const slotWidth = (e) => e.detailed ? e.meta.width * 2 + 0.55 : Math.max(1.9, e.meta.width);
    const colWidths = Array.from({ length: columns }, (_, col) =>
      Math.max(...group.filter((_, idx) => idx % columns === col).map(slotWidth)) + 0.85);
    const width = colWidths.reduce((a, b) => a + b, 0) + pad * 2;
    return { ...def, group, columns, stepX, colWidths, depth: rows * stepX + header + pad, width };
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
      const before = lot.colWidths.slice(0, col).reduce((a, b) => a + b, 0);
      return { entry,
        x: minX + header + row * lot.stepX + (lot.stepX - 1.5) / 2,
        z: maxZ - pad - before - lot.colWidths[col] / 2,
      };
    });
    return { ...lot, minX, maxZ, placements };
  });
}
