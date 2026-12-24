/** Disposable in-memory, actual authored maps; bytes only, not elapsed time. */
import { gzipSync } from "node:zlib";
import { createStore } from "../server/db/store.js";
import { loadRegionMap } from "../server/world/map-loader.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { getRandomRoadsideSpawn } from "../shared/island-math.js";
import { REGIONS } from "../shared/regions.js";
import { GameRoom } from "../shared/room.js";

const sizes = message => {
  const json = JSON.stringify(message);
  return { vehicles: message.vehicles.length, raw: Buffer.byteLength(json), gzipEstimate: gzipSync(json).length };
};
const rows = [];
for (const { id: regionId, trafficCount } of REGIONS.slice(0, 5)) {
  const map = loadRegionMap(regionId);
  if (map.regionId !== regionId) throw new Error("Map did not match " + regionId);
  const layout = buildIslandStaticLayout({ map });
  const room = new GameRoom({ regionId, map, store: createStore({}), trafficCount,
    ...layout, parkedVehicles: layout.initialParkedVehicles });
  const spawnOverride = getRandomRoadsideSpawn(() => 0.42, map);
  const { player, welcomePayload } = await room.addPlayer({ id: "audit-player", username: "Audit Player",
    sendFn() {}, spawnOverride });
  const reduced = room.vehicles.getWelcomeMeta(player, room.interestRadius);
  rows.push({ regionId, radius: room.interestRadius, legacy: sizes(welcomePayload),
    capable: sizes({ ...welcomePayload, ...reduced }) });
}
console.log(JSON.stringify(rows, null, 2));
