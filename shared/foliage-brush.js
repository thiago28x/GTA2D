export const MEADOW_GRASS_TYPE = "grass:meadow";
export const MEADOW_CLUMP_RADIUS = 2.40; // includes the static blade lean
export const MEADOW_GRID = 2.35;
const ROW_STEP = Math.sqrt(3) / 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hash = (x, z) => {
  let n = Math.imul(x, 73856093) ^ Math.imul(z, 19349663);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

export const meadowBrushSpacing = radius => radius <= MEADOW_CLUMP_RADIUS
  ? Math.max(.32, radius * .72) : MEADOW_GRID;

export function meadowGridKey(x, z, spacing = MEADOW_GRID) {
  const row = Math.round(z / (spacing * ROW_STEP));
  return Math.round(x / spacing - (row & 1) * .5) + ":" + row;
}

// A sunflower distribution with a soft organic perimeter. This controls the
// saved patch's tuft layout so neighboring clumps overlap into a continuous carpet.
export function meadowBladeRoots(count) {
  return Array.from({ length: count }, (_, i) => {
    const angle = i * GOLDEN_ANGLE + .21 * Math.sin(i * 17.14);
    const spread = Math.sqrt((i + .42) / count);
    const profile = .94 + .052 * Math.sin(angle * 3 + .45) + .044 * Math.sin(angle * 5 - 1.3);
    const r = 2.12 * spread * profile;
    return [r * Math.cos(angle), r * Math.sin(angle), 1 - .32 * clamp((spread - .72) / .28, 0, 1)];
  });
}

// Clicks with a small brush center one clump exactly under the cursor. For
// larger sweeps, jitter a staggered lattice and gently feather edge clumps
// as they approach the brush perimeter without leaving tiny isolated specks.
export function forEachMeadowDab(from, to, radius, visit) {
  const dx = to.x - from.x, dz = to.z - from.z, length2 = dx * dx + dz * dz;
  const spacing = meadowBrushSpacing(radius);
  if (radius <= MEADOW_CLUMP_RADIUS) {
    const scale = clamp(radius / MEADOW_CLUMP_RADIUS, .35, 1);
    const count = Math.ceil(Math.sqrt(length2) / spacing);
    if (!count) {
      visit(to.x, to.z, meadowGridKey(to.x, to.z, spacing), scale, hash(Math.round(to.x * 10), Math.round(to.z * 10)));
    } else {
      for (let i = 1; i <= count; i++) {
        const x = from.x + dx * i / count, z = from.z + dz * i / count;
        visit(x, z, meadowGridKey(x, z, spacing), scale, hash(Math.round(x * 10), Math.round(z * 10)));
      }
    }
    return;
  }

  const rowStep = spacing * ROW_STEP, pad = spacing * .18;
  const minZ = Math.ceil((Math.min(from.z, to.z) - radius - pad) / rowStep);
  const maxZ = Math.floor((Math.max(from.z, to.z) + radius + pad) / rowStep);
  for (let iz = minZ; iz <= maxZ; iz++) {
    const offset = (iz & 1) * .5;
    const minX = Math.ceil((Math.min(from.x, to.x) - radius - pad) / spacing - offset);
    const maxX = Math.floor((Math.max(from.x, to.x) + radius + pad) / spacing - offset);
    for (let ix = minX; ix <= maxX; ix++) {
      const random = hash(ix, iz);
      const x = (ix + offset) * spacing + (random * 2 - 1) * pad;
      const z = iz * rowStep + (hash(iz, ix - 101) * 2 - 1) * pad;
      const t = length2 ? clamp(((x - from.x) * dx + (z - from.z) * dz) / length2, 0, 1) : 0;
      const room = radius - Math.hypot(x - from.x - dx * t, z - from.z - dz * t);
      const scale = Math.min(1, (room - .18 * random) / MEADOW_CLUMP_RADIUS);
      if (scale >= .45) visit(x, z, ix + ":" + iz, scale, random);
    }
  }
}

export const FOLIAGE_BRUSH_TYPES=Object.freeze(["palm","leafy","poinciana","cluster","bush","grass"]);

// Uniform area sampling for a brush dab. Callers own the clearance policy.
export function sampleFoliageBrush(x,z,radius,{random=Math.random,snap=n=>n,palette=FOLIAGE_BRUSH_TYPES}={}){
 const angle=random()*Math.PI*2,distance=Math.sqrt(random())*radius;
 return {x:snap(x+Math.cos(angle)*distance),z:snap(z+Math.sin(angle)*distance),
   type:palette[Math.floor(random()*palette.length)],seed:1+Math.floor(random()*100000),rotY:random()*Math.PI*2};
}

// Region IDs identify the source palette, independent of the map being painted.
const palm = id => "foliage:palm-" + id;
export const REGION_TREE_BRUSHES = Object.freeze({
  "vice-key-1": [palm("vk-coconut"), palm("windward-arc"), palm("poolside-pop"), "leafy", "poinciana"],
  "mangrove-bay-2": ["mangrove-tree", "bay-black-mangrove", "bay-cypress", "bay-buttonwood", "bay-sea-grape", "bay-gumbo-limbo"],
  "rust-harbor-3": ["rust-shore-pine", "rust-black-spruce", "rust-blue-spruce", "rust-balsam-fir", "rust-tamarack", "rust-oak", "rust-poplar"],
  "pelican-strip-4": [palm("windward-surf"), palm("windward-low-lean"), palm("vk-coconut"), "bay-sea-grape"],
  "coral-heights-5": ["poinciana", "bay-gumbo-limbo", "leafy", "bay-buttonwood", palm("poolside-pop")],
  "neon-marina-6": [palm("paper-lagoon"), palm("windward-arc"), palm("retro-sunset"), "bay-buttonwood"],
  "sunset-blvd-7": [palm("retro-sunset"), palm("windward-s-bend"), "poinciana", "leafy"],
  "starlight-isle-8": [palm("poolside-pop"), palm("paper-lagoon"), palm("vk-coconut"), "poinciana"],
  "emerald-keys-9": ["mangrove-tree", "bay-sea-grape", "bay-black-mangrove", palm("windward-surf"), palm("windward-low-lean")],
  "miami-core-10": ["leafy", "bay-gumbo-limbo", "poinciana", palm("vk-coconut"), palm("retro-sunset")],
});
