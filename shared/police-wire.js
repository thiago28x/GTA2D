// Each snapshot replaces the nearby list. Use tuples for the frequent fields,
// with optional shot and parked car coordinates at the tail.
const round = (n) => Math.round(n * 100) / 100;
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
