import * as THREE from "three";

// Each station holds the center, the right vector per meter of lateral offset,
// and the deck lift. All layers sample these same stations, including the two
// sides of a join. Coordinates stay in world space through the Float32 upload.
export function roadSections(samples, profile, smooth, halfWidth) {
  const directions = samples.slice(1).map(([x,z], i) => {
    const dx = x - samples[i][0], dz = z - samples[i][1];
    const len = Math.hypot(dx, dz) || 1;
    return [dx / len, dz / len];
  });
  const nodes = samples.map(([x,z], i) => {
    const [ax, az] = directions[i-1] ?? directions[i];
    const [bx, bz] = directions[i] ?? directions[i-1];
    // Intersection of the two offset lines. Bound the shared vector at
    // hairpins, never trim the two faces independently.
    const dx = ax + bx, dz = az + bz;
    const scale = 1 / Math.max(1 + ax*bx + az*bz, Math.hypot(dx,dz) / 1.5, 1e-6);
    return [x, z, dz * scale, -dx * scale, 0];
  });
  const raised = i => profile?.heights[i] > 0 || profile?.heights[i+1] > 0;
  const round = i => smooth && i > 0 && i < nodes.length-1 && !raised(i-1) && !raised(i);
  // The end of a ramp must match its existing support polygon exactly.
  function deckFace(i, end) {
    const span = profile.joins[i];
    const j = end ? i+1 : i;
    const trim = end ? span.end : span.start;
    return [...samples[j], span.uz - span.ux*trim, -span.ux - span.uz*trim, profile.heights[j]];
  }
  for (let i = 0; i < directions.length; i++) {
    if (!raised(i) || !profile.joins[i]) continue;
    nodes[i] = deckFace(i, false);
    nodes[i+1] = deckFace(i, true);
  }

  // When a turn is tighter than the curb radius, the inside edge can fold
  // back. Relax only the affected stations, keeping ramp faces and ends fixed.
  for (let pass = 0; pass < 48; pass++) {
    const folds = new Map();
    for (let i = 0; i < directions.length; i++) {
      if (raised(i)) continue;
      const a = nodes[i], b = nodes[i+1];
      for (const n of [a,b]) {
        const run = (b[1]-a[1])*n[2] - (b[0]-a[0])*n[3];
        const sweep = (b[3]-a[3])*n[2] - (b[2]-a[2])*n[3];
        if (run >= Math.abs(sweep) * halfWidth * 1.06) continue;
        const side = sweep > 0 ? -halfWidth : halfWidth;
        if (round(i)) folds.set(i,side);
        if (round(i+1)) folds.set(i+1,side);
      }
    }
    if (!folds.size) break;
    // Move just the inside curb. Keep the outside edge beside its streetlights.
    for (const [i,side] of folds) {
      const n = nodes[i], target = arc(i, 0.5);
      for (let k = 0; k < 2; k++) {
        const delta = (target[k]-n[k] + side*(target[k+2]-n[k+2])) / 2;
        n[k] += delta;
        n[k+2] += delta / side;
      }
    }
  }

  // A quadratic arc runs from midpoint to midpoint around each curved node.
  // Store both halves with a common endpoint so even a very short span seals.
  function arc(i, t) {
    const a = 0.5 * (1-t) ** 2, b = 0.5 * t ** 2;
    return nodes[i].map((v,k) => a*nodes[i-1][k] + (1-a-b)*v + b*nodes[i+1][k]);
  }
  return directions.map((_, i) => {
    if (raised(i) && profile.joins[i]) return [deckFace(i, false), deckFace(i, true)];
    const a = nodes[i], b = nodes[i+1];
    const bend = Math.hypot(a[2]-b[2], a[3]-b[3]);
    const steps = Math.min(6, Math.ceil(bend * 9));
    const first = round(i) ? arc(i, 0.5) : a;
    const last = round(i+1) ? arc(i+1, 0.5) : b;
    if (steps <= 1 || (!round(i) && !round(i+1))) return [first, last];
    const row = [first];
    for (let k = 1; k < steps; k++) {
      const t = 0.5 + k / (2*steps);
      row.push(round(i) ? arc(i,t) : a.map((v,j) => v + (b[j]-v)*(t-0.5)));
    }
    row.push(a.map((v,k) => (v+b[k])/2));
    for (let k = 1; k < steps; k++) {
      const t = k / (2*steps);
      row.push(round(i+1) ? arc(i+1,t) : a.map((v,j) => v + (b[j]-v)*(t+0.5)));
    }
    row.push(last);
    return row;
  });
}

