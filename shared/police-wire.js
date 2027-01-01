// Each snapshot replaces the nearby list. Use tuples for the frequent fields,
// with optional shot and parked car coordinates at the tail.
const round = (n) => Math.round(n * 100) / 100;
// Preserve the old alive (0) / fallen (1) flag values; a shot-down body
// is still truthy to older clients. The optional ejection slot is unchanged.
const SHOT_DOWN = 2;

export function packPedestrian(n) {
  const row = [
    n.fallenUnitId ?? n.id, round(n.x), round(n.z), round(n.heading), n.presetId,
    n.pose, round(n.animPhase), n.routineId === "police_patrol" ? 1 : 0,
    n.dead ? (n.shotDown ? SHOT_DOWN : 1) : 0,
  ];
  if (n.ejection || n.parked || n.companionId) row.push(n.ejection ?? null);
  if (n.parked || n.companionId) row.push(n.parked ? [round(n.parked.x), round(n.parked.z), round(n.parked.heading), Number(!!n.heavy)] : null);
  if(n.companionId) {
    const companion=[n.companionId,n.companionVehicleId ?? null,Number(!!n.companionClaim),n.displayName ?? null];
    if(n.companionBoarding) companion.push([n.companionBoarding.vehicleId,round(n.companionBoarding.t)]);
    if(n.outfitId && n.companionClaim){
      if(!n.companionBoarding)companion.push(null);
      companion.push(n.outfitId);
    }
    if(n.elevY > 0) companion[6]=round(n.elevY);
    row.push(companion);
  }
  return row;
}

export function unpackPedestrian([id, x, z, heading, presetId, pose, animPhase, patrol, dead, ejection, parked, companion]) {
  return {
    // Retain the visible unit across the snapshot from pursuit to falling body.
    id: typeof id === "string" && id.startsWith("dispatch_") ? id : "town_" + id,
    x, z, heading, presetId, pose, animPhase, ejection,
    dead: !!dead,
    shotDown: dead === SHOT_DOWN,
    ...(companion ? {wireId:id,elevY:companion[6] ?? 0,companionId:companion[0],vehicleId:companion[1],inVehicle:!!companion[1],
      companionBusy:!!companion[2],companionName:companion[3] ?? null,companionBoarding:companion[4] ?? null,
      ...(companion[5]?{outfitId:companion[5]}:{})} : {}),
    routineId: patrol ? "police_patrol" : "stroll",
    ...(parked ? { parked: { x: parked[0], z: parked[1], heading: parked[2] }, heavy: !!parked[3] } : {}),
  };
}

export function packUnit(u) {
  const flags = Number(u.car) | (Number(u.heavy) << 1) | (Number(u.block) << 2) | (Number(!!u.hit) << 3);
  const row = [
    u.id,
    u.owner,
    round(u.x),
    round(u.z),
    round(u.heading),
    flags,
    round(u.phase),
    round(u.speed),
    u.shot,
  ];
  if (u.aim || u.parked) row.push(u.aim ? [round(u.aim.x), round(u.aim.z)] : null);
  if (u.parked) row.push([round(u.parked.x), round(u.parked.z), round(u.parked.heading)]);
  return row;
}

export function unpackUnit([id, owner, x, z, heading, flags, phase, speed, shot, aim, parked]) {
  return {
    id,
    owner,
    x,
    z,
    heading,
    phase,
    speed,
    shot,
    car: !!(flags & 1),
    heavy: !!(flags & 2),
    block: !!(flags & 4),
    hit: !!(flags & 8),
    aim: aim && { x: aim[0], z: aim[1] },
    parked: parked && { x: parked[0], z: parked[1], heading: parked[2] },
  };
}
