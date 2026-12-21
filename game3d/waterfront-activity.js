import { FERRIS_DECK, PIER_DECK_Y, getPierDefs, isOnLandOrBridge, landHeight, onCustomLand } from "../shared/island-math.js";
import { DEFAULT_REGION_ID } from "../shared/regions.js";
import { sampleWalkway } from "../shared/island-walks.js";
import { getEffectiveParkingSpots, localOffsetToWorldSpot, parkingSpotStyle } from "../shared/parking-spots.js";
import { canPlayerMoveTo } from "../shared/player-physics.js";
import { createRoadPavementTest } from "../shared/road-furniture.js";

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

// A small local-only crowd follows the editable walk geometry. Do not add
// traffic-style simulation/persistent NPCs just to dress this frontage.
function createPromenadeActivity(map) {
  const walk = map.terrain?.walkways?.find((entry) =>
    entry.id === "vk-seagrape-promenade" && entry.surface === "promenade");
  if (!walk) return () => [];
  const route = sampleWalkway(walk.points);
  const stations = [0];
  for (let i = 1; i < route.length; i++) {
    const [x,z] = route[i], [px,pz] = route[i - 1];
    stations.push(stations[i - 1] + Math.hypot(x-px,z-pz));
  }
  const length = stations.at(-1);
  if (length < 10) return () => [];
  const [cx,cz] = route[Math.floor(route.length/2)];
  const actors = [
    { key:"jogger", body:"jogger_woman", speed:2.4, lane:-.72, phase:6.3, pose:"run" },
    { key:"runner", body:"swimmer_max", speed:2.08, lane:.70, phase:23.8, pose:"run" },
    { key:"coral", body:"bikini_coral", speed:.92, lane:1.26, phase:36.7, pose:"walk" },
    { key:"turquoise", body:"bikini_turquesa", speed:.83, lane:1.45, phase:16.9, pose:"walk" },
  ];
  return (playerX, playerZ, nowMs) => {
    if (Math.hypot(playerX-cx,playerZ-cz) > 49) return [];
    return actors.flatMap((actor) => {
      const travel = (nowMs / 1000) * actor.speed + actor.phase;
      const span = length - 3.6, loop = ((travel % (span * 2)) + span * 2) % (span * 2);
      const forward = loop < span;
      const progress = 1.8 + (forward ? loop : span*2-loop);
      const i = Math.max(1,stations.findIndex((v) => v >= progress));
      const a = route[i-1], b = route[i];
      const dx = b[0]-a[0], dz = b[1]-a[1], segment = stations[i]-stations[i-1];
      if (segment <= .0001) return [];
      const t = (progress-stations[i-1])/segment;
      // Lateral offsets keep the jogger lane away from the shoreline walkers.
      const lane = actor.lane * Math.min(1,walk.width/4.2);
      const x = a[0]+dx*t-dz/segment*lane, z = a[1]+dz*t+dx/segment*lane;
      if (!map.terrain?.polygon || !onCustomLand(x,z,.35,map.terrain)) return [];
      return [{ id:"waterfront_promenade_" + actor.key, presetId:actor.body, x,z,
        heading:Math.atan2(dx,dz)+(forward?0:Math.PI), pose:actor.pose,
        animPhase:travel * (actor.pose === "run" ? 5.9 : 5.3),
        // NpcRenderer adds its normal .04m standing offset.
        floorY:landHeight(x,z,map)+.018,
      }];
    });
  };
}

const SALTY_PARROT_DANCERS = [
  { key:"coral", presetId:"bikini_coral", dance:"two-step", at:[6.35,2], direction:-.38 },
  { key:"dj", presetId:"bikini_turquesa", dance:"shuffle", at:[6.87,.56], direction:.38 },
  { key:"lilac", presetId:"bikini_vermelho", dance:"hands-up", at:[6.45,-1.42], direction:.91 },
];

function createSaltyParrotActivity(map, colliders) {
  const bar = map.objects.find(entry => entry.id === "added-2-house-tikiBar"
    && entry.assetType === "house:tikiBar" && entry.deleted !== true);
  if (!bar) return () => [];
  const [cx,,cz] = bar.pos;
  const road = createRoadPavementTest(map);
  const spots = getEffectiveParkingSpots(bar).map(spot => {
    const {x,z,heading} = localOffsetToWorldSpot(bar,spot);
    const {width,length} = parkingSpotStyle(spot);
    return {x,z,heading,halfW:width/2,halfD:length/2};
  });
  // Sand strip beside the hut, behind the painted parking bays. If a map
  // edit puts it in the road or a bay, try the matching strip across the lot.
  const crew = [1,-1].map(side => SALTY_PARROT_DANCERS.flatMap(actor => {
    const {x,z,heading} = localOffsetToWorldSpot(bar,{
      offset:[side*actor.at[0],actor.at[1]], headingOffset:side*actor.direction,
    });
    if (road(x,z,1.5) || !canPlayerMoveTo(x,z,colliders,spots,.65,.7,{map})) return [];
    return [{id:"waterfront_salty-parrot_"+actor.key, presetId:actor.presetId, dance:actor.dance,
      pose:"dance",x,z,heading}];
  })).sort((a,b)=>b.length-a.length)[0];
  return (playerX,playerZ,seconds) => crew.length >= 2 && Math.hypot(playerX-cx,playerZ-cz)<=47
    ? crew.map(actor => ({...actor,animPhase:seconds})) : [];
}

export function createWaterfrontActivity(regionId, map, colliders = []) {
  if (!map?.objects?.length) return () => [];
  const local = regionId === DEFAULT_REGION_ID;
  const promenade = local ? createPromenadeActivity(map) : () => [];
  const saltyParrot = local ? createSaltyParrotActivity(map,colliders) : () => [];
  const defs = getPierDefs(map);
  const scenes = (local ? SCENES : []).flatMap(({ pier: id, actors, range }) => {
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

  for (const entry of map.objects) {
    if (entry.deleted || entry.assetType !== "house:ferris_pier") continue;
    const [x,y,z] = entry.pos;
    const angle = entry.rotY || 0, scale = entry.scale || 1;
    const c = Math.cos(angle), s = Math.sin(angle);
    scenes.push({ x, z, range: 68, actors: FERRIS_DECK.fishingSpots.map(([u,v],i) => ({
      key: entry.id + "-angler-" + i, body: i ? "dock_worker" : "marina_fisher",
      prop: "rod", phase: i * 1.9, heading: angle,
      at: [x + (u*c+v*s)*scale, z + (v*c-u*s)*scale],
      floorY: y + PIER_DECK_Y * scale,
    })) });
  }
  return (playerX, playerZ, nowMs) => {
    const seconds = nowMs / 1000;
    const pierActors = scenes.flatMap((scene) => {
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
    return pierActors.concat(promenade(playerX, playerZ, nowMs),saltyParrot(playerX,playerZ,seconds));
  };
}
