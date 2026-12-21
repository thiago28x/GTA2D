// Pure math for the traffic population editor: expected share of each vehicle
// in ambient traffic given spawn-zone buckets, plus the inverse solve
// (target share -> rarity weight) used by bar dragging.
// zoneBuckets: [{ zoneId, weight }] with weights summing to 1.
// eligibleWeight(id, zoneId) returns the vehicle's spawn weight in that zone
// (rarity x zone multiplier), or 0 when it cannot spawn there.

export function computeTrafficShares(ids, zoneBuckets, eligibleWeight) {
  const shares = new Map(ids.map((id) => [id, 0]));
  for (const { zoneId, weight } of zoneBuckets) {
    if (!(weight > 0)) continue;
    let total = 0;
    const candidates = [];
    for (const id of ids) {
      const w = eligibleWeight(id, zoneId);
      if (w > 0) { candidates.push([id, w]); total += w; }
    }
    if (!total) continue;
    for (const [id, w] of candidates) {
      shares.set(id, shares.get(id) + weight * (w / total));
    }
  }
  return shares;
}

/**
 * Find the rarity weight for `id` that makes its traffic share hit
 * `targetShare` (0..1), holding every other vehicle fixed.
 * weightFor(id, weight, zoneId) returns spawn weight given a rarity weight.
 */
export function solveTrafficWeight(ids, id, targetShare, zoneBuckets, weightFor) {
  if (!(targetShare > 0)) return 0;
  // weightFor(otherId, weight, zoneId): weight is the trial rarity weight for
  // `id`, and null for every other vehicle (meaning: its current weight).
  const shareAt = (weight) => computeTrafficShares(
    ids,
    zoneBuckets,
    (otherId, zoneId) => weightFor(otherId, otherId === id ? weight : null, zoneId),
  ).get(id) || 0;
  let lo = 0;
  let hi = 1;
  while (shareAt(hi) < targetShare && hi < 100000) hi *= 2;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (shareAt(mid) < targetShare) lo = mid;
    else hi = mid;
  }
  return Math.round(((lo + hi) / 2) * 1000) / 1000;
}
