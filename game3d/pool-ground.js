import * as THREE from "three";
import clip from "./vendor/polygon-clipping.js";

export function overlappingPoolOpenings(loop, openings) {
  if (!openings.length) return openings;
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for (const [x,z] of loop) {
    minX=Math.min(minX,x); minZ=Math.min(minZ,z);
    maxX=Math.max(maxX,x); maxZ=Math.max(maxZ,z);
  }
  return openings.filter(o=>o.minX<maxX && o.maxX>minX && o.minZ<maxZ && o.maxZ>minZ);
}

export function clipPoolGroundParts(parts, openings) {
  if (!openings.length) return parts;
  let changed = false;
  const clipped = [];
  for (const part of parts) {
    const cuts = overlappingPoolOpenings(part[0],openings);
    if (cuts.length) {
      clipped.push(...clip.difference(part,...cuts.map(c=>[c.ring])));
      changed = true;
    } else {
      clipped.push(part);
    }
  }
  return changed ? clipped : parts;
}

export function openPoolGroundShapes(shapes, openings) {
  if (!openings.length) return shapes;
  return shapes.flatMap(shape=>{
    const {shape:outer,holes} = shape.extractPoints();
    const read = vecs => vecs.map(p=>[p.x,p.y]);
    const parts = [[read(outer),...holes.map(read)]];
    const clipped = clipPoolGroundParts(parts,openings);
    if (clipped === parts) return [shape];
    const vectors = ring => ring.map(([x,z])=>new THREE.Vector2(x,z));
    return clipped.map(([ring,...inner])=>{
      const shape = new THREE.Shape(vectors(ring));
      shape.holes = inner.map(h=>new THREE.Path(vectors(h)));
      return shape;
    });
  });
}
