// Keep the local bounds' offset: a leaning palm's crown can sit several
// metres to one side of its trunk. The editor rotates models about Y.
export function footprint(obj, { center, size }, padding = 0) {
  const c = Math.cos(obj.rotation.y), s = Math.sin(obj.rotation.y);
  const x = center.x * obj.scale.x, z = center.z * obj.scale.z;
  const halfX = size.x * Math.abs(obj.scale.x) / 2 + padding;
  const halfZ = size.z * Math.abs(obj.scale.z) / 2 + padding;
  function corner(dx, dz) {
    return [obj.position.x + (x + dx)*c + (z + dz)*s,
            obj.position.z - (x + dx)*s + (z + dz)*c];
  }
  return polygon([corner(-halfX,-halfZ), corner(halfX,-halfZ),
                  corner(halfX,halfZ), corner(-halfX,halfZ)]);
}

function polygon(points) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const [x,z] of points) {
    minX = Math.min(minX,x); maxX = Math.max(maxX,x);
    minZ = Math.min(minZ,z); maxZ = Math.max(maxZ,z);
  }
  return { points, minX, minZ, maxX, maxZ };
}

// Separating axes of both polygons catch edge crossings as well as containment.
function separated(a, b) {
  let prev = a.at(-1);
  for (const p of a) {
    const nx = p[1] - prev[1], nz = prev[0] - p[0];
    prev = p;
    let lo = Infinity, hi = -Infinity;
    for (const [x,z] of a) {
      const d = x*nx + z*nz;
      lo = Math.min(lo,d); hi = Math.max(hi,d);
    }
    if (b.every(([x,z]) => x*nx + z*nz < lo) ||
        b.every(([x,z]) => x*nx + z*nz > hi)) return true;
  }
  return false;
}

export function overlaps(a, b) {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minZ <= b.maxZ && a.maxZ >= b.minZ &&
    !separated(a.points,b.points) && !separated(b.points,a.points);
}

// Collected only by the editor, from the same stations as the rendered
// pavement. Keep each span separate so bends and median openings stay exact.
export class EditorRoadFootprints {
  pavement = [];
  trees = [];

  clear() {
    this.pavement.length = this.trees.length = 0;
  }

  addPolygon(points) {
    this.pavement.push(polygon(points));
  }

  addStrip(row, left, right) {
    const edge = ([x,z,rx,rz], offset) => [x + rx*offset, z + rz*offset];
    for (let i = 1; i < row.length; i++) {
      const a = row[i-1], b = row[i];
      const span = polygon([edge(a,left), edge(a,right), edge(b,right), edge(b,left)]);
      span.heading = Math.atan2(a[1] - b[1], b[0] - a[0]);
      this.pavement.push(span);
    }
  }
}

export function createFoliageClearance(roads, records, bounds, isFoliage) {
  const obstacles = [], trunks = [];
  function include(obj, building = false) {
    const box = bounds(obj);
    if (box.empty) return;
    obstacles.push(footprint(obj, box));
    if (!building && box.size.y * obj.scale.y >= 2) trunks.push(obj.position);
  }
  for (const rec of records) {
    if (rec.deleted) continue;
    if (rec.category === "building") include(rec.obj, true);
    else if (isFoliage(rec)) include(rec.obj);
  }
  for (const tree of roads.trees) include(tree);

  return function tryPlace(obj) {
    // Two palms leaning away from each other can clear each other's
    // crowns with their bases almost touching. Keep trunks 2 m apart.
    const { x, z } = obj.position;
    if (trunks.some(p => (p.x-x)**2 + (p.z-z)**2 < 4)) return false;
    const box = bounds(obj);
    if (box.empty) return false;
    let heading;
    for (let attempt = 0; attempt <= 4; attempt++) {
      if (attempt) obj.rotation.y = heading + (attempt - 1) * Math.PI / 2;
      const candidate = footprint(obj, box, 0.1);
      const road = roads.pavement.find(p => overlaps(candidate, p));
      if (!road && !obstacles.some(p => overlaps(candidate, p))) {
        // Reserve immediately, including earlier dabs of this stroke.
        obstacles.push(candidate);
        trunks.push(obj.position);
        return true;
      }
      if (!attempt) {
        // Try aligning the crown along the curb or leaning away from it
        // without moving the snapped trunk or shrinking the tree.
        if (road?.heading == null) return false;
        heading = road.heading;
      }
    }
    return false;
  };
}
