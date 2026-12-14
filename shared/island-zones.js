// Painted zoning for island maps: a coarse grid of cells, each tagged with
// a building category (rich, trailer, hotels, shops, ...). The map editor
// paints it with a brush; road auto-populate (Add Residential / Add
// Commerce) samples the zone under each lot and only picks buildings from
// that category. Unpainted cells keep the old random-mix behavior.
//
// Stored in the island map JSON as:
//   zones: { cell: 8, cells: { "cx,cz": "rich", ... } }
// cx/cz are integer cell coordinates (world x = cx * cell .. (cx+1) * cell).

export const ZONE_CELL_SIZE = 8;
export const MAX_ZONE_CELLS = 20000;

// Zone id === building category id in buildings3d/recipes.js
// (BUILDING_CATEGORIES), so a zone directly selects a building pool.
// `mode` says which road auto-populate button honors the zone.
export const ZONE_TYPES = [
  // These bands are hand-authored, not candidates for road auto-populate.
  { id: "civic", label: "Civic Services / Public Lots", color: "#668dff", mode: "reserved" },
  { id: "greenbelt", label: "Greenbelt / Keep Open", color: "#539a58", mode: "reserved" },
  { id: "industrial", label: "Industrial Yard / Keep Clear", color: "#b79262", mode: "reserved" },
  { id: "rich", label: "Rich — Mansions", color: "#ffd34d", mode: "residential" },
  { id: "family", label: "Family Homes", color: "#57d977", mode: "residential" },
  { id: "stilt", label: "Stilt / Waterfront", color: "#4dd8ff", mode: "residential" },
  { id: "trailer", label: "Trailer Park", color: "#ff9e2e", mode: "residential" },
  { id: "hotels", label: "Hotels / Tourism", color: "#ff2e88", mode: "commerce" },
  { id: "commercial", label: "Commercial", color: "#7a5cff", mode: "commerce" },
  { id: "shops", label: "Small Shops / Stands", color: "#ff5a2e", mode: "commerce" },
  { id: "marina", label: "Marina / Boatyard", color: "#2dd4bf", mode: "commerce" },
];

export const ZONE_BY_ID = Object.fromEntries(ZONE_TYPES.map((z) => [z.id, z]));

export function emptyZones() {
  return { cell: ZONE_CELL_SIZE, cells: {} };
}

export function zoneCellKey(cx, cz) {
  return `${cx},${cz}`;
}

// Validate + clean a raw zones object from map JSON. Returns null when
// there is nothing painted (so maps without zoning stay byte-identical).
export function normalizeZones(raw) {
  if (!raw || typeof raw !== "object" || !raw.cells || typeof raw.cells !== "object") return null;
  const cell = Number(raw.cell) > 0 ? Number(raw.cell) : ZONE_CELL_SIZE;
  const cells = {};
  let count = 0;
  for (const [key, zoneId] of Object.entries(raw.cells)) {
    if (count >= MAX_ZONE_CELLS) break;
    if (!ZONE_BY_ID[zoneId]) continue;
    const m = /^(-?\d+),(-?\d+)$/.exec(key);
    if (!m) continue;
    const cx = Number(m[1]);
    const cz = Number(m[2]);
    if (Math.abs(cx) > 200 || Math.abs(cz) > 200) continue;
    cells[zoneCellKey(cx, cz)] = zoneId;
    count++;
  }
  if (!count) return null;
  return { cell, cells };
}

export function zoneAt(zones, x, z) {
  if (!zones?.cells) return null;
  const cell = zones.cell || ZONE_CELL_SIZE;
  const key = zoneCellKey(Math.floor(x / cell), Math.floor(z / cell));
  return zones.cells[key] || null;
}

// Paint (zoneId) or erase (null) every cell whose center is within
// `radius` of (x, z). Mutates zones.cells; returns how many cells changed.
export function paintZoneCells(zones, x, z, radius, zoneId) {
  if (!zones) return 0;
  zones.cells ??= {};
  const cell = zones.cell || ZONE_CELL_SIZE;
  const minCx = Math.floor((x - radius) / cell);
  const maxCx = Math.floor((x + radius) / cell);
  const minCz = Math.floor((z - radius) / cell);
  const maxCz = Math.floor((z + radius) / cell);
  let changed = 0;
  for (let cx = minCx; cx <= maxCx; cx++) {
    for (let cz = minCz; cz <= maxCz; cz++) {
      const centerX = (cx + 0.5) * cell;
      const centerZ = (cz + 0.5) * cell;
      if (Math.hypot(centerX - x, centerZ - z) > radius) continue;
      const key = zoneCellKey(cx, cz);
      if (zoneId) {
        if (zones.cells[key] !== zoneId) {
          zones.cells[key] = zoneId;
          changed++;
        }
      } else if (key in zones.cells) {
        delete zones.cells[key];
        changed++;
      }
    }
  }
  return changed;
}

export function zoneCellCount(zones) {
  return zones?.cells ? Object.keys(zones.cells).length : 0;
}
