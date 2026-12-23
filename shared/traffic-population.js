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
export const MAX_TRAFFIC_WEIGHT=100000;

// All non-target vehicle weights are fixed across the binary search. Compute
// each zone's other-weight denominator once; subsequent probes calculate the
// target's share only instead of rebuilding the full roster repeatedly.
export function createTrafficWeightSolver(ids,id,zoneBuckets,weightFor){
  if(!ids.includes(id))return ()=>0;
  const zones=[];
  for(const {zoneId,weight} of zoneBuckets){
    if(!(weight>0))continue;
    let others=0;
    for(const other of ids){
      if(other===id)continue;
      const w=weightFor(other,null,zoneId);
      if(w>0)others+=w;
    }
    zones.push({zoneId,weight,others});
  }
  const shareAt=trial=>{
    let share=0;
    for(const {zoneId,weight,others} of zones){
      const w=weightFor(id,trial,zoneId);
      if(w>0)share+=weight*(w/(others+w));
    }
    return share;
  };
  return targetShare=>{
    if(!Number.isFinite(targetShare)||!(targetShare>0))return 0;
    let lo=0,hi=1;
    while(shareAt(hi)<targetShare&&hi<MAX_TRAFFIC_WEIGHT)hi=Math.min(MAX_TRAFFIC_WEIGHT,hi*2);
    if(hi===MAX_TRAFFIC_WEIGHT&&shareAt(hi)<targetShare)return hi;
    for(let i=0;i<48;i++){
      const mid=(lo+hi)/2;
      if(shareAt(mid)<targetShare)lo=mid;else hi=mid;
    }
    return Math.round(((lo+hi)/2)*1000)/1000;
  };
}
export function solveTrafficWeight(ids,id,targetShare,zoneBuckets,weightFor){
  return createTrafficWeightSolver(ids,id,zoneBuckets,weightFor)(targetShare);
}
