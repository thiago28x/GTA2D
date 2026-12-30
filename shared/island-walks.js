export const WALK_SURFACES = new Set(["brick","gravel","concrete","boardwalk","promenade"]);
export const WALK_COLORS = Object.freeze({
  Sand: "#e5c794", Clay: "#c47253", Slate: "#72829a", Moss: "#8d9d68", Ivory: "#e5e1d3",
});
export const MAX_WALKWAYS = 256;
export const DEFAULT_WALK_WIDTH = 1.65;
export const WIDE_PROMENADE_MIN_WIDTH = 3;
export const WIDE_PROMENADE_WIDTH = 4.2;
const PROMENADE_JOIN_DIST = 0.15;
const PROMENADE_WIDTH_TOL = 0.15;
const pointDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function isWidePromenade(walk) {
  return walk?.surface === "promenade" && Number(walk.width) >= WIDE_PROMENADE_MIN_WIDTH;
}

// Join snapped end-to-end wide promenades with matching style into continuous
// ribbons so the Art Deco inlays flow cleanly without overlapping end caps.
export function mergeWidePromenadeWalks(walkways) {
  if (!Array.isArray(walkways) || walkways.length < 2) return walkways || [];
  const wideIndices = [];
  for (let i = 0; i < walkways.length; i++) {
    if (isWidePromenade(walkways[i]) && walkways[i].points?.length >= 2) wideIndices.push(i);
  }
  if (wideIndices.length < 2) return walkways;
  const endPoint = (idx, end) => end === 0 ? walkways[idx].points[0] : walkways[idx].points.at(-1);
  const compatible = (a, b) =>
    (a.color || "") === (b.color || "") && Math.abs(a.width - b.width) <= PROMENADE_WIDTH_TOL;
  const matches = new Map();
  const keyOf = (idx, end) => `${idx}:${end}`;
  for (const i of wideIndices) {
    for (const e of [0, 1]) {
      const p = endPoint(i, e);
      if (pointDist(p, endPoint(i, 1 - e)) <= PROMENADE_JOIN_DIST) continue;
      const hits = [];
      for (const j of wideIndices) {
        if (j === i || !compatible(walkways[i], walkways[j])) continue;
        for (const f of [0, 1]) {
          if (pointDist(p, endPoint(j, f)) <= PROMENADE_JOIN_DIST) hits.push({ idx: j, end: f });
        }
      }
      if (hits.length === 1) matches.set(keyOf(i, e), hits[0]);
    }
  }
  const linkOf = (idx, end) => {
    const hit = matches.get(keyOf(idx, end));
    if (!hit) return null;
    const back = matches.get(keyOf(hit.idx, hit.end));
    return back && back.idx === idx && back.end === end ? hit : null;
  };
  const visited = new Set();
  const mergedAt = new Map();
  const buildChain = (startIdx, startEnd) => {
    const first = walkways[startIdx];
    visited.add(startIdx);
    const points = startEnd === 0 ? [...first.points] : [...first.points].reverse();
    let curIdx = startIdx, exitEnd = 1 - startEnd, count = 1;
    while (true) {
      const next = linkOf(curIdx, exitEnd);
      if (!next || visited.has(next.idx)) break;
      visited.add(next.idx);
      count++;
      const seg = next.end === 0 ? walkways[next.idx].points : [...walkways[next.idx].points].reverse();
      points.push(...seg.slice(1));
      curIdx = next.idx;
      exitEnd = 1 - next.end;
    }
    mergedAt.set(startIdx, count > 1 ? { ...first, points } : first);
  };
  for (const i of wideIndices) {
    if (visited.has(i)) continue;
    if (!linkOf(i, 0)) buildChain(i, 0);
    else if (!linkOf(i, 1)) buildChain(i, 1);
  }
  for (const i of wideIndices) {
    if (!visited.has(i)) buildChain(i, 0);
  }
  const result = [];
  for (let i = 0; i < walkways.length; i++) {
    if (!isWidePromenade(walkways[i]) || walkways[i].points?.length < 2) result.push(walkways[i]);
    else if (mergedAt.has(i)) result.push(mergedAt.get(i));
  }
  return result;
}
export function validWalkway(walk) {
  return walk && typeof walk.id === "string" && /^[a-z0-9-]{1,48}$/.test(walk.id) &&
    typeof walk.name === "string" && walk.name.trim().length > 0 && walk.name.length <= 52 &&
    Number.isFinite(walk.width) && walk.width >= 1.2 && walk.width <= 4.5 &&
    WALK_SURFACES.has(walk.surface) && Array.isArray(walk.points) &&
    (walk.color === undefined || typeof walk.color === "string" && Object.hasOwn(WALK_COLORS,walk.color)) &&
    walk.points.length >= 2 && walk.points.length <= 48 &&
    walk.points.every((p,i) => Array.isArray(p) && p.length===2 &&
      p.every(v=>Number.isFinite(v)&&Math.abs(v)<=500) &&
      (!i || Math.hypot(p[0]-walk.points[i-1][0],p[1]-walk.points[i-1][1])>=.4));
}

// Two Chaikin cuts round the sharp walking corners. Retain the two curb
// connections exactly; the renderer and clearance test share these samples.
export function sampleWalkway(points, maxStep=.85) {
  if(!Array.isArray(points)||points.length<2)return [];
  let corners=points;
  for(let pass=0;pass<2;pass++){
    const next=[corners[0]];
    for(let i=1;i<corners.length;i++){
      const [x,z]=corners[i-1], [u,v]=corners[i], len=Math.hypot(x-u,z-v);
      const t=Math.min(.25,2.6/len);
      next.push([x+(u-x)*t,z+(v-z)*t],[u-(u-x)*t,v-(v-z)*t]);
    }
    next.push(corners.at(-1));corners=next;
  }
  const sampled=[corners[0]];
  for(let i=1;i<corners.length;i++){
    const [x,z]=corners[i-1],[u,v]=corners[i];
    const steps=Math.ceil(Math.hypot(u-x,v-z)/maxStep);
    for(let k=1;k<=steps;k++)sampled.push([x+(u-x)*k/steps,z+(v-z)*k/steps]);
  }
  return sampled;
}
