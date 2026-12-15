import { expect, test } from "bun:test";
import { getRoadLayout } from "../../shared/road-furniture.js";
import { getSidewalkSpec } from "../../shared/road-network.js";
import { landHeight, onCustomLand } from "../../shared/island-math.js";
import { buildIslandStaticLayout, getAssetApproxSize } from "../../shared/island-layout.js";
import { trafficRoadSegments } from "../../shared/traffic-roads.js";
import { protectionAt } from "../../shared/island-zones.js";
import { loadRegionMap } from "../world/map-loader.js";

const expectedRoads = {
  "vice-key-1": ["north-ridge"],
  "mangrove-bay-2": ["cove-ridge", "lowbank"],
  "rust-harbor-3": ["south-harrow", "freight-relief"],
  "pelican-strip-4": ["north-connector"],
  "coral-heights-5": ["north-terrace", "south-link"],
};

for (const [region, roadNames] of Object.entries(expectedRoads)) {
  test(region + " has dry, unobstructed new avenues connected to traffic in both directions", () => {
    const map = loadRegionMap(region);
    const { sampledRoads, junctions } = getRoadLayout(map);
    const { colliders } = buildIslandStaticLayout({ map });
    const lanes = trafficRoadSegments(map, colliders);
    const arterial = sampledRoads.filter(r => r.id.startsWith("arterial-"));
    expect(arterial.map(r => r.id.slice("arterial-".length))).toEqual(roadNames);

    for (const { id, road, width, samples } of arterial) {
      expect(road.type, road.name).toBe("avenue");
      const linked = junctions.filter(j => j.arms.some(a => a.roadId === id) && j.arms.some(a => a.roadId !== id));
      // Engine pad locations may be shifted slightly to merge adjacent junctions.
      for (const p of [samples[0], samples.at(-1)]) {
        expect(linked.some(j => Math.hypot(j.x - p[0], j.z - p[1]) < 7), road.name).toBe(true);
      }
      const legs = lanes.filter(l => l.corridor === id);
      expect(legs.length, road.name).toBeGreaterThanOrEqual(2);
      expect(legs.every(l => l.from.kind === "intersection" && l.to.kind === "intersection"), road.name).toBe(true);
      expect(legs.every(l => legs.some(other => other.from.id === l.to.id && other.to.id === l.from.id)), road.name).toBe(true);

      const half = width / 2 + (getSidewalkSpec(road.sidewalk)?.extraWidth || 0) / 2;
      for (let i = 1; i < samples.length; i++) {
        const [ax, az] = samples[i - 1];
        const [bx, bz] = samples[i];
        const length = Math.hypot(bx - ax, bz - az);
        if (length < 0.01) continue;
        const nx = (az - bz) / length, nz = (bx - ax) / length;
        const grade = Math.abs(landHeight(bx, bz, map) - landHeight(ax, az, map)) / length;
        expect(grade, road.name).toBeLessThan(0.15);
        for (const t of [0, 0.5, 1]) {
          const x = ax + t * (bx - ax), z = az + t * (bz - az);
          for (const shift of [-half, 0, half]) {
            const sx = x + nx * shift, sz = z + nz * shift;
            expect(onCustomLand(sx, sz, 0, map.terrain), road.name).toBe(true);
            expect(protectionAt(map.zones, sx, sz), road.name).toBeFalsy();
          }
        }
      }
    }
  });
}

function solid(entry) {
  const [x, , z] = entry.pos, c = Math.cos(entry.rotY), s = Math.sin(entry.rotY);
  const { halfW, halfD, offsetZ } = getAssetApproxSize(entry.assetType, entry.seed, entry.scale).body;
  return { x: x + s * offsetZ, z: z + c * offsetZ, c, s, halfW, halfD };
}

function overlaps(a, b) {
  return [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]].every(([x, z]) => {
    const extent = q => q.halfW * Math.abs(q.c * x - q.s * z) +
      q.halfD * Math.abs(q.s * x + q.c * z);
    return Math.abs((a.x - b.x) * x + (a.z - b.z) * z) < extent(a) + extent(b) - 0.18;
  });
}

test("key building, frontage and foundry placements stay separate without hiding either asset", () => {
  const cases = {
    "mangrove-bay-2": [
      // The ridge villa was removed in the subsequent map edit. Check separation if it is placed again.
      ["mb-hammock-house-3", "fd-ridge-villa", { optionalSecond: true }],
      ["mb-waterside-shack-1", "mb-reedwater-placard"],
    ],
    "rust-harbor-3": [
      ["rh-east-home-4", "rh-birdcage-radio"],
      ["rh-black-kettle", "rh-black-kettle-stack-a"],
      ["rh-black-kettle", "rh-black-kettle-stack-b"],
      ["rh-cinder-mill", "rh-cinder-stack"],
    ],
  };
  for (const [id, pairs] of Object.entries(cases)) {
    const map = loadRegionMap(id);
    const rows = new Map(map.objects.filter(o => !o.deleted).map(o => [o.id, o]));
    for (const [a, b, { optionalSecond = false } = {}] of pairs) {
      if (optionalSecond && !rows.has(b)) {
        expect(rows.has(a), a).toBe(true);
        continue;
      }
      expect(rows.has(a) && rows.has(b), a + " / " + b).toBe(true);
      expect(overlaps(solid(rows.get(a)), solid(rows.get(b))), a + " / " + b).toBe(false);
    }
  }
});
