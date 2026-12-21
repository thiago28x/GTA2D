export const JERSEY_WIDTH = 2.4;
export const JERSEY_DEPTH = .72;

export const ROAD_CLOSURE_PROPS = Object.freeze([
  Object.freeze({ type: "prop:closure-cone", id: "closureCone", label: "Road closure traffic cone" }),
  Object.freeze({ type: "prop:closure-barricade", id: "closureBarricade", label: "Striped folding barricade" }),
  Object.freeze({ type: "prop:closure-jersey", id: "closureJersey", label: "Concrete Jersey barrier (solid)", solidWidth: JERSEY_WIDTH }),
  Object.freeze({ type: "prop:closure-sign", id: "closureSign", label: "ROAD CLOSED sign" }),
  Object.freeze({ type: "prop:closure-kit", id: "closureKit", label: "Full road closure (solid)", solidWidth: JERSEY_WIDTH * 3 }),
]);

const solidWidths = new Map(ROAD_CLOSURE_PROPS.filter(p => p.solidWidth).map(p => [p.type,p.solidWidth]));

// Only the concrete blocks are solid. Cones, signs and portable boards are
// set dressing, not invisible walls. Shared by gameplay and server traffic.
export function roadClosureCollider(entry) {
  const width = solidWidths.get(entry?.assetType);
  if (!width || entry.deleted) return null;
  const scale = Number(entry.scale ?? 1), rotY = Number(entry.rotY ?? 0);
  const x = Number(entry.pos?.[0]), z = Number(entry.pos?.[2]);
  if (!Number.isFinite(scale) || scale <= 0 || ![rotY,x,z].every(Number.isFinite)) return null;
  const halfW = width*scale/2, halfD = JERSEY_DEPTH*scale/2;
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const shape = { halfW, halfD, offsetZ: 0 };
  return {
    x, z, rotY, ownerId: entry.id,
    halfW: c*halfW+s*halfD, halfD: s*halfW+c*halfD,
    body: shape, drivingFootprint: shape,
  };
}
