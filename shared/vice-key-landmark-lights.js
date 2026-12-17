import { landHeight } from "./island-math.js";

// The fixtures use the buildings' local axes so rotating or moving the
// authored properties also moves their entrance lighting.
const FIXTURES = {
  "added-1-house-redban": ["house:redban", [
    [2.27, 2.77, 2.05, "#ffc583", 31, 8.5], // Boat bay (+X)
    [4.02, 1.94, -0.9, "#ffcb96", 12, 5.2], // Small office (+X)
  ]],
  "seagrape-fish": ["house:fishStand", [
    [0, 1.72, 2.14, "#ffd297", 14, 5.4], // Quieter under-awning counter
  ]],
  "story-pay-n-spray": ["house:pay_n_spray", [
    [-1.85, 3.32, 6.3, "#ffd7a5", 27, 8],
    [1.85, 3.32, 6.3, "#ffd7a5", 27, 8],
  ]],
};

export function viceKeyLandmarkLights(map) {
  if (map?.regionId !== "vice-key-1") return [];
  return (map.objects ?? []).flatMap((obj) => {
    const fixture = FIXTURES[obj.id];
    if (!fixture || obj.deleted || obj.assetType !== fixture[0]) return [];
    const [x, lift, z] = obj.pos;
    const floor = landHeight(x, z, map) + lift;
    const yaw = obj.rotY ?? 0;
    const scale = obj.scale ?? 1;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return fixture[1].map(([lx, ly, lz, color, intensity, range]) => ({
      x: x + scale * (lx * c + lz * s),
      y: floor + ly * scale,
      z: z + scale * (-lx * s + lz * c),
      color, intensity, range,
    }));
  });
}
