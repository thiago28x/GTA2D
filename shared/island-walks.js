export const WALK_SURFACES = new Set(["brick","gravel","concrete","boardwalk","promenade"]);
export const WALK_COLORS = Object.freeze({
  Sand: "#e5c794", Clay: "#c47253", Slate: "#72829a", Moss: "#8d9d68", Ivory: "#e5e1d3",
});
export const MAX_WALKWAYS = 256;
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
