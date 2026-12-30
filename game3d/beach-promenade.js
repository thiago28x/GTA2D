import * as THREE from "three";
import { landHeight, onCustomLand } from "../shared/island-math.js";
import { WALK_COLORS, isWidePromenade } from "../shared/island-walks.js";

export const PROMENADE_LIFT = 0.058;

// Low, flush coastal paving: pale exposed aggregate, a narrow oyster-coloured
// curb, coral/teal Art Deco inlays, and scored concrete panels. The three
// layers are grouped by material, never one mesh per paver.
export function addConcretePromenade(group, map, walk, samples, materials) {
  const key = "promenade/" + (walk.color || "");
  if (!materials.has(key)) {
    materials.set(key, new THREE.MeshLambertMaterial({
      color: WALK_COLORS[walk.color] || "#ffffff",
      vertexColors: true,
    }));
  }
  const mat = materials.get(key);
  const half = walk.width / 2;
  const wide = isWidePromenade(walk);
  const topLift = wide ? PROMENADE_LIFT : .049;
  const topBands = !wide ? [[-1,-.91,"#ded8c6"],[-.91,0,"#efe7d4"],[0,.91,"#efe7d4"],[.91,1,"#ded8c6"]] : [
    [-1, -0.943, "#ded8c6"], [-0.943, -0.901, "#ca8f77"],
    [-0.901, -0.869, "#eadfc8"], [-0.869, -0.843, "#6b9a97"],
    [-0.843, 0, "#efe7d4"], [0, 0.843, "#efe7d4"],
    [0.843, 0.869, "#6b9a97"], [0.869, 0.901, "#eadfc8"],
    [0.901, 0.943, "#ca8f77"], [0.943, 1, "#ded8c6"],
  ];
  const pos = [], colors = [];
  const stations = [];
  let dist = 0;
  for (let i = 0; i < samples.length; i++) {
    const [x,z] = samples[i];
    const a = samples[Math.max(0,i-1)], b = samples[Math.min(samples.length-1,i+1)];
    const n = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1;
    if (i) dist += Math.hypot(x-a[0],z-a[1]);
    stations.push({x,z,nx:(a[1]-b[1])/n,nz:(b[0]-a[0])/n,dist});
  }
  const deckPoint = (r, t, lift = topLift) => {
    const x = r.x + r.nx * half * t, z = r.z + r.nz * half * t;
    return [x,landHeight(x,z,map)+lift,z];
  };
  const isDry = ([x,,z]) => !map.terrain?.polygon || onCustomLand(x,z,.025,map.terrain);
  const quad = (a,b,c,d,tint,f=.996) => {
    const color = new THREE.Color(tint).multiplyScalar(f);
    for (const p of [a,b,c,b,d,c]) { pos.push(...p); colors.push(color.r,color.g,color.b); }
  };
  const blend = (a,b,t) => ({
    x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,
    nx:a.nx+(b.nx-a.nx)*t,nz:a.nz+(b.nz-a.nz)*t,
    dist:a.dist+(b.dist-a.dist)*t,
  });
  let nextSeam = 2.65;
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i-1], b = stations[i];
    if (![deckPoint(a,-1),deckPoint(a,1),deckPoint(b,-1),deckPoint(b,1)].every(isDry)) {
      while (nextSeam <= b.dist) nextSeam += 2.65;
      continue;
    }
    const aggregate = .972 + .019 * Math.cos((a.dist+b.dist)*1.04) + .008 * Math.sin(i*4.2);
    for (const [u,v,tint] of topBands) {
      quad(deckPoint(a,u),deckPoint(a,v),deckPoint(b,u),deckPoint(b,v),tint,aggregate);
    }
    quad(deckPoint(a,-1.029,.008),deckPoint(a,-1),deckPoint(b,-1.029,.008),deckPoint(b,-1),"#b9ac96");
    quad(deckPoint(a,1),deckPoint(a,1.029,.008),deckPoint(b,1),deckPoint(b,1.029,.008),"#b9ac96");
    while (nextSeam <= b.dist) {
      const t = (nextSeam-a.dist)/(b.dist-a.dist || 1);
      const delta = .021/(b.dist-a.dist || 1);
      const low = blend(a,b,Math.max(0,t-delta)), high = blend(a,b,Math.min(1,t+delta));
      quad(deckPoint(low,-.84,topLift+.003),deckPoint(low,.84,topLift+.003),
        deckPoint(high,-.84,topLift+.003),deckPoint(high,.84,topLift+.003),"#b7aa96");
      nextSeam += 2.65;
    }
  }
  // Rounded walking plazas stop the broad ribbon from looking like it ends
  // at a squared-off construction joint; shorter access paths stay flush.
  if (wide && stations.length >= 2) {
    const triangle = (a,b,c,tint) => {
      const color = new THREE.Color(tint);
      const winding = (b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
      for (const p of winding > 0 ? [a,b,c] : [a,c,b]) { pos.push(...p); colors.push(color.r,color.g,color.b); }
    };
    for (const [r,dir] of [[stations[0],-1],[stations.at(-1),1]]) {
      const point = (t,rad) => {
        const sx = Math.cos(t)*rad, sy = Math.sin(t)*rad*dir;
        const x = r.x + half*(r.nx*sx+r.nz*sy), z = r.z + half*(r.nz*sx-r.nx*sy);
        return [x,landHeight(x,z,map)+topLift,z];
      };
      const sides = 12;
      // Keep the radiating rings aligned with the long-side trim bands.
      const rings = [[0,.843,"#efe7d4"],[.843,.869,"#6b9a97"],[.869,.901,"#eadfc8"],
        [.901,.943,"#ca8f77"],[.943,1,"#ded8c6"]];
      if (!Array.from({length:sides+1},(_,i)=>point(i*Math.PI/sides,1)).every(isDry)) continue;
      for (let i=1;i<=sides;i++) {
        const a = (i-1)*Math.PI/sides, b = i*Math.PI/sides;
        for (const [low,high,tint] of rings) {
          const p = point(a,low), q = point(b,low), u = point(a,high), v = point(b,high);
          triangle(p,u,v,tint);
          if (low) triangle(p,v,q,tint);
        }
      }
    }
  }
  if (!pos.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = walk.name;
  mesh.receiveShadow = true;
  group.add(mesh);
}