export function semicircleShape(width) {
  const edge = [];
  for (let i = 0; i <= 32; i++) {
    const angle = Math.PI * i / 32;
    const u = Math.cos(angle), v = i === 32 ? 0 : Math.sin(angle);
    edge.push([width / 2 * u, width / 2 * v, u, v]);
  }
  return { edge, center: 0, trim: 0 };
}

// Two tangent arcs flare the street out into the turning circle. The open
// contour starts and ends exactly on the cut cross section of the street.
export function turnaroundShape(width, walk) {
  const radius = width * 0.9, half = width/2;
  const flare = Math.max(walk + 0.9, width * 0.42);
  const angle = Math.acos((half + flare)/(radius + flare));
  const center = (radius + flare)*Math.sin(angle);
  const side = [];
  for (let i = 0; i < 10; i++) {
    const t = angle*i/10;
    side.push([half + flare*(1-Math.cos(t)), flare*Math.sin(t), Math.cos(t), -Math.sin(t)]);
  }
  for (let i = 0; i <= 32; i++) {
    const t = -angle + (Math.PI/2 + angle)*i/32;
    side.push([radius*Math.cos(t), center + radius*Math.sin(t), Math.cos(t), Math.sin(t)]);
  }
  const edge = side.concat(side.slice(0,-1).reverse().map(([x,z,u,v]) => [-x,z,-u,v]));
  return {edge, center, trim: center - radius*0.35};
}

export function turnaroundMeshes(shape, station, start, spec, walk, walkTop, materials, footprints) {
  const [x,z,rx,rz,h] = station;
  const u = start ? -rx : rx, v = start ? -rz : rz;
  const edge = shape.edge.map(([a,b,c,d]) =>
    [x+u*a-v*b, z+v*a+u*b, u*c-v*d, v*c+u*d, h]);
  footprints?.addPolygon(edge);
  const top = spec.yOffset - 0.05;
  const vertices = [x-v*shape.center, top+h, z+u*shape.center];
  const indices = [];
  let length = 0;
  edge.forEach(([px,pz],i) => {
    vertices.push(px,top+h,pz);
    if (i) {
      indices.push(0,i+1,i);
      length += Math.hypot(px-edge[i-1][0],pz-edge[i-1][1]);
    }
  });
  if (shape.center) indices.push(0,1,edge.length);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices,3));
  const uv = [];
  const colors = [];
  for (let i = 0; i < vertices.length; i += 3) {
    uv.push(vertices[i]/4, vertices[i+2]/4);
    const shade = i === 0 ? 1 : 0.84;
    colors.push(shade, shade, shade);
  }
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const surface = new THREE.Mesh(geo, materials.asphalt);
  surface.receiveShadow = true;
  const meshes = [surface];
  if (walk && materials.walk) {
    const walkOpts = materials.sidewalkUv ? { sidewalkUv: true, curbSide: 1 } : undefined;
    meshes.push(roadStrip(edge, walk/2, walk, walkTop, Math.max(0.06, walkTop - top + 0.06), materials.walk, 0, length, false, false, false, false, walkOpts));
  }
  if (spec.shoulder) {
    meshes.push(roadStrip(edge, -0.36, 0.16, top+0.003, 0.02, materials.paint, 0, length));
  }
  return meshes;
}

export function sliceRoadSection(row, from, to) {
  const last = row.length - 1;
  const at = t => {
    const u = t * last, i = Math.min(last-1, Math.floor(u));
    return row[i].map((v,k) => v + (row[i+1][k]-v)*(u-i));
  };
  return [at(from), ...row.slice(Math.floor(from*last)+1, Math.ceil(to*last)), at(to)];
}

// Long straight spans were only subdivided across their width. Their top
// could cut through the independently triangulated ground on a rising curb.
// Reuse the same exact end stations, but sample each graded span along its run.
function gradedStripStations(stations) {
  const result = [stations[0]];
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1], b = stations[i];
    const pieces = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.1));
    for (let step = 1; step < pieces; step++) {
      result.push(a.map((value, axis) => value + (b[axis] - value) * step / pieces));
    }
    result.push(b);
  }
  return result;
}

function stationArcDistances(stations, offset = 0) {
  const dists = [0];
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1], b = stations[i];
    const ax = a[0] + a[2] * offset, az = a[1] + a[3] * offset;
    const bx = b[0] + b[2] * offset, bz = b[1] + b[3] * offset;
    dists.push(dists[i - 1] + Math.hypot(bx - ax, bz - az));
  }
  return dists;
}

