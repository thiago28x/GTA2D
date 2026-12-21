import { roadAIAccessRange } from "./road-ai-access.js";
import { bridgeHeight, isOnLandOrBridge } from "./island-math.js";
import { getRoadTypeSpec, getSidewalkSpec, sampleRoadCurve } from "./road-network.js";

// Match the road renderer's centerline samples and the middle of each curb strip.
// Keep each side independent so a walker turns around at a gap or dead end.
export function sidewalkRoutes(map, colliders) {
  const routes = [];
  const obstacles = colliders.filter(c => c.halfW >= 1 || c.halfD >= 1);
  for (const road of map.roads.paths) {
    // Sand tracks carry no foot traffic either, even if given a sidewalk.
    if (road.type === "sand" || road.allowPedestrians === false) continue;
    const walk = getSidewalkSpec(road.sidewalk).extraWidth / 2;
    if (!walk) continue;
    const width = getRoadTypeSpec(road.type).width;
    const samples = roadAIAccessRange(road, sampleRoadCurve(road.points, road.smooth, 4.2)).samples;
    if (samples.length < 2) continue;
    for (const side of [-1, 1]) {
      const offset = side * (width + walk) / 2;
      let points = [];
      function finish() {
        if (points.length && points.at(-1).distance >= 12) {
          routes.push({ road: road.id, width, points });
        }
        points = [];
      }
      for (let i = 0; i < samples.length; i++) {
        const [ax, az] = samples[Math.max(0, i - 1)];
        const [bx, bz] = samples[Math.min(samples.length - 1, i + 1)];
        const scale = offset / (Math.hypot(bx - ax, bz - az) || 1);
        const x = samples[i][0] - (bz - az) * scale;
        const z = samples[i][1] + (bx - ax) * scale;
        const prev = points.at(-1);
        const length = prev ? Math.hypot(x - prev.x, z - prev.z) : 0;
        if (prev && length < 0.35) continue;
        // Reject the whole segment if its swept bounds touch a building.
        if (prev && (length > 6 || obstacles.some(c =>
          Math.abs((prev.x + x) / 2 - c.x) < (c.halfW ?? 0.5) + 0.45 + Math.abs(prev.x - x) / 2 &&
          Math.abs((prev.z + z) / 2 - c.z) < (c.halfD ?? 0.5) + 0.45 + Math.abs(prev.z - z) / 2
        ))) finish();
        if (!isOnLandOrBridge(x, z, 1.2, map) || (road.skipSidewalkAtBridge && bridgeHeight(x, z, map))) {
          finish();
          continue;
        }
        points.push({ x, z, distance: points.length ? prev.distance + length : 0 });
      }
      finish();
    }
  }
  return routes;
}
