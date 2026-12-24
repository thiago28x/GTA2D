export const BEEHIVE_PROP = Object.freeze({
  type: "prop:backyard-beehive", id: "backyardBeehive",
  label: "Backyard beehive",
  labels: Object.freeze({ en: "Backyard beehive", "pt-BR": "Colmeia de quintal", es: "Colmena de jardín", it: "Arnia da giardino" }),
  w: .88, d: .66, h: .95,
});

export function beehivePropCollider(entry) {
  if (entry?.assetType !== BEEHIVE_PROP.type || entry.deleted) return null;
  const [x, , z] = entry.pos ?? [];
  const scale = entry.scale ?? 1, rotY = entry.rotY ?? 0;
  if (!(scale > 0) || ![x, z, scale, rotY].every(Number.isFinite)) return null;
  const halfW = BEEHIVE_PROP.w * scale / 2, halfD = BEEHIVE_PROP.d * scale / 2;
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const shape = { halfW, halfD, offsetZ: 0 };
  return { ownerId: entry.id, x, z, rotY, halfW: c * halfW + s * halfD, halfD: s * halfW + c * halfD,
    body: shape, drivingFootprint: shape };
}