function insertStationDistances(stations, offset, targets) {
  if (!targets.length || stations.length < 2) return stations;
  const dists = stationArcDistances(stations, offset);
  const total = dists.at(-1);
  if (total < 1e-5) return stations;
  const all = [...dists];
  for (const d of targets) {
    if (d > 1e-4 && d < total - 1e-4) all.push(d);
  }
  all.sort((a, b) => a - b);
  const result = [];
  let seg = 0;
  for (const d of all) {
    if (result.length && Math.abs(d - result.at(-1).d) < 1e-4) continue;
    while (seg < dists.length - 2 && dists[seg + 1] < d) seg++;
    const span = dists[seg + 1] - dists[seg];
    const t = span > 1e-9 ? (d - dists[seg]) / span : 0;
    result.push({ d, v: stations[seg].map((val, k) => val + (stations[seg + 1][k] - val) * t) });
  }
  return result.map(item => item.v);
}

export function roadStrip(row, offset, width, top, thickness, material, distance, length, graded = false, refineGrade = false, worldUv = false, gutterAo = false, options = null) {
  const sidewalkUv = Boolean(options?.sidewalkUv);
  const curbRamps = options?.curbRamps?.length ? options.curbRamps : null;
  const endRamps = options?.endRamps || null;
  if (curbRamps || endRamps) {
    const targets = [];
    const baseDists = stationArcDistances(row, offset);
    const totalLen = baseDists.at(-1);
    if (curbRamps) {
      for (const ramp of curbRamps) {
        const hw = ramp.halfWidth ?? 0.78;
        const flare = ramp.flare ?? 0.55;
        targets.push(ramp.s - hw - flare, ramp.s - hw, ramp.s + hw, ramp.s + hw + flare);
      }
    }
    if (endRamps) {
      const rampLen = Math.min(endRamps.length ?? 0.65, totalLen * 0.45);
      if (endRamps.startDrop > 0 && rampLen > 0.05) targets.push(rampLen * 0.5, rampLen);
      if (endRamps.endDrop > 0 && rampLen > 0.05) targets.push(totalLen - rampLen, totalLen - rampLen * 0.5);
    }
    row = insertStationDistances(row, offset, targets);
  }
  if (refineGrade) row = gradedStripStations(row);
  const steps = row.length - 1;
  // Graded roads sample along and across the lane; gutter AO and curb ramps need interior width vertices.
  const minWidthSegs = curbRamps ? 4 : gutterAo ? 4 : sidewalkUv ? 2 : 1;
  const widthSegs = Math.max(minWidthSegs, graded ? Math.ceil(width / 1.2) : 1);
  const geo = new THREE.BoxGeometry(1, 1, 1, widthSegs, 1, steps);
  const { position, uv, normal } = geo.attributes;
  const needColors = gutterAo || sidewalkUv || Boolean(options?.uniformShade);
  const colors = needColors ? new Float32Array(position.count * 3) : null;
  const curbSide = options?.curbSide ?? (offset ? Math.sign(offset) : 0);
  const arcDists = sidewalkUv || curbRamps || endRamps ? stationArcDistances(row, offset) : null;
  const totalArc = arcDists ? arcDists.at(-1) : length;
  const SLAB_TILE_LENGTH = 3.6;
  const uniformShade = options?.uniformShade ?? null;

  for (let i = 0; i < position.count; i++) {
    const t = position.getZ(i) + 0.5;
    const lx = position.getX(i);
    const ly = position.getY(i);
    const origNx = normal.getX(i);
    const origNy = normal.getY(i);
    const origNz = normal.getZ(i);
    const stationIdx = Math.round(t * steps);
    const [x,z,rx,rz,lift] = row[stationIdx];
    const side = offset + lx*width;
    const uAcross = curbSide < 0 ? 0.5 - lx : lx + 0.5;
    const sAlong = arcDists ? arcDists[stationIdx] : t * length;

    let rampDrop = 0;
    let rampThroat = 0;
    if (ly > 0 && (curbRamps || endRamps)) {
      if (curbRamps) {
        const across = Math.max(0, Math.min(1, 1 - uAcross / 0.76));
        for (const ramp of curbRamps) {
          const hw = ramp.halfWidth ?? 0.78;
          const flare = ramp.flare ?? 0.55;
          const dist = Math.abs(sAlong - ramp.s);
          if (dist >= hw + flare) continue;
          const along = dist <= hw ? 1 : 1 - (dist - hw) / Math.max(1e-4, flare);
          const d = along * across * ramp.drop;
          if (d > rampDrop) rampDrop = d;
          if (along > rampThroat) rampThroat = along;
        }
      }
      if (endRamps) {
        const rampLen = Math.min(endRamps.length ?? 0.65, totalArc * 0.45);
        if (rampLen > 0.05) {
          if (endRamps.startDrop > 0 && sAlong < rampLen) {
            rampDrop = Math.max(rampDrop, (1 - sAlong / rampLen) * endRamps.startDrop);
          }
          if (endRamps.endDrop > 0 && totalArc - sAlong < rampLen) {
            rampDrop = Math.max(rampDrop, (1 - (totalArc - sAlong) / rampLen) * endRamps.endDrop);
          }
        }
      }
      rampDrop = Math.min(rampDrop, Math.max(0, thickness - 0.015));
    }

    const y = top + lift + (ly - 0.5) * thickness - rampDrop;
    const wx = x + rx*side, wz = z + rz*side;
    position.setXYZ(i, wx, y, wz);

    const isStreetFace = curbSide !== 0 && (curbSide > 0 ? origNx < -0.5 : origNx > 0.5);
    const isOuterFace = curbSide !== 0 && (curbSide > 0 ? origNx > 0.5 : origNx < -0.5);
    if (sidewalkUv) {
      const vCoord = (distance + sAlong) / SLAB_TILE_LENGTH;
      const uCoord = isStreetFace ? 0.08 : isOuterFace ? 0.95 : uAcross;
      uv.setXY(i, uCoord, vCoord);
    } else if (worldUv) {
      uv.setXY(i, wx/4, wz/4);
    } else {
      uv.setXY(i, (side + width/2)/4, (distance + t*length)/4);
    }

    if (colors) {
      const c = i * 3;
      if (gutterAo) {
        const curb = Math.max(0, (Math.abs(lx) * 2 - 0.5) / 0.5);
        const shade = 1 - 0.16 * curb * curb;
        colors[c] = colors[c + 1] = colors[c + 2] = shade;
      } else if (sidewalkUv) {
        if (isStreetFace) {
          const s = ly > 0 ? 0.78 : 0.45;
          colors[c] = s * 0.97; colors[c + 1] = s * 0.99; colors[c + 2] = s;
        } else if (isOuterFace) {
          const s = ly > 0 ? 0.80 : 0.52;
          colors[c] = s * 0.96; colors[c + 1] = s * 0.99; colors[c + 2] = s * 0.94;
        } else if (Math.abs(origNz) > 0.5) {
          const s = ly > 0 ? 0.78 : 0.46;
          colors[c] = s * 0.97; colors[c + 1] = s * 0.99; colors[c + 2] = s;
        } else if (origNy > 0.5 && rampThroat > 0.85 && uAcross <= 0.28) {
          // Subtle warm tactile warning pad at the lowered crosswalk curb throat.
          colors[c] = 1.0; colors[c + 1] = 0.90; colors[c + 2] = 0.62;
        } else if (origNy > 0.5 && rampDrop > 0.008) {
          colors[c] = 0.93; colors[c + 1] = 0.93; colors[c + 2] = 0.91;
        } else {
          colors[c] = 1; colors[c + 1] = 1; colors[c + 2] = 1;
        }
      } else if (uniformShade) {
        const s = isStreetFace ? uniformShade * 0.74 : isOuterFace ? uniformShade * 0.80 : uniformShade;
        colors[c] = colors[c + 1] = colors[c + 2] = s;
      }
    }
  }
  if (colors) geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  // Omit internal +Z/-Z end caps between consecutive segments of the same road
  // so darkened cap faces never bleed through curved seams as dotted lines.
  const dropStartCap = options?.capStart === false;
  const dropEndCap = options?.capEnd === false;
  if ((dropStartCap || dropEndCap) && geo.index && geo.groups.length >= 6) {
    const src = geo.index.array;
    const kept = [];
    for (let g = 0; g < geo.groups.length; g++) {
      if (g === 4 && dropEndCap) continue;
      if (g === 5 && dropStartCap) continue;
      const { start, count } = geo.groups[g];
      for (let k = start; k < start + count; k++) kept.push(src[k]);
    }
    geo.setIndex(kept);
    geo.clearGroups();
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}
