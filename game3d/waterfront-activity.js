import { getPierDefs, isOnLandOrBridge } from "../shared/island-math.js";
import { DEFAULT_REGION_ID } from "../shared/regions.js";

// These are scenery actors, not room pedestrians or mission participants.
// Offsets are local to the two authored piers; missing/deleted piers remove
// the activity rather than leaving actors floating over the old coastline.
const SCENES = [
  {
    pier: "vk-coastal-pass-pier-1", range: 57,
    actors: [
      { key: "seagrape-fisher-west", body: "marina_fisher", at: [-0.72, 3.65], direction: -1.1, prop: "rod", deck: true },
      { key: "seagrape-fisher-east", body: "dock_worker", at: [0.68, 4.75], direction: 1.1, prop: "rod", deck: true },
    ],
  },
  {
    pier: "vk-coastal-pass-pier-2", range: 58,
    actors: [
      { key: "sundial-counter", body: "beach_aunt", at: [3.35, -8.55], direction: Math.PI },
      { key: "sundial-walker", body: "resort_sunhat", at: [2.4, -4.219], to: [4.6, -4.219], period: 9 },
      { key: "sundial-surfer", body: "beach_surfer", at: [5.7, -13.32], to: [7.9, -12.75], period: 11.5, prop: "board" },
      { key: "sundial-pier", body: "tropical_dad", at: [0.72, 3.3], direction: 0.85, deck: true },
    ],
  },
];

export function createWaterfrontActivity(regionId, map) {
  if (regionId !== DEFAULT_REGION_ID || !map?.objects?.length) return () => [];
  const defs = getPierDefs(map);
  const scenes = SCENES.flatMap(({ pier: id, actors, range }) => {
    const pier = defs.find((obj) => obj.id === id);
    const record = map.objects.find((obj) => obj.id === id);
    if (!pier || record?.deleted) return [];
    const angle = pier.rotY || 0;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const scale = pier.width / 2.6;
    const point = ([x, z]) => [pier.x + (x * c + z * s) * scale, pier.zCenter + (-x * s + z * c) * scale];
    const shouldStayDry = (v) => isOnLandOrBridge(v[0], v[1], 0.65, map);
    return [{
      x: pier.x, z: pier.zCenter, range,
      actors: actors.flatMap((actor, i) => {
        const at = point(actor.at);
        const to = actor.to && point(actor.to);
        if (!actor.deck && (!shouldStayDry(at) || (to && ![0.25, 0.5, 0.75, 1].every((p) =>
          shouldStayDry([at[0] + (to[0] - at[0]) * p, at[1] + (to[1] - at[1]) * p]))))) return [];
        return [{
          ...actor, at, to, phase: i * 1.9, heading: angle + (actor.direction || 0),
          // The pier's plank tops are 0.06m below the authored origin.
          ...(actor.deck && { floorY: (Number(record.pos?.[1]) || 0) - 0.06 * scale }),
        }];
      }),
    }];
  });

  return (playerX, playerZ, nowMs) => {
    const seconds = nowMs / 1000;
    return scenes.flatMap((scene) => {
      // Meshes get disposed by NpcRenderer when they leave this local budget.
      if (Math.hypot(playerX - scene.x, playerZ - scene.z) > scene.range) return [];
      return scene.actors.map((actor) => {
        let [x, z] = actor.at;
        let heading = actor.heading;
        const t = seconds + actor.phase;
        let pose = actor.prop === "rod" ? "fish" : "idle";
        let animPhase = t;
        if (actor.to) {
          const cycle = (t % actor.period) / actor.period;
          const travel = 0.5 - 0.5 * Math.cos(cycle * Math.PI * 2);
          const dx = actor.to[0] - x;
          const dz = actor.to[1] - z;
          x += dx * travel;
          z += dz * travel;
          heading = Math.atan2(dx, dz) + (cycle > 0.5 ? Math.PI : 0);
          if (Math.abs(Math.sin(cycle * Math.PI * 2)) > 0.15) pose = "walk";
          animPhase = travel * Math.hypot(dx, dz) * 5.5;
        }
        return {
          id: `waterfront_${actor.key}`, presetId: actor.body, x, z, heading, animPhase, pose,
          sceneryProp: actor.prop, floorY: actor.floorY,
        };
      });
    });
  };
}
