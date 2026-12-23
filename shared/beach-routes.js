import { pointInParts, resolveMapGround } from "./ground-resolver.js";
import { isPointInPolygon2D, onCustomLand } from "./island-math.js";
import { createCollectibleRoadGuard } from "./collectible-road-guard.js";
import { closestPointOnSegment2D } from "./road-network.js";

const MIN_FRONTAGE = 10;
const STEP = .65;

// Replay the land mask in reverse paint order. Bounds keep long brush
// histories cheap, and erase/paving can cut a route through older sand.
export function sandTest(strokes) {
  const layers = [];
  for (const stroke of strokes) {
    const { points, surface, blend, erase } = stroke;
    if (surface?.startsWith("turf-") && !blend) continue; // separate grass tint mask
    const polygon = stroke.shape === "polygon";
    const radius = polygon ? 0 : stroke.radius * (blend ? .7 : 1);
    const path = [];
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i], z = points[i + 1];
      left = Math.min(left, x - radius);
      right = Math.max(right, x + radius);
      top = Math.min(top, z - radius);
      bottom = Math.max(bottom, z + radius);
      path.push([x, z]);
    }
    const sand = !erase && (!surface || surface === "sand" || surface === "wet-sand");
    layers.push({ left, right, top, bottom, path, radius, sand, opacity: stroke.opacity ?? 1 });
  }
  layers.reverse();
  return (x, z, base) => {
    let remaining = 1, coverage = 0;
    for (const layer of layers) {
      if (x < layer.left || x > layer.right || z < layer.top || z > layer.bottom) continue;
      const { radius, path, sand, opacity } = layer;
      const hit = radius
        ? path.some(([bx,bz], i) => {
            const [ax,az] = path[i ? i - 1 : 0];
            return closestPointOnSegment2D(x,z,ax,az,bx,bz).dist <= radius;
          })
        : isPointInPolygon2D(x, z, path);
      if (!hit) continue;
      if (sand) coverage += opacity * remaining;
      remaining *= 1 - opacity;
      if (remaining === 0) break;
    }
    return coverage + (base ? remaining : 0) >= .5;
  };
}

export function clearanceTest(map, colliders, {allowPavement=false}={}) {
  const paved = createCollectibleRoadGuard(map);
  const ground = map.objects?.length ? resolveMapGround(map) : null;
  // Open lot masks can extend all the way across public sand. Respect
  // fenced yards, building setbacks and the actual paved/yard surfaces.
  const yards = ground?.owners.filter(o => o.autoFence &&
    ["family", "trailer", "stilt", "rich"].includes(o.fp.recipe?.category)) ?? [];
  const props = (map.objects ?? []).filter(o => !o.deleted && (o.category === "beach" || o.category === "foliage"));
  return (x, z) => {
    if (!onCustomLand(x, z, 1.25, map.terrain) || paved(x, z)) return false;
    if (colliders.some(c => Math.abs(x-c.x) < c.halfW + 1.5 && Math.abs(z-c.z) < c.halfD + 1.5)) return false;
    if (props.some(o => {
      const r = .65 + (o.category === "beach" ? 1.2 : .35) * (o.scale || 1);
      return (x-o.pos[0])**2 + (z-o.pos[2])**2 < r*r;
    })) return false;
    if (yards.some(o => pointInParts(x, z, o.lot, .55))) return false;
    return allowPavement || !ground?.patches.some(p => pointInParts(x, z, p.parts));
  };
}

// Sample by metres, independent of the editor's vertex density. Use the
// outer rings only: inland pools and holes are not ocean frontage.
function coastSamples(ring, widths, minFrontage) {
  let area = 0, length = 0;
  const edges = ring.map(([x,z], i) => {
    const j = (i + 1) % ring.length, [bx,bz] = ring[j];
    const dx = bx-x, dz = bz-z, size = Math.hypot(dx,dz);
    area += x*bz - z*bx;
    length += size;
    return { x,z,dx,dz,size,end:length, a:widths?.[i] ?? 0, b:widths?.[j] ?? 0 };
  });
  if (length < minFrontage) return [];
  const count = Math.ceil(length / STEP), points = [];
  let index = 0;
  for (let i = 0; i < count; i++) {
    const distance = length * i / count;
    while (edges[index].end <= distance) index++;
    const e = edges[index], t = 1 - (e.end - distance) / e.size;
    points.push({ x:e.x+e.dx*t, z:e.z+e.dz*t, width:e.a+(e.b-e.a)*t });
  }
  // Average the tangent over a few metres to avoid zigzags on brush edges.
  const sign = Math.sign(area);
  return points.map(({ x,z,width }, i) => {
    const a = points[(i + count - 4) % count], b = points[(i + 4) % count];
    const scale = sign / (Math.hypot(b.x-a.x,b.z-a.z) || 1);
    return { x,z,width, nx:(a.z-b.z)*scale, nz:(b.x-a.x)*scale };
  });
}

export function beachRoutes(map, colliders = [], { minFrontage = MIN_FRONTAGE } = {}) {
  const { polygon, islets = [], beachWidths, beachStrokes = [] } = map?.terrain ?? {};
  if (!polygon || (!beachWidths?.some(Boolean) && !beachStrokes.length)) return [];
  const sand = sandTest(beachStrokes), clear = clearanceTest(map, colliders);
  const routes = [];
  for (const ring of [polygon, ...islets.map(part => part[0])]) {
    const coast = coastSamples(ring, ring === polygon ? beachWidths : null, minFrontage);
    const candidates = coast.map(({ x,z,nx,nz,width }, i) => {
      const sandy = d => sand(x+nx*d, z+nz*d, width >= d);
      // Require a continuous strip from the water, not a nearby painted yard.
      if (!sandy(.55) || !sandy(1.4) || !sandy(2.4)) return null;
      const depth = 1.9 + .45 * Math.sin(i * .083);
      const px = x+nx*depth, pz = z+nz*depth;
      return sandy(depth) && clear(px,pz) ? { x:px, z:pz } : null;
    });
    // Start in a gap so a beach spanning vertex zero stays in one piece.
    const gap = candidates.indexOf(null);
    let points = [];
    function finish() {
      if (points.at(-1)?.distance >= minFrontage) routes.push(points);
      points = [];
    }
    for (let i = 1; i <= candidates.length; i++) {
      const p = candidates[(i + gap) % candidates.length];
      if (!p) { finish(); continue; }
      const prev = points.at(-1);
      const d = prev ? Math.hypot(p.x-prev.x,p.z-prev.z) : 0;
      if (prev && d < .18) continue;
      if (d > 1.2 || (prev && !clear((prev.x+p.x)/2,(prev.z+p.z)/2))) finish();
      p.distance = points.length ? prev.distance + d : 0;
      points.push(p);
    }
    finish();
  }
  return routes;
}
