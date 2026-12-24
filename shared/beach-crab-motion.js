/** Shared deterministic scuttle on prevalidated coast-route segments.
 * A crab walks sideways, stops, then walks back. No AI or frame packets. */
export function beachCrabMotion(item, now) {
  const path = item.path;
  if (!path || path.length < 2) return { x: item.x, z: item.z, heading: item.heading, gait: 0, phase: 0 };
  const length = path.at(-1).d;
  const speed = (item.speed ?? .85) * 2.65;
  const travel = length / speed;
  const idle = item.idle ?? 1.4;
  const cycle = 2 * (travel + idle);
  const t = (((now / 1000 + item.phase) % cycle) + cycle) % cycle;
  const direction = t >= travel + idle ? -1 : 1;
  const legTime = t % (travel + idle);
  const running = legTime < travel;
  // Ease in and out the leg/body animation at each end of the scuttle.
  const ramp = Math.min(.14, travel / 2);
  const movingTime = Math.min(legTime, travel);
  const gait = running ? Math.min(1, movingTime / ramp, (travel - movingTime) / ramp) : 0;
  const progress = Math.min(1, legTime / travel);
  const distance = length * (direction > 0 ? progress : 1 - progress);
  let i = 1;
  while (i < path.length - 1 && path[i].d < distance) i++;
  const a = path[i - 1], b = path[i];
  const alpha = (distance - a.d) / (b.d - a.d);
  return {
    x: a.x + (b.x - a.x) * alpha,
    z: a.z + (b.z - a.z) * alpha,
    // Local X axis follows the shore, including while backtracking.
    heading: Math.atan2(a.z - b.z, b.x - a.x),
    gait, phase: (movingTime * 13 + item.phase) * Math.PI * 2,
  };
}