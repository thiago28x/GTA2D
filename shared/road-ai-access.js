// Trim AI routes at authored points without changing the rendered road geometry.
export function roadAIAccessRange(road, samples) {
  if (samples.length < 2) return { samples: [], closedSamples: [], contains: () => false };
  const arc = [0];
  for (let i = 1; i < samples.length; i++) arc.push(arc[i - 1] + Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]));
  const project = ([x, z]) => {
    let best = { distance: Infinity, along: 0 };
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i], dx = b[0] - a[0], dz = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      const distance = Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
      if (distance < best.distance) best = { distance, along: arc[i - 1] + t * (arc[i] - arc[i - 1]) };
    }
    return best.along;
  };
  const start = road.aiClosedStart ? project(road.aiClosedStart) : 0;
  const end = road.aiClosedEnd ? project(road.aiClosedEnd) : arc.at(-1);
  const contains = (x, z) => { const s = project([x, z]); return s >= start - 0.01 && s <= end + 0.01; };
  const at = s => {
    let i = 1;
    while (i < arc.length - 1 && arc[i] < s) i++;
    const t = (s - arc[i - 1]) / (arc[i] - arc[i - 1] || 1);
    return [samples[i - 1][0] + t * (samples[i][0] - samples[i - 1][0]), samples[i - 1][1] + t * (samples[i][1] - samples[i - 1][1])];
  };
  const slice = (from, to) => [at(from), ...samples.filter((_, i) => arc[i] > from + 0.01 && arc[i] < to - 0.01), at(to)];
  if (start >= end - 0.01) return { samples: [], closedSamples: [samples], contains: () => false };
  const closedSamples = [];
  if (start > 0.01) closedSamples.push(slice(0, start));
  if (end < arc.at(-1) - 0.01) closedSamples.push(slice(end, arc.at(-1)));
  return { samples: slice(start, end), closedSamples, contains };
}
