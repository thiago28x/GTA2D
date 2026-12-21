// World-space catalog dimensions are also used by the raised pool's collider.
export const POOL_PROPS = Object.freeze([
  { type: "prop:pool-splash", id: "poolSplash", label: "Pool — inflatable splash", w: 2.18, d: 2.18 },
  { type: "prop:pool-frame", id: "poolFrame", label: "Pool — large above-ground frame", w: 5.6, d: 3.65, solid: true },
  { type: "prop:pool-backyard", id: "poolBackyard", label: "Pool — backyard in-ground", w: 7.6, d: 5.05 },
  { type: "prop:pool-lap", id: "poolLap", label: "Pool — community lap", w: 15.4, d: 9.4 },
  { type: "prop:pool-resort", id: "poolResort", label: "Pool — luxury resort", w: 15.2, d: 10.0 },
].map(Object.freeze));

const propsByType = new Map(POOL_PROPS.map(prop => [prop.type, prop]));

// The large raised shell is a solid obstacle. Low, built-in pools are
// scenery: adding one does not cut terrain or introduce a swimming volume.
export function poolPropCollider(entry) {
  const prop = propsByType.get(entry?.assetType);
  if (!prop?.solid || entry.deleted) return null;
  const scale = Number(entry.scale ?? 1);
  const rotY = Number(entry.rotY ?? 0);
  const x = Number(entry.pos?.[0]), z = Number(entry.pos?.[2]);
  if (!(scale > 0) || ![scale, rotY, x, z].every(Number.isFinite)) return null;
  const halfW = prop.w * scale / 2, halfD = prop.d * scale / 2;
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const shape = { halfW, halfD, offsetZ: 0 };
  return { ownerId: entry.id, x, z, rotY, halfW: c * halfW + s * halfD, halfD: s * halfW + c * halfD,
    body: shape, drivingFootprint: shape };
}
