export const PAY_N_SPRAY_ASSET = "house:pay_n_spray";
export const PAY_N_SPRAY_ID = "story-pay-n-spray";
export const PAY_N_SPRAY_APPROACH_RADIUS = 4.2;

export function authoredResprayGarage(map) {
  if (map?.regionId !== "vice-key-1") return null;
  return map.objects?.find(({ id, deleted, assetType }) =>
    id === PAY_N_SPRAY_ID && !deleted && assetType === PAY_N_SPRAY_ASSET) ?? null;
}

export function resprayGarage(map) {
  const garage = authoredResprayGarage(map);
  if (!garage) return null;
  const [x,,z] = garage.pos;
  const facing = { x: Math.sin(garage.rotY), z: Math.cos(garage.rotY) };
  const offset = distance => ({ x: x + facing.x * distance * garage.scale, z: z + facing.z * distance * garage.scale });
  return {
    id: garage.id, bay: offset(-.1), apron: offset(8.6), facing,
    heading: Math.atan2(-facing.x, -facing.z),
    approach: { ...offset(9.2), radius: PAY_N_SPRAY_APPROACH_RADIUS },
  };
}

export const RESPRAY_DEFAULT_GARAGE = Object.freeze({
  id: PAY_N_SPRAY_ID, category: "building", source: "added", deleted: false,
  name: "Pay ’n Spray", assetType: PAY_N_SPRAY_ASSET, seed: 88421,
  // Tested on the saved Vice Key map, ≈352m from Travis’s trailer,
  // dry and clear on a vacant lot next to Juniper Cove Crescent.
  pos: [151.12535, 0, -43.17853], rotY: -.83576662, scale: 1,
  pad: { mode: "hidden", setback: .2, width: 1, depth: 1, x: 0, z: 0 },
});

export function garageApproachAssets(garage) {
  const [x,y,z] = garage.pos;
  const scale = garage.scale;
  const facing = [Math.sin(garage.rotY), Math.cos(garage.rotY)];
  return [
    ["apron", "Garage approach apron", "arrival-apron", 10.66],
    ["hold", "Painted garage hold line", "arrival-stop", 9.16],
    ["entry", "Painted garage entrance cue", "arrival-chevron", 10.45, .62],
  ].map(([suffix,name,type,distance,markScale = 1]) => ({
    id: `${garage.id}-frontage-${suffix}`,
    source: "added", category: "flat", deleted: false, name, seed: 1,
    assetType: `house:rh-${type}`, parentId: garage.id,
    pos: [x + facing[0]*distance*scale, y, z + facing[1]*distance*scale],
    rotY: garage.rotY, scale: scale * markScale,
  }));
}
