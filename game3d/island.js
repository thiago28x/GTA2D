import { freezeEditorStaticMatrices } from "./editor-static-matrices.js";
import { registerStaticCoastline } from "../shared/coastline-index.js";
import { editorPreviewSampleMap } from "./editor-preview-map.js";
import { registerEditorTerrainUpload } from "./editor-terrain-upload.js";
import { buildGameplayTerrainChunks } from "./terrain-render-chunks.js";
import { addWaterContacts } from "../buildings3d/water-contact.js";
import { MANGROVE_BAY_ID } from "../shared/mangrove-assets.js";
import { buildIslandWalkways } from "./island-walkways.js";
import { harborFinish } from "../buildings3d/harbor-finishes.js";
import { buildGradedCap, chunkGradedCap, drapeMeshes, cutGrassGeometry, updateGradedCapHeights } from "./terrain-grade.js";
import { RUST_HARBOR_ID } from "../shared/rust-harbor.js";
import { plateauEdges } from "./ground-pads.js";
import { poolGroundOpenings } from "../shared/pool-depth.js";
import { openPoolGroundShapes } from "./pool-ground.js";
import * as THREE from "three";
import { joinedRoadSections } from "./road-joins.js";
import { createPavementLookup } from "./road-pavement-index.js";
import { roadStrip, sliceRoadSection, semicircleShape, turnaroundShape, turnaroundMeshes } from "./road-strips.js";
import { createBeachSurface } from "./beach.js";
import {
  createGrassTexture,
  createAsphaltTexture,
  createDrivewayTexture,
  createWoodPlankTexture,
  createConcreteTexture,
  createSidewalkTexture,
  createPixelMaterial,
} from "../buildings3d/textures.js";
import { createWorldBox } from "../buildings3d/geometry.js";
import { createStreetlight } from "../buildings3d/props.js";
import { createPalmTree, createLeafyTree } from "./foliage.js";
import { WaterSystem, createOceanWaveGeometry } from "./water.js";

import {
  OCEAN_SURFACE_Y,
  ISLAND_HALF_LEN,
  BRIDGE_EXTENT,
  CROSS_STREETS_X,
  NORTH_ROAD_Z,
  SOUTH_ROAD_Z,
  getIslandHalfLen,
  getBridgeExtent,
  getCrossStreetsX,
  getNorthRoadBaseZ,
  getSouthRoadZ,
  getIslandBoundsZ,
  getCustomIslandPolygon,
  bridgeProfiles,
  bridgeHeight,
  hasTerrainGrade,
  landHeight,
  getMainRoadZ,
  getNorthRoadZ,
  getPierDefs,
  isOnLandOrBridge,
} from "../shared/island-math.js";
import {
  getRoadTypeSpec,
  getSidewalkSpec,
  dividedRoadLayout,
} from "../shared/road-network.js";

import { getRoadLayout, isNearJunction, registerStaticRoadLayout } from "../shared/road-furniture.js";
import { roadsidePlanterSpots } from "../shared/road-planters.js";
import { buildRoadPlanters, disposeRoadPlanters } from "./road-planters.js";

// Unpaved surfaces (dirt tracks and beach sand tracks) share junction,
// sidewalk and rutted-marking behavior; paved streets do not.
const isSoftSurface = (surface) => surface === "dirt" || surface === "sand";

export {
  ISLAND_HALF_LEN,
  BRIDGE_EXTENT,
  CROSS_STREETS_X,
  NORTH_ROAD_Z,
  SOUTH_ROAD_Z,
  getIslandBoundsZ,
  getCustomIslandPolygon,
  getMainRoadZ,
  getNorthRoadZ,
  isOnLandOrBridge,
};

// Cut each marking independently where it enters another road's pavement.
// At a T junction this leaves the far side of the through road intact.
function visibleMarking(row, offset, nearby, includeWalk = false, openings = null) {
  const cuts = [];
  const steps = row.length - 1;
  for (let i = 0; i < steps; i++) {
    const a = row[i], b = row[i+1];
    const x = a[0]+offset*a[2], z = a[1]+offset*a[3];
    const dx = b[0]+offset*b[2]-x, dz = b[1]+offset*b[3]-z;
    for (const s of nearby) {
      let lo = 0, hi = 1;
      const clip = (p,d,min,max) => {
        if (Math.abs(d) < 1e-8) return p >= min && p <= max;
        const u = (min-p)/d, v = (max-p)/d;
        lo = Math.max(lo, Math.min(u,v));
        hi = Math.min(hi, Math.max(u,v));
        return lo < hi;
      };
      const px = x-s.x, pz = z-s.z;
      const half = s.half + (includeWalk ? s.walk : 0);
      if (clip(px*s.u+pz*s.v, dx*s.u+dz*s.v, -0.15, s.len+0.15) &&
          clip(px*s.v-pz*s.u, dx*s.v-dz*s.u, -half, half)) {
        cuts.push([(i+lo)/steps, (i+hi)/steps]);
      }
    }
  }
  if (!cuts.length) return [row];
  const paths = [];
  let start = 0;
  for (const [from,to] of cuts.sort((a,b) => a[0]-b[0])) {
    if (from-start > 1e-6) paths.push(sliceRoadSection(row,start,from));
    const cutStart = Math.max(start, from);
    if (openings && to > cutStart) openings.push(sliceRoadSection(row,cutStart,to));
    start = Math.max(start,to);
  }
  if (start < 1-1e-6) paths.push(sliceRoadSection(row,start,1));
  return paths;
}


// Deterministic priority so exactly one sidewalk owns the corner square where
// two sidewalked paved roads meet (preventing coplanar z-fighting and steps).
function ownsSidewalkCorner(roadA, specA, widthA, roadB, specB, widthB) {
  if (specA.upgradeRank !== specB.upgradeRank) return specA.upgradeRank > specB.upgradeRank;
  if (widthA !== widthB) return widthA > widthB;
  return String(roadA.id) > String(roadB.id);
}

// Clip a sidewalk ribbon against nearby paved roads, keeping blocker metadata
// at each cut end. Primary roads clip to the crossing road's asphalt edge;
// secondary roads stop cleanly at the primary road's outer sidewalk edge.
function clipSidewalkSpans(row, offset, road, spec, width, pavedNearby) {
  if (!pavedNearby.length) return [{ path: row, startCut: null, endCut: null }];
  const cuts = [];
  const steps = row.length - 1;
  for (let i = 0; i < steps; i++) {
    const a = row[i], b = row[i + 1];
    const x = a[0] + offset * a[2], z = a[1] + offset * a[3];
    const dx = b[0] + offset * b[2] - x, dz = b[1] + offset * b[3] - z;
    for (const s of pavedNearby) {
      let lo = 0, hi = 1;
      const clip = (p, d, min, max) => {
        if (Math.abs(d) < 1e-8) return p >= min && p <= max;
        const u = (min - p) / d, v = (max - p) / d;
        lo = Math.max(lo, Math.min(u, v));
        hi = Math.min(hi, Math.max(u, v));
        return lo < hi;
      };
      const px = x - s.x, pz = z - s.z;
      const subToWalk = s.walk > 0 && !ownsSidewalkCorner(road, spec, width, s.road, s.spec, s.width);
      const half = subToWalk ? s.asphaltHalf + s.walk : s.asphaltHalf;
      if (clip(px * s.u + pz * s.v, dx * s.u + dz * s.v, -0.15, s.len + 0.15) &&
          clip(px * s.v - pz * s.u, dx * s.v - dz * s.u, -half, half)) {
        const kind = subToWalk ? "sidewalk" : "asphalt";
        cuts.push({ from: (i + lo) / steps, to: (i + hi) / steps, startBlocker: s, endBlocker: s, startKind: kind, endKind: kind });
      }
    }
  }
  if (!cuts.length) return [{ path: row, startCut: null, endCut: null }];
  cuts.sort((a, b) => a.from - b.from || b.to - a.to);
  const merged = [];
  for (const cut of cuts) {
    const prev = merged.at(-1);
    if (!prev || cut.from > prev.to + 1e-6) {
      merged.push({ ...cut });
    } else if (cut.to > prev.to) {
      prev.to = cut.to;
      prev.endBlocker = cut.endBlocker;
      prev.endKind = cut.endKind;
    }
  }
  const spans = [];
  let cursor = 0;
  let prevCut = null;
  for (const cut of merged) {
    if (cut.from - cursor > 1e-5) {
      spans.push({
        path: sliceRoadSection(row, cursor, cut.from),
        startCut: prevCut ? { blocker: prevCut.endBlocker, kind: prevCut.endKind } : null,
        endCut: { blocker: cut.startBlocker, kind: cut.startKind },
      });
    }
    cursor = Math.max(cursor, cut.to);
    prevCut = cut;
  }
  if (cursor < 1 - 1e-5) {
    spans.push({
      path: sliceRoadSection(row, cursor, 1),
      startCut: prevCut ? { blocker: prevCut.endBlocker, kind: prevCut.endKind } : null,
      endCut: null,
    });
  }
  return spans;
}

// Align cut sidewalk ends cleanly to the intersecting road edge (mitering) and
// smoothly match bridge-ramp elevation when joining a raised primary sidewalk.
function alignSidewalkCuts(row, offset, walk, startCut, endCut) {
  if (!startCut && !endCut || row.length < 2) return row;
  const sidePts = row.map(v => [v[0] + v[2] * offset, v[1] + v[3] * offset]);
  const dists = [0];
  for (let i = 1; i < sidePts.length; i++) {
    dists.push(dists[i - 1] + Math.hypot(sidePts[i][0] - sidePts[i - 1][0], sidePts[i][1] - sidePts[i - 1][1]));
  }
  const total = dists.at(-1);
  if (total < 0.08) return row;

  // Insert local guard stations so mitering and height transitions stay near
  // the corner and never twist a long straight sidewalk span.
  const guardDists = [...dists];
  const guardSpan = Math.min(1.6, total * 0.42);
  if (startCut && guardSpan > 0.08) guardDists.push(guardSpan);
  if (endCut && guardSpan > 0.08) guardDists.push(total - guardSpan);
  guardDists.sort((a, b) => a - b);
  const stations = [];
  let seg = 0;
  for (const d of guardDists) {
    if (stations.length && Math.abs(d - stations.at(-1).d) < 1e-4) continue;
    while (seg < dists.length - 2 && dists[seg + 1] < d) seg++;
    const spanLen = dists[seg + 1] - dists[seg];
    const t = spanLen > 1e-9 ? (d - dists[seg]) / spanLen : 0;
    stations.push({ d, v: row[seg].map((val, k) => val + (row[seg + 1][k] - val) * t) });
  }
  if (stations.length < 2) return row;

  const applyEnd = (cut, isStart) => {
    if (!cut?.blocker) return;
    const idx = isStart ? 0 : stations.length - 1;
    const adjIdx = isStart ? 1 : stations.length - 2;
    const v = stations[idx].v;
    const adj = stations[adjIdx].v;
    const s = cut.blocker;
    const cx = v[0] + v[2] * offset, cz = v[1] + v[3] * offset;
    const ax = adj[0] + adj[2] * offset, az = adj[1] + adj[3] * offset;
    const segDx = ax - cx, segDz = az - cz;
    const adjLen = Math.hypot(segDx, segDz);
    const rx = v[2], rz = v[3];
    const dot = s.u * rx + s.v * rz;
    if (adjLen > 0.05 && Math.abs(dot) >= 0.45) {
      const tx = segDx / adjLen, tz = segDz / adjLen;
      const mx = s.u / dot, mz = s.v / dot;
      const edgeShift = 0.5 * walk * Math.abs((mx - rx) * tx + (mz - rz) * tz);
      const maxShift = Math.min(walk * 0.85, adjLen * 0.72);
      const blend = edgeShift > maxShift && edgeShift > 1e-6 ? maxShift / edgeShift : 1;
      const nx = rx + (mx - rx) * blend;
      const nz = rz + (mz - rz) * blend;
      v[2] = nx;
      v[3] = nz;
      v[0] = cx - nx * offset;
      v[1] = cz - nz * offset;
    }

    if (cut.kind === "sidewalk") {
      const tS = Math.max(0, Math.min(1, ((cx - s.x) * s.u + (cz - s.z) * s.v) / Math.max(1e-6, s.len)));
      const targetLift = (s.h0 || 0) + ((s.h1 || 0) - (s.h0 || 0)) * tS;
      const delta = targetLift - v[4];
      if (Math.abs(delta) > 0.002 && Math.abs(delta) <= 0.65) {
        const rampDist = Math.min(2.2, total * 0.48);
        for (const st of stations) {
          const distFromEnd = isStart ? st.d : total - st.d;
          if (distFromEnd < rampDist) {
            st.v[4] += delta * (1 - distFromEnd / rampDist);
          }
        }
      }
    }
  };

  applyEnd(startCut, true);
  applyEnd(endCut, false);
  return stations.map(st => st.v);
}

// A shallow fillet trims only the street-facing edge of a sidewalk at a
// genuinely clipped intersection mouth. Reuse the same ribbon, leaving its
// outer verge and every uncut/driveway station alone.
function roundWalkCuts(row, offset, width, startCut, endCut) {
  if (!startCut && !endCut) return row;
  const centerAt = v => [v[0] + v[2] * offset, v[1] + v[3] * offset];
  const distances = [0];
  for (let i = 1; i < row.length; i++) {
    const a = centerAt(row[i - 1]), b = centerAt(row[i]);
    distances.push(distances[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = distances.at(-1);
  const radius = Math.min(0.52, width * 0.42, total * 0.35);
  if (radius < 0.08) return row;
  const steps = [...distances];
  for (const fraction of [1/3,2/3,1]) {
    if (startCut) steps.push(radius*fraction);
    if (endCut) steps.push(total-radius*fraction);
  }
  steps.sort((a,b) => a-b);
  const stations = [];
  let i = 0;
  const side = Math.sign(offset);
  for (const d of steps) {
    if (stations.length && Math.abs(d-stations.at(-1).d)<1e-6) continue;
    while (i < row.length-2 && distances[i+1]<d) i++;
    const t = (d-distances[i]) / Math.max(1e-9,distances[i+1]-distances[i]);
    const v = row[i].map((n,k)=>n+(row[i+1][k]-n)*t);
    const gap = Math.min(startCut ? d : Infinity,endCut ? total-d : Infinity);
    if (gap < radius) {
      const inset = radius-Math.sqrt(Math.max(0,radius*radius-(radius-gap)**2));
      const scale = 1-inset/width;
      const shift = offset*(1-scale)+side*inset/2;
      v[0]+=v[2]*shift; v[1]+=v[3]*shift; v[2]*=scale; v[3]*=scale;
    }
    stations.push({d,v});
  }
  return stations.map(station=>station.v);
}

// Cover the small area uncovered when a sidewalk fillet is trimmed.
// Backing follows the original ribbon, extends slightly into the intersecting
// pavement to close its clipped margin, and sits below the asphalt top.
// It is opaque, world-UV asphalt (never a coplanar grime decal).
function appendWalkCornerBacking(out, row, offset, width, top, start) {
  const path=start?row:row.slice().reverse();
  const centerAt = v => [v[0] + v[2] * offset, v[1] + v[3] * offset];
  let remaining=.95;
  const first=path[0], stations=[first];
  for(let i=1;i<path.length && remaining>1e-6;i++){
    const a=path[i-1], b=path[i];
    const ca=centerAt(a), cb=centerAt(b);
    const length=Math.hypot(cb[0]-ca[0],cb[1]-ca[1]);
    if(length<1e-6)continue;
    const t=Math.min(1,remaining/length);
    stations.push(a.map((v,k)=>v+(b[k]-v)*t));
    remaining-=length;
  }
  if(stations.length<2)return;
  const second=stations[1];
  const cf=centerAt(first), cs=centerAt(second);
  const length=Math.hypot(cs[0]-cf[0],cs[1]-cf[1]);
  if(length<1e-6)return;
  stations.unshift([first[0]-.60*(cs[0]-cf[0])/length,
    first[1]-.60*(cs[1]-cf[1])/length,first[2],first[3],first[4]]);
  const side=Math.sign(offset);
  const point=(v,lat)=>[v[0]+v[2]*lat,top+v[4],v[1]+v[3]*lat];
  const inner=offset-side*(width/2+.23), outer=offset+side*width/2;
  const triangle=(a,b,c)=>{
    // Keep top-facing winding regardless of road direction or curb side.
    const normalY=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
    if(Math.abs(normalY)<1e-10)return;
    out.push(...a,...(normalY>0?b:c),...(normalY>0?c:b));
  };
  for(let i=1;i<stations.length;i++){
    const a=point(stations[i-1],inner), b=point(stations[i-1],outer);
    const c=point(stations[i],outer), d=point(stations[i],inner);
    triangle(a,b,c);triangle(a,c,d);
  }
}

function addWalkCornerBacking(group,positions,material) {
  if(!positions.length)return;
  const geometry=new THREE.BufferGeometry();
  const uv=[],colors=[];
  for(let i=0;i<positions.length;i+=3){uv.push(positions[i]/4,positions[i+2]/4);colors.push(1,1,1);}
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name="ViceKeyCurbAsphaltBacking";
  mesh.receiveShadow=true;
  group.add(mesh);
}

// Project marked crosswalks onto a sidewalk strip's arc-length stations so
// both curbs drop smoothly into flush curb ramps right at the zebra stripes.
function projectCrosswalkRamps(path, offset, crosswalks, drop) {
  if (!crosswalks?.length || path.length < 2 || drop <= 0.005) return null;
  const pts = path.map(v => [v[0] + v[2] * offset, v[1] + v[3] * offset]);
  const dists = [0];
  for (let i = 1; i < pts.length; i++) {
    dists.push(dists[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = dists.at(-1);
  if (total < 0.25) return null;
  const ramps = [];
  for (const cw of crosswalks) {
    let bestDist = Infinity;
    let bestS = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
      const t = len2 > 1e-8 ? Math.max(0, Math.min(1, ((cw.x - ax) * dx + (cw.z - az) * dz) / len2)) : 0;
      const px = ax + dx * t, pz = az + dz * t;
      const d = Math.hypot(cw.x - px, cw.z - pz);
      if (d < bestDist) {
        bestDist = d;
        bestS = dists[i - 1] + t * (dists[i] - dists[i - 1]);
      }
    }
    const maxLateral = Math.max(4.5, (cw.width || 7) * 0.65 + 2.4);
    const halfWidth = cw.rampHalf ?? 0.78;
    if (bestDist <= maxLateral && bestS >= -halfWidth && bestS <= total + halfWidth) {
      ramps.push({ s: Math.max(0, Math.min(total, bestS)), halfWidth, flare: 0.55, drop });
    }
  }
  return ramps.length ? ramps : null;
}

/**
 * Builds a single editable road path mesh group (surface, sidewalks, shoulders,
 * lane stripes, boulevard median, or dirt ruts).
 */
function buildSingleRoadMesh(road, samples, junctions, mats, halfLen, accessoryColliders, profile, crosswalks, nearbyPavement, layout, graded, refineGrade, footprints, cornerBacking, medianTrees) {
  const spec = getRoadTypeSpec(road.type);
  const swSpec = getSidewalkSpec(road.sidewalk);
  const group = new THREE.Group();
  const supports = [];
  group.name = `Road:${road.id}`;
  group.userData.roadId = road.id;

  const width = spec.width;
  const ASPHALT_RECESS = 0.05;
  const asphaltTopY = spec.yOffset - ASPHALT_RECESS + (graded ? 0.023 : 0);
  const sidewalkTopY = (swSpec.id === "boardwalk" ? 0.120 : swSpec.id === "wide" ? 0.118 : 0.116) + (graded ? 0.023 : 0);
  const sidewalkThickness = 0.16;
  const shoulderTopY = asphaltTopY + 0.003;
  const centerTopY = asphaltTopY + 0.006;

  const surfaceMat =
    spec.surface === "dirt"
      ? mats.dirtMat
      : spec.surface === "sand"
        ? mats.sandRoadMat
        : spec.surface === "cobble"
          ? mats.cobbleMat
          : mats.roadMat;
  const concreteWalkMat = mats.curbSidewalkMat || mats.sidewalkMat;
  const sidewalkMat =
    swSpec.material === "wood"
      ? mats.woodMat
      : swSpec.material === "concrete"
        ? concreteWalkMat
        : null;

  const sections = layout.rows;
  let accumDist = 0;

  const divided = dividedRoadLayout(spec);
  // Raised ends have their own supported deck in bridgeProfiles.
  const ends = layout.freeEnds.filter(start => !isSoftSurface(spec.surface) &&
    !profile?.heights[start ? 0 : samples.length - 1]);
  const bulbs = ends.filter(start => start ? road.culDeSacStart : road.culDeSacEnd);
  const walkWidth = swSpec.extraWidth/2;
  const shape = bulbs.length ? turnaroundShape(width, walkWidth) : null;
  const distances = [0];
  for (let i = 1; i < samples.length; i++) {
    distances.push(distances[i-1]+Math.hypot(samples[i][0]-samples[i-1][0],samples[i][1]-samples[i-1][1]));
  }
  const total = distances.at(-1);
  const trim = Math.min(shape?.trim ?? 0, total*0.42);
  const begin = bulbs.includes(true) ? trim : 0;
  const finish = total - (bulbs.includes(false) ? trim : 0);
  const inTurnaround = (from, to) => divided && (
    (layout.freeEnds.includes(true) && from < divided.clearLength) ||
    (layout.freeEnds.includes(false) && total - to < divided.clearLength));
  const mouths = new Map();
  for (let i = 0; i < samples.length - 1; i++) {
    const size = distances[i+1]-distances[i];
    if (size < 0.05 || distances[i+1] <= begin || distances[i] >= finish) continue;
    const from = Math.max(0,(begin-distances[i])/size);
    const to = Math.min(1,(finish-distances[i])/size);
    const path = from === 0 && to === 1 ? sections[i] : sliceRoadSection(sections[i],from,to);
    if (!mouths.has(true)) mouths.set(true,path[0]);
    mouths.set(false,path.at(-1));
    const [x1, z1] = from ? path[0] : samples[i];
    const [x2, z2] = to < 1 ? path.at(-1) : samples[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1e-7) continue;

    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const angle = Math.atan2(dx, dz);
    const nx = -dz / len;
    const nz = dx / len;
    const onBridge = profile ? profile.wet[i] : road.skipSidewalkAtBridge && Math.abs(midX) > halfLen - 3;
    const nearby = nearbyPavement(midX,midZ,width,road,layout.neighbors.get(i));
    const paved = isSoftSurface(spec.surface)
      ? nearby.filter(s => !isSoftSurface(getRoadTypeSpec(s.road.type).surface))
      : [];
    // Recess only the unpaved approach beneath the paved entrance and concrete
    // apron. Use each station's distance so adjacent spans meet at the same height.
    const row = !paved.length ? path : path.map(([x,z,rx,rz,h]) => {
      let dip = 0;
      for (const s of paved) {
        const t = Math.max(0, Math.min(s.len, (x-s.x)*s.u + (z-s.z)*s.v));
        const gap = Math.hypot(x-s.x-t*s.u, z-s.z-t*s.v) - s.half - s.walk;
        const reach = Math.abs(rx*s.v-rz*s.u)*width/2;
        dip = Math.max(dip, Math.min(1, (reach+1.9-gap)/1.5));
      }
      return [x,z,rx,rz,h-0.048*dip];
    });
    const strip = (offset, w, top, thickness, material, path = row, options = null) => {
      const isRoad = material === mats.roadMat;
      const mesh = roadStrip(path, offset, w, top, thickness, material, accumDist, len, graded, refineGrade, isRoad, isRoad, options);
      if (isRoad && material.userData.viceKeyUniformPaving) flattenPavingColors(mesh);
      mesh.userData.roadId = road.id;
      group.add(mesh);
      return mesh;
    };
    const h0 = profile?.heights[i] || 0, h1 = profile?.heights[i+1] || 0;
    const raised = h0 > 0 || h1 > 0;
    const skipWalk = onBridge && road.skipSidewalkAtBridge;
    const deckWidth = width + (skipWalk ? 0 : swSpec.extraWidth);
    if (raised) {
      const railMat = mats.bridgeStyles[road.bridgeStyle] || mats.bridgeStyles.concrete;
      const steel = railMat !== mats.bridgeStyles.concrete;
      strip(0, deckWidth, -0.02, 0.48, mats.bridgeSlab).castShadow = true;
      if (onBridge && !isNearJunction(midX, midZ, junctions, 0.5)) {
        for (const side of [-1, 1]) {
          const off = side * (deckWidth/2 - 0.12);
          const rx = midX + nx*off, rz = midZ + nz*off;
          strip(-off, 0.26, steel ? 0.77 : 0.64, steel ? 0.20 : 0.60, railMat).castShadow = true;
          if (steel) {
            const post = createWorldBox(0.23, 0.66, 0.25, railMat);
            post.position.set(rx, 0.36 + (h0+h1)/2, rz);
            post.rotation.y = angle;
            group.add(post);
          }
          if (Math.floor((accumDist+len)/13) !== Math.floor(accumDist/13) || !profile.wet[i-1]) {
            const pier = createWorldBox(0.85, 2.8 + (h0+h1)/2, 1.1, mats.bridgeSlab);
            pier.position.set(midX + nx*off*0.72, -1.78 + (h0+h1)/4, midZ + nz*off*0.72);
            pier.rotation.y = angle;
            group.add(pier);
            supports.push({ x: pier.position.x, z: pier.position.z, angle,
              width: .85, depth: 1.1, top: -.38 + (h0+h1)/2, bottom: -3.18 });
          }
        }
      }
    }

    if (sidewalkMat && swSpec.extraWidth > 0 && !skipWalk) {
      const entrances = nearby.filter(s => isSoftSurface(getRoadTypeSpec(s.road.type).surface));
      const pavedNearby = nearby.filter(s => !isSoftSurface(getRoadTypeSpec(s.road.type).surface));
      const walk = swSpec.extraWidth/2;
      const isConcreteWalk = swSpec.material === "concrete";
      const apronTopY = asphaltTopY + 0.016;
      const rampDrop = Math.max(0, sidewalkTopY - (asphaltTopY + 0.010));
      const apronDrop = Math.max(0, sidewalkTopY - apronTopY);
      for (const side of [-1, 1]) {
        const offset = side * (width+walk)/2;
        const clear = clipSidewalkSpans(row, offset, road, spec, width, pavedNearby);
        for (const span of clear) {
          const openings = [];
          const pieces = entrances.length ? visibleMarking(span.path, offset, entrances, false, openings) : [span.path];
          for (const path of pieces) {
            const sameEnd = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]) < 1e-6;
            const atSpanStart = sameEnd(path[0], span.path[0]);
            const atSpanEnd = sameEnd(path.at(-1), span.path.at(-1));
            const startJoin = atSpanStart ? span.startCut : null;
            const endJoin = atSpanEnd ? span.endCut : null;
            const fillet = isConcreteWalk && !raised;
            const startAsphaltCut = fillet && startJoin?.kind === "asphalt";
            const endAsphaltCut = fillet && endJoin?.kind === "asphalt";
            const startOpen = fillet && !atSpanStart;
            const endOpen = fillet && !atSpanEnd;
            const aligned = alignSidewalkCuts(path, offset, walk, startJoin, endJoin);
            if(cornerBacking && surfaceMat===mats.roadMat){
              // Extend under the original curb footprint without changing
              // the roadway's authoritative drive/walk geometry.
              if(startAsphaltCut)appendWalkCornerBacking(cornerBacking,aligned,offset,walk,asphaltTopY-.004,true);
              if(endAsphaltCut)appendWalkCornerBacking(cornerBacking,aligned,offset,walk,asphaltTopY-.004,false);
            }
            const shaped = roundWalkCuts(aligned, offset, walk, startAsphaltCut, endAsphaltCut);
            const curbRamps = isConcreteWalk && !raised
              ? projectCrosswalkRamps(shaped, offset, crosswalks, rampDrop)
              : null;
            const endRamps = isConcreteWalk && !raised && (startOpen || endOpen)
              ? { startDrop: startOpen ? apronDrop : 0, endDrop: endOpen ? apronDrop : 0, length: 0.7 }
              : null;
            const walkOpts = isConcreteWalk
              ? {
                  sidewalkUv: true,
                  curbSide: side,
                  curbRamps,
                  endRamps,
                  capStart: Boolean(startJoin || startOpen || i === 0),
                  capEnd: Boolean(endJoin || endOpen || i === samples.length - 2),
                }
              : null;
            strip(offset, walk, sidewalkTopY, sidewalkThickness, sidewalkMat, shaped, walkOpts);
          }
          for (const path of openings) {
            // Flush concrete transition apron where an unpaved road crosses the sidewalk.
            strip(offset, walk, apronTopY, 0.08, mats.apronMat || mats.sidewalkMat, path);
            footprints?.addStrip(path, offset - walk/2, offset + walk/2);
          }
        }
      }
    }
    strip(0, width, asphaltTopY, 0.06, surfaceMat);
    if (spec.shoulder) {
      for (const side of [-1, 1]) {
        const offset = side * (width/2 - 0.36);
        for (const path of visibleMarking(row, offset, nearby)) {
          strip(offset, 0.16, shoulderTopY, 0.02, mats.shoulderMat, path);
        }
      }
    }

    const parkway = spec.lineStyle === "parkway";
    const medianW = divided?.medianWidth;
    const turning = inTurnaround(distances[i], distances[i+1]);
    const planter = divided && !onBridge && road.median === "planter";
    const cycle = (accumDist + len/2) % 24;
    const planterGap = planter && (cycle <= 4 || cycle >= 18);
    let grassWidth = 0;
    if (spec.lineStyle === "dirt-ruts") {
      for (const side of [-1, 1]) {
        const offset = side * width * 0.24;
        for (const path of visibleMarking(row, offset, paved, true)) {
          const rutMat = spec.surface === "sand" ? mats.sandRutMat : mats.dirtRutMat;
          strip(offset, 0.55, asphaltTopY + 0.005, 0.014, rutMat, path);
        }
      }
    } else if (divided && !turning && !isNearJunction(midX, midZ, junctions, 1.6)) {
      if (!onBridge && (road.median === "grass" || road.median === "grass_wide")) {
        strip(0, parkway ? medianW + 0.6 : 1.55, 0.15, 0.14, mats.sidewalkMat);
        grassWidth = parkway ? medianW : 1.05;
        strip(0, grassWidth, 0.17, 0.16, mats.grassMat);
      } else if (planter) {
        if (!planterGap) strip(0, parkway ? medianW-0.2 : 1.35, 0.17, 0.16, mats.sidewalkMat);
      } else {
        for (const side of [-1, 1]) strip(side * 0.22, 0.2, centerTopY, 0.02, mats.yellowLineMat);
      }
    }

    if (grassWidth) {
      footprints?.addStrip(row, -width/2, -grassWidth/2);
      footprints?.addStrip(row, grassWidth/2, width/2);
    } else {
      footprints?.addStrip(row, -width/2, width/2);
    }

    // Clip the continuous dash pattern to each span, keeping its phase through bends.
    if (!turning && (divided || spec.lineStyle === "yellow-dashed" || spec.lineStyle === "white-dashed")) {
      const period = 4.2, dashLen = divided ? 1.8 : 1.9;
      const laneOff = divided?.stripe;
      for (let d = Math.floor(accumDist/period)*period; d < accumDist+len; d += period) {
        const center = d + period/2;
        const from = Math.max(0, (center - dashLen/2 - accumDist)/len);
        const to = Math.min(1, (center + dashLen/2 - accumDist)/len);
        if (to-from < 1e-5) continue;
        const frac = (center-accumDist)/len;
        if (isNearJunction(x1+dx*frac, z1+dz*frac, junctions, 1.4)) continue;
        if (isNearJunction(x1+dx*frac, z1+dz*frac, crosswalks, 2.2)) continue;
        const dash = sliceRoadSection(row, from, to);
        if (divided) {
          for (const side of [-1, 1]) strip(side*laneOff, 0.2, centerTopY, 0.02, mats.whiteLineMat, dash);
        }
        if (!divided || planterGap) {
          const mat = spec.lineStyle === "white-dashed" ? mats.whiteLineMat : mats.yellowLineMat;
          strip(0, 0.24, centerTopY, 0.02, mat, dash);
        }
      }
    }
    accumDist += len;
  }

  for (const start of ends) {
    const mouth = mouths.get(start);
    if (!mouth) continue;
    const bulb = bulbs.includes(start);
    const materials = {
      asphalt: surfaceMat,
      walk: sidewalkMat || concreteWalkMat,
      paint: mats.shoulderMat,
      sidewalkUv: swSpec.material === "concrete" || !sidewalkMat,
    };
    const cap = bulb ? shape : semicircleShape(width);
    const curb = bulb ? walkWidth : walkWidth || 0.45;
    for (const mesh of turnaroundMeshes(cap,mouth,start,spec,curb,sidewalkTopY,materials,footprints)) {
      mesh.name = bulb ? "CulDeSac" : "RoadEndCap";
      if (mats.roadMat.userData.viceKeyUniformPaving && mesh.material === mats.roadMat) {
        flattenPavingColors(mesh);
      }
      mesh.userData.roadId = road.id;
      group.add(mesh);
    }
  }

  // Parkway grass medians carry interleaved streetlamps and trees, spaced by
  // the road's lampSpacing/treeSpacing (meters; 0 = off). They are derived
  // from the sampled centerline on every rebuild, so stretching, moving, or
  // editing the road (including the spacing sliders) re-renders them in place.
  if (spec.lineStyle === "parkway" && (road.median === "grass_wide" || road.median === "grass")) {
    let seed = 2166136261;
    for (const ch of String(road.id)) {
      seed ^= ch.charCodeAt(0);
      seed = Math.imul(seed, 16777619);
    }
    const rng = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const placedPts = [];
    let lampIndex = 0;
    const placeLamp = (ax, az, angle) => {
      const lamp = createStreetlight();
      lamp.position.set(ax, 0.16, az);
      lamp.rotation.y = angle + (lampIndex % 2 === 0 ? 0 : Math.PI);
      lampIndex++;
      lamp.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      lamp.userData.roadId = road.id;
      lamp.userData.gradeUpright = true;
      lamp.userData.ownsRoadLampMaterials = true;
      group.add(lamp);
    };
    const placeTree = (ax, az) => {
      const roll = rng();
      const tree = roll < 0.3
        ? createPalmTree(0.95 + rng() * 0.25, rng() * Math.PI * 2)
        : createLeafyTree(roll < 0.85 ? "green" : "poinciana", 0.9 + rng() * 0.3);
      tree.name = "RoadMedianTree";
      if (roll >= 0.3) tree.rotation.y = rng() * Math.PI * 2;
      tree.position.set(ax, 0.16, az);
      tree.userData.roadId = road.id;
      tree.userData.gradeUpright = true;
      footprints?.trees.push(tree);
      medianTrees.push(tree);
      group.add(tree);
    };
    const walkSpacing = (spacing, startDist, place) => {
      if (!(spacing > 0)) return;
      let acc = 0;
      let nextDist = startDist;
      for (let i = 0; i < samples.length - 1; i++) {
        const [x1, z1] = samples[i];
        const [x2, z2] = samples[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 0.05) continue;
        const angle = Math.atan2(dx, dz);
        const nx = -dz / segLen;
        const nz = dx / segLen;
        while (nextDist <= acc + segLen) {
          const frac = (nextDist - acc) / segLen;
          if (inTurnaround(nextDist-1, nextDist+1) || nextDist < begin+1 && begin > 0 || nextDist > finish-1 && finish < total) {
            nextDist += spacing;
            continue;
          }
          const px = x1 + dx * frac;
          const pz = z1 + dz * frac;
          const lateral = (rng() - 0.5) * 1.4;
          const ax = px + nx * lateral;
          const az = pz + nz * lateral;
          nextDist += spacing;
          if (profile ? profile.heights[i] || profile.heights[i+1] : Math.abs(px) > halfLen - 3) continue;
          if (isNearJunction(px, pz, junctions, 3.2)) continue;
          // At high density allow tighter packing; at low density keep the
          // original 7m breathing room between lamps and trees.
          const minSep = Math.min(7, spacing * 0.5);
          if (placedPts.some((p) => Math.hypot(ax - p.x, az - p.z) < minSep)) continue;
          placedPts.push({ x: ax, z: az });
          place(ax, az, angle);
          accessoryColliders?.push({ x: ax, z: az, halfW: 0.3, halfD: 0.3 });
        }
        acc += segLen;
      }
    };
    const lampSpacing = road.lampSpacing ?? 30;
    const treeSpacing = road.treeSpacing ?? 30;
    // Offset the two passes by half a cycle so lamps/trees interleave by default.
    walkSpacing(lampSpacing, lampSpacing * 0.5, placeLamp);
    walkSpacing(treeSpacing, treeSpacing, placeTree);
  }

  addWaterContacts(group, supports);
  return group;
}

// These are the same end-face polygons that support cars and pedestrians.
function addBridgeJoint(group, joint, mats) {
  const { deck, pavement, height, road, sidewalk } = joint;
  const spec = getRoadTypeSpec(road.type);
  const addLayer = (ring, bottom, top, material) => {
    if (ring.length < 3) return;
    const shape = new THREE.Shape(ring.map(([x,z]) => new THREE.Vector2(x,z)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: top-bottom, bevelEnabled: false });
    geo.rotateX(Math.PI/2);
    const mesh = new THREE.Mesh(geo, material);
    if (material === mats.roadMat) {
      const count = geo.attributes.position.count;
      const colors = new Float32Array(count * 3);
      colors.fill(1);
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    }
    mesh.position.y = height + top;
    mesh.receiveShadow = true;
    mesh.userData.roadId = road.id;
    group.add(mesh);
  };
  // Recess the infill slightly where it overlaps the inside of the turn.
  addLayer(deck, -0.50, -0.021, mats.bridgeSlab);
  if (sidewalk) {
    const walk = getSidewalkSpec(road.sidewalk);
    addLayer(deck, -0.022, 0.115, walk.material === "wood" ? mats.woodMat : mats.sidewalkMat);
  }
  const surface = spec.surface === "dirt" ? mats.dirtMat :
    spec.surface === "sand" ? mats.sandRoadMat :
    spec.surface === "cobble" ? mats.cobbleMat : mats.roadMat;
  addLayer(pavement, -0.022, spec.yOffset - 0.051, surface);
}

/**
 * Builds the complete road network + crosswalks + road-side utility poles from map.roads.paths
 * (or auto-seeded legacy roads).
 */
export function buildRoadAndPoleGroups(map, mats, poleColliders, cullables, footprints, {indexPavement=true,reuseDrapeSamples,drapeHeightAt=landHeight,editorPreview=false}={}) {
  // Index a snapshot for the many terrain probes during road draping.
  // The editor continues to mutate the original coast and sculpt arrays.
  if (editorPreview) map = editorPreviewSampleMap(map);
  footprints?.clear();
  const halfLen = getIslandHalfLen(map);
  const { sampledRoads, junctions, lines, poles } = getRoadLayout(map);
  // Only paved approaches count toward automatic crosswalks.
  const paved = arm => !isSoftSurface(getRoadTypeSpec(arm.type).surface) && arm.type !== "alley";
  const crossings = junctions.filter(j => j.arms.filter(paved).length >= 3);
  const roadGroup = new THREE.Group();
  const medianTrees = [];
  roadGroup.name = "RoadNetwork";
  const poleGroup = new THREE.Group();
  poleGroup.name = "UtilityPoles";

  // Render roads in elevation order so dirt/alley sit cleanly under paved streets
  const ordered = [...sampledRoads].sort((a, b) => a.spec.yOffset - b.spec.yOffset);
  // Keep the legacy opt-in behavior on other islands. Map 1 uses one
  // compact batch of paint at actual walkable street junctions.
  const marked = [];
  const vicePaint = map?.regionId === "vice-key-1" && mats.fadedJunctionMat;
  if (!vicePaint) for (const jc of crossings) {
    const candidates = jc.arms.filter(a => paved(a) && a.crosswalks).sort((a,b) => a.width-b.width);
    for (const arm of candidates) {
      if (marked.some(m => Math.hypot(m.x-arm.x, m.z-arm.z) < 28)) continue;
      if (Math.hypot(arm.x-jc.x, arm.z-jc.z) < jc.radius) continue;
      addCrosswalk(roadGroup, arm.x, arm.z, Math.max(3.6, arm.width - 0.24), arm.angle, mats.whiteLineMat, 0.044 + bridgeHeight(arm.x, arm.z, map));
      marked.push({ ...arm, radius: 0, rampHalf: 0.78 });
      break;
    }
  }

  const bridges = bridgeProfiles(map);
  const graded = hasTerrainGrade(map);
  const layouts = joinedRoadSections(sampledRoads, bridges);
  const pavement = [];
  for (const { road, spec, samples, width } of sampledRoads) {
    const profile = bridges?.profiles.get(road);
    for (let i = 1; i < samples.length; i++) {
      const [x,z] = samples[i-1];
      const dx = samples[i][0]-x, dz = samples[i][1]-z;
      const len = Math.hypot(dx,dz);
      if (len < 0.05) continue;
      const asphaltHalf = width/2;
      const half = asphaltHalf + 0.1;
      const onBridge = Boolean(profile?.wet?.[i-1]);
      const walk = onBridge && road.skipSidewalkAtBridge ? 0 : getSidewalkSpec(road.sidewalk).extraWidth/2;
      const h0 = profile?.heights?.[i-1] || 0;
      const h1 = profile?.heights?.[i] || 0;
      pavement.push({ road, spec, width, x, z, u: dx/len, v: dz/len, len, half, asphaltHalf, walk, h0, h1, range: len+half+walk+3 });
    }
  }
  const nearbyPavement = createPavementLookup(pavement, sampledRoads.reduce((max,entry)=>Math.max(max,entry.width),0), {indexed:indexPavement});
  if (vicePaint) addViceKeyJunctionPaint(roadGroup, crossings, sampledRoads, pavement, map, graded, vicePaint, marked);
  const cornerBacking = mats.roadMat ? [] : null;
  for (const entry of ordered) {
    const profile = bridges?.profiles.get(entry.road);
    const planted = ["grass", "grass_wide", "planter"].includes(entry.road.median);
    // Traffic can turn across the median from dirt roads and alleys too.
    // Preserve a continuous divider only between two divided approaches.
    const openings = planted ? junctions.filter(j => j.arms.length >= 3 ||
      j.arms.some(a => a.roadId !== entry.id && !getRoadTypeSpec(a.type).hasMedian)) : junctions;
    const stripes = marked.filter(a => a.roadId === entry.id);
    roadGroup.add(buildSingleRoadMesh(entry.road, entry.samples, openings, mats, halfLen, poleColliders, profile, stripes, nearbyPavement, layouts.get(entry.road), graded, graded, footprints, cornerBacking, medianTrees));
  }
  if(cornerBacking)addWalkCornerBacking(roadGroup,cornerBacking,mats.roadMat);
  for (const joint of bridges?.joints ?? []) {
    addBridgeJoint(roadGroup, joint, mats);
    footprints?.addPolygon(joint.pavement);
  }
  if (hasTerrainGrade(map)) {
    // Pole/tree groups remain upright; do not shear trunks or lamp posts.
    const furnishings = [];
    roadGroup.traverse(o => { if (o.userData.gradeUpright) furnishings.push(o); });
    for (const o of furnishings) o.removeFromParent();
    // A few centimetres of render clearance keeps the faceted land from
    // showing through the asphalt/sidewalk where their triangle seams differ.
    // Base-zone terrain has expensive repeated elevation/shore sampling.
    // Sparse-only VP1 is already cheap and the extra memo costs CPU there.
    const reuse = reuseDrapeSamples ?? Boolean(map?.terrain?.elevationZones?.length || map?.terrain?.flattenZones?.length);
    drapeMeshes(roadGroup, map, 0, 0.035, {reuseHeightSamples:reuse,heightAt:drapeHeightAt});
    for (const o of furnishings) {
      o.position.y += landHeight(o.position.x,o.position.z,map);
      roadGroup.add(o);
    }
  }

  const planterBatches = new Map();
  let disposed = false;
  const roadById = new Map(sampledRoads.map(entry => [entry.id, entry]));
  function setPlanterDensity(id, density) {
    if (disposed) return false;
    const entry = roadById.get(id);
    if (!entry) return false;
    const prev = planterBatches.get(id);
    if (prev) {
      disposeRoadPlanters(prev);
      planterBatches.delete(id);
    }
    const { road, width } = entry;
    const spots = roadsidePlanterSpots({
      road, width, density, rows: layouts.get(road).rows, profile: bridges?.profiles.get(road),
      junctions, crosswalks: marked, pavement, poles,
      onGround: (x, z) => isOnLandOrBridge(x, z, 0.15, map),
      heightAt: (x, z) => landHeight(x, z, map),
    });
    if (spots.length) {
      const group = buildRoadPlanters(spots);
      group.userData.roadId = id;
      roadGroup.add(group);
      planterBatches.set(id, group);
    }
    return true;
  }
  function disposePlanters() {
    for (const batch of planterBatches.values()) disposeRoadPlanters(batch);
    planterBatches.clear();
  }
  for (const { road } of sampledRoads) {
    if (road.planterDensity) setPlanterDensity(road.id, road.planterDensity);
  }

  // Render auto-populated utility poles & sagging overhead power lines along roads with poles: true
  function addPoleAt(x, z, armRotY = 0) {
    const pole = createUtilityPole(mats.poleMat, mats.armMat, mats.wireMat, armRotY);
    pole.position.set(x, landHeight(x,z,map), z);
    poleGroup.add(pole);
    poleColliders.push({ x, z, halfW: 0.28, halfD: 0.28 });
    cullables.push({ obj: pole, x, z, tier: "pole" });
  }

  function wirePointsForPole(p) {
    const cosR = Math.cos(p.armRotY);
    const sinR = Math.sin(p.armRotY);
    const y = 4.82 + landHeight(p.x,p.z,map);
    return [
      new THREE.Vector3(p.x - 0.58 * cosR, y, p.z + 0.58 * sinR),
      new THREE.Vector3(p.x + 0.58 * cosR, y, p.z - 0.58 * sinR),
    ];
  }

  // The full list also includes standalone poles placed in the editor.
  for (const p of poles) addPoleAt(p.x, p.z, p.armRotY);
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      if (Math.hypot(line[i + 1].x - line[i].x, line[i + 1].z - line[i].z) > 48) continue;
      const a = wirePointsForPole(line[i]);
      const b = wirePointsForPole(line[i + 1]);
      addPowerWire(poleGroup, a[0], b[0], mats.wireMat, 0.28, 4, cullables);
    }
  }

  // Own the generated road/utility meshes, not globally cached foliage/wire
  // geometry, shared materials, or the planter variant meshes.
  function dispose() {
    if (disposed) return;
    disposed = true;
    disposePlanters();
    const geometries = new Set();
    const lampMaterials = new Set();
    function collect(obj, lamp = false) {
      if (obj.name === "RoadMedianTree") return;
      lamp ||= obj.userData.ownsRoadLampMaterials === true;
      if (obj.isMesh) {
        if (obj.geometry && obj.geometry !== SHARED_WIRE_GEO) geometries.add(obj.geometry);
        if (lamp) {
          for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
            if (mat) lampMaterials.add(mat);
          }
        }
      }
      for (const child of obj.children) collect(child, lamp);
    }
    collect(roadGroup);
    collect(poleGroup);
    for (const geometry of geometries) geometry.dispose();
    for (const material of lampMaterials) material.dispose();
    roadGroup.removeFromParent();
    poleGroup.removeFromParent();
  }
  const editorRoadSource = editorPreview ? {map,sampledRoads,layouts,bridges} : null;
  return { roadGroup, poleGroup, medianTrees, junctions, setPlanterDensity, getPlanterGroup: id => planterBatches.get(id), disposePlanters, dispose, editorRoadSource };
}

// Shared flat opaque paint. Only ground-level paved approaches with a
// concrete sidewalk qualify; prefer the side road where a through road exists.
function addViceKeyJunctionPaint(group, crossings, roads, pavement, map, graded, material, marked) {
  const byId = new Map(roads.map(r=>[r.id,r]));
  const segments = new Map(roads.map(r=>[r.road,[]]));
  for (const s of pavement) segments.get(s.road)?.push(s);
  const positions=[], colors=[];
  const nearest = (x,z,spans) => {
    let best=null;
    for (const s of spans) {
      const t=Math.max(0,Math.min(s.len,(x-s.x)*s.u+(z-s.z)*s.v));
      const px=s.x+t*s.u,pz=s.z+t*s.v,dist=Math.hypot(x-px,z-pz);
      if (!best || dist<best.dist) best={s,x:px,z:pz,dist};
    }
    return best;
  };
  for (const jc of crossings) {
    const arms=jc.arms.filter(a=>{
      const r=byId.get(a.roadId);
      return r?.spec.surface==="asphalt" && !r.spec.hasMedian && getSidewalkSpec(r.road.sidewalk).material==="concrete";
    });
    if (arms.length<2) continue;
    // At T junctions the mutually opposite arms are the through route.
    let through=null;
    for (const a of arms) for (const b of arms) {
      if (a===b || a.dirX*b.dirX+a.dirZ*b.dirZ>-.78) continue;
      const score=(a.roadId===b.roadId?20:0)+a.width+b.width;
      if (!through || score>through.score) through={a,b,score};
    }
    const side=through ? arms.filter(a=>a!==through.a&&a!==through.b) : arms;
    const maxWidth=Math.max(...arms.map(a=>a.width));
    const narrower=arms.filter(a=>a.width<maxWidth-.3);
    const eligible=(narrower.length?narrower:side.length?side:arms).slice().sort((a,b)=>a.width-b.width || Number(b.crosswalks)-Number(a.crosswalks));
    const chosen=[eligible[0]];
    if (arms.length>=4) {
      const opposite=eligible.find(a=>a!==chosen[0] && a.dirX*chosen[0].dirX+a.dirZ*chosen[0].dirZ<-.75);
      if(opposite)chosen.push(opposite);
    }
    for (const arm of chosen) {
      const r=byId.get(arm.roadId), spans=segments.get(r.road);
      const center=nearest(arm.x,arm.z,spans);
      if(!center || center.dist>.25 || bridgeHeight(center.x,center.z,map)>0.01)continue;
      const flip=center.s.u*arm.dirX+center.s.v*arm.dirZ>=0?1:-1;
      const dx=center.s.u*flip,dz=center.s.v*flip,rx=dz,rz=-dx;
      const x=center.x,z=center.z,y=r.spec.yOffset-.05+.012+(graded ? .023 : 0);
      if(marked.some(m=>Math.hypot(m.x-x,m.z-z)<5))continue;
      const corners=(offset,along,w,l)=>[
        [-w/2,-l/2],[w/2,-l/2],[w/2,l/2],[-w/2,l/2]
      ].map(([u,v])=>[x+rx*(offset+u)+dx*(along+v),z+rz*(offset+u)+dz*(along+v)]);
      const half=r.width/2, usable=Math.max(1.2, r.width-.16);
      const count=Math.max(3,Math.floor(usable/.76)), pitch=usable/count;
      const quads=Array.from({length:count},(_,i)=>corners(-usable/2+pitch*(i+.5),0,Math.min(.48,pitch*.64),1.42));
      quads.push(corners(-half/2,1.48,Math.max(.8,half-.46),.23));
      // No painted bars on a curved/off-road approach or over a bridge.
      if(!quads.every(q=>q.every(([px,pz])=>nearest(px,pz,spans)?.dist<=half-.04 && bridgeHeight(px,pz,map)<=.01)))continue;
      for(const [i,q] of quads.entries()) {
        const fade=.93-(i%3)*.035;
        for(const n of [0,2,1,0,3,2]) { positions.push(q[n][0],y,q[n][1]); colors.push(fade,fade,fade); }
      }
      marked.push({...arm,x,z,radius:0,rampHalf:.78});
    }
  }
  if(!positions.length)return;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name="ViceKeyJunctionPaint"; mesh.receiveShadow=true;
  group.add(mesh);
}

/**
 * Adds a crisp zebra crosswalk bar cluster at (cx, cz) oriented along `angle`.
 */
function addCrosswalk(group, cx, cz, roadWidth, angle, stripeMat, yTop = 0.094) {
  const usable = Math.max(1.2, roadWidth - 0.16);
  const stripeCount = Math.max(4, Math.floor(usable / 0.88));
  const pitch = usable / stripeCount;
  const stripeW = Math.min(0.48, pitch * 0.62);
  const perpX = Math.cos(angle);
  const perpZ = -Math.sin(angle);

  for (let i = 0; i < stripeCount; i++) {
    const offset = -usable * 0.5 + pitch * (i + 0.5);
    const stripe = createWorldBox(stripeW, 0.02, 1.48, stripeMat, 2.0);
    stripe.position.set(cx + perpX * offset, yTop - 0.01, cz + perpZ * offset);
    stripe.rotation.y = angle;
    stripe.castShadow = false;
    group.add(stripe);
  }
}

/**
 * Creates a wooden utility pole with cross-arm and dark insulators.
 */
function createUtilityPole(poleMat, armMat, insulatorMat, armRotY = 0) {
  const g = new THREE.Group();
  const poleH = 5.1;

  const pole = createWorldBox(0.22, poleH, 0.22, poleMat, 2.0);
  pole.position.y = poleH * 0.5;
  g.add(pole);

  const arm = createWorldBox(1.55, 0.14, 0.14, armMat, 2.0);
  arm.position.y = poleH - 0.42;
  arm.rotation.y = armRotY;
  g.add(arm);

  const cosR = Math.cos(armRotY);
  const sinR = Math.sin(armRotY);
  for (const off of [-0.58, 0.58]) {
    const ins = createWorldBox(0.1, 0.16, 0.1, insulatorMat, 1.0);
    ins.position.set(off * cosR, poleH - 0.28, -off * sinR);
    g.add(ins);
  }

  return g;
}

const SHARED_WIRE_GEO = new THREE.BoxGeometry(0.018, 0.018, 1);

/**
 * Adds a sagging dark overhead power wire between two 3D points as a single
 * cullable group. Uses layer 1 to skip the redundant normal-outline pass.
 */
function addPowerWire(group, p1, p2, wireMat, sag = 0.28, segments = 4, cullables = null) {
  const spanGroup = new THREE.Group();
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const s0 = sag * 4 * t0 * (1 - t0);
    const s1 = sag * 4 * t1 * (1 - t1);

    const ax = THREE.MathUtils.lerp(p1.x, p2.x, t0);
    const ay = THREE.MathUtils.lerp(p1.y, p2.y, t0) - s0;
    const az = THREE.MathUtils.lerp(p1.z, p2.z, t0);

    const bx = THREE.MathUtils.lerp(p1.x, p2.x, t1);
    const by = THREE.MathUtils.lerp(p1.y, p2.y, t1) - s1;
    const bz = THREE.MathUtils.lerp(p1.z, p2.z, t1);

    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.05) continue;

    const seg = new THREE.Mesh(SHARED_WIRE_GEO, wireMat);
    seg.scale.z = len + 0.04;
    seg.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    seg.lookAt(bx, by, bz);
    seg.castShadow = false;
    seg.receiveShadow = false;
    seg.layers.set(1);
    spanGroup.add(seg);
  }
  group.add(spanGroup);
  if (cullables) {
    cullables.push({
      obj: spanGroup,
      x: (p1.x + p2.x) * 0.5,
      z: (p1.z + p2.z) * 0.5,
      x1: p1.x,
      z1: p1.z,
      x2: p2.x,
      z2: p2.z,
      tier: "wire",
    });
  }
  return spanGroup;
}

// Break the pale sand stripe where sheltered, brackish water meets the
// bank. Paint the existing wall and rim vertices, rather than creating a
// water shader pass, moving the coast, or changing the beach brush.
function stainBackwaterBank(geometry, dryColor, tint, rim = false) {
  const [cx, cz, rx, rz] = tint;
  const bright = new THREE.Color(rim ? "#968458" : "#94835a");
  const wet = new THREE.Color(rim ? "#675d3d" : "#605940");
  const out = new THREE.Color(), mud = new THREE.Color();
  const points = geometry.attributes.position;
  const colors = new Float32Array(points.count * 3);
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    const q = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
    // Blend only inside the same footprint that tints the silty water.
    const local = 1 - THREE.MathUtils.smoothstep(q, 0.46, 1);
    const grain = Math.sin(x * .72 + z * .34) * .18 + Math.cos(x * .36 - z * .85) * .12;
    const exposure = THREE.MathUtils.clamp((rim ? .50 : .60 + y * .38) + grain, 0, 1);
    mud.copy(wet).lerp(bright, exposure);
    out.copy(dryColor).lerp(mud, local).toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

// Intersecting authored road ribbons share world-space asphalt UVs but can
// overlap at the same height. Give their existing color buffers the same
// value, including road end caps and driveway openings, so a different
// curb gradient cannot flash through the overlapping road. Keep the exact
// geometry, grading, lane markings, and collision footprint unchanged.
function flattenPavingColors(mesh) {
  mesh.geometry.attributes.color?.array.fill(1);
}

// Paint onto the original tiny shared canvases before their first GPU upload.
// Use quiet, seamless, pixel-sized weathering rather than conspicuous tire
// tracks that would visibly repeat every four metres and cross junctions.
function polishViceKeyPaving(texture, concrete, seed) {
  const canvas = texture.image;
  const ctx = canvas.getContext("2d");
  const size = canvas.width;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const wrap = n => ((n % size) + size) % size;
  const fleck = (x, z, w, h) => {
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) {
      ctx.fillRect(wrap(x + dx), wrap(z + dz), 1, 1);
    }
  };
  if (concrete) {
    const half = size / 2;
    // Individual sun-bleached slabs, not a checkerboard: a few small shifts
    // between pours, and the same seam treatment at both sides of the tile.
    const tones = ["rgba(131,119,95,.075)", "rgba(255,248,220,.065)",
      "rgba(103,123,132,.045)", "rgba(158,144,119,.035)"];
    for (let slab = 0; slab < 4; slab++) {
      const x = slab % 2 * half, z = Math.floor(slab / 2) * half;
      ctx.fillStyle = tones[slab];
      ctx.fillRect(x + 1, z + 1, half - 2, half - 2);
      for (let i = 0; i < 11; i++) {
        const px = x + 2 + Math.floor(random() * (half - 4));
        const pz = z + 2 + Math.floor(random() * (half - 4));
        ctx.fillStyle = i % 3 === 0 ? "rgba(107,94,76,.14)" : "rgba(128,138,133,.075)";
        ctx.fillRect(px, pz, i % 4 === 0 ? 2 : 1, 1);
      }
    }
    ctx.fillStyle = "rgba(83,91,91,.19)";
    for (const n of [half - 1, size - 1]) {
      ctx.fillRect(n, 0, 1, size);
      ctx.fillRect(0, n, size, 1);
    }
    ctx.fillStyle = "rgba(255,255,239,.16)";
    for (const n of [0, half]) {
      ctx.fillRect(n, 0, 1, size);
      ctx.fillRect(0, n, size, 1);
    }
  } else {
    // Layer broad faint worn/dirty spots beneath the small aggregate pixels.
    for (let i = 0; i < 16; i++) {
      const x = Math.floor(random() * size), z = Math.floor(random() * size);
      const rx = 2 + Math.floor(random() * size / 11), rz = 2 + Math.floor(random() * size / 13);
      ctx.fillStyle = i % 3 === 0 ? "rgba(150,145,127,.07)" : "rgba(28,29,34,.075)";
      for (let dy = -rz; dy <= rz; dy++) {
        const span = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy / rz) ** 2)));
        fleck(x - span, z + dy, span * 2 + 1, 1);
      }
    }
    for (let i = 0; i < size * 2; i++) {
      ctx.fillStyle = i % 3 === 0 ? "rgba(163,158,142,.16)" : "rgba(28,31,39,.15)";
      fleck(Math.floor(random() * size), Math.floor(random() * size), 1, 1);
    }
  }
  // Preserve nearest pixel detail up close, but filter small texels when
  // minified so the new grain and seams do not crawl as the camera moves.
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
}

/**
 * Builds the entire 3D Coastal Island, Ocean, Layered Shoreline, Beach,
 * Sidewalk-lined Road Network, Crosswalks, Bridges, Piers, and Utility Poles/Power Lines.
 */
export function buildIslandTerrain(map = null, roadFootprints = null, {
  editorTerrainChunks = false, editorStaticMatrices = false, gameplayTerrainChunks = false, indexPavement = true, reuseDrapeSamples, drapeHeightAt = landHeight, editorPartialTerrainUploads = true, indexShoreline = false,
} = {}) {
  // This map has been finalized before gameplay boot. Register before the
  // expensive cap tessellation and road build, not after it. The editor
  // passes editorTerrainChunks=true and retains mutable uncached inputs.
  if (!editorTerrainChunks) {
    registerStaticCoastline(map?.terrain);
    registerStaticRoadLayout(map);
  }
  const freezeLocked = editorTerrainChunks && editorStaticMatrices;
  const partialTerrainUploads=editorTerrainChunks&&editorPartialTerrainUploads&&
    !new URLSearchParams(globalThis.location?.search??"").has("editorFullTerrainUpload");
  const root = new THREE.Group();
  root.name = "IslandTerrain";

  const halfLen = getIslandHalfLen(map);
  const bridgeExtent = getBridgeExtent(map);
  const crossStreetsX = getCrossStreetsX(map);
  const northRoadBaseZ = getNorthRoadBaseZ(map);
  const southRoadZ = getSouthRoadZ(map);
  const scaleX = halfLen / ISLAND_HALF_LEN;

  const harbor = map?.regionId === RUST_HARBOR_ID;
  const mangrove = map?.regionId === MANGROVE_BAY_ID;
  // The beach brush and sand roads share the exact same grain pattern.
  const beachSandColor = harbor ? "#ebd1a0" : mangrove ? "#dac292" : "#eedca8";
  const grassTex = createGrassTexture(harbor ? "#767d51" : mangrove ? "#8f9b63" : "#7dc243", 901);
  const sandTex = createDrivewayTexture(beachSandColor, 902);
  const sidewalkTex = createConcreteTexture("#cfd4d8", 904);
  const curbSidewalkTex = createSidewalkTexture(harbor ? "#989489" : "#cfd4d8", 904);
  const plazaConcreteTex = createConcreteTexture(harbor ? "#989489" : "#c4c9ce", 905);
  const lotAsphaltTex = createDrivewayTexture(harbor ? "#62625e" : "#515762", 908);
  const roadAsphaltTex = createAsphaltTexture("#4d535e", 909);
  const woodTex = createWoodPlankTexture("#9c6b42", 903);
  const dirtTex = createDrivewayTexture(mangrove?"#947857":"#b78f5c", 906);
  // Separate texture instance so its tiling cannot alter the beach brush.
  // The beach shader samples at world/3; road UVs are world/4, so scale by 4/3.
  const sandRoadTex = createDrivewayTexture(beachSandColor, 902);
  sandRoadTex.repeat.set(4/3, 4/3);
  const cobbleTex = createConcreteTexture("#666c75", 907);
  const viceKeyPaving = map?.regionId === "vice-key-1";
  if (viceKeyPaving) {
    polishViceKeyPaving(sidewalkTex, true, 904);
    polishViceKeyPaving(plazaConcreteTex, true, 905);
    polishViceKeyPaving(lotAsphaltTex, false, 908);
    polishViceKeyPaving(roadAsphaltTex, false, 909);
  }

  const grassMat = harbor ? createPixelMaterial(harborFinish("grass"),{color:"#aaa77d",vertexColors:true}) : createPixelMaterial(grassTex);
  let beachSurface;
  const sandMat = createPixelMaterial(sandTex);
  const shoreSandMat = createPixelMaterial(harbor ? "#948873" : "#ecd8a4");
  const shoreWallMat = createPixelMaterial(harbor ? "#736a59" : "#c9b386");
  const stainedBankMat = createPixelMaterial("#ffffff", { vertexColors: true });
  const water = new WaterSystem(map, { indexShoreline });
  const oceanMat = water.oceanMaterial;
  const surfaceBias = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };
  const markingBias = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const roadMat = harbor ? createPixelMaterial(harborFinish("asphalt"),{color:"#696965",vertexColors:true,...surfaceBias}) : createPixelMaterial(roadAsphaltTex, {vertexColors:true,...surfaceBias});
  roadMat.userData.viceKeyUniformPaving = viceKeyPaving;
  const dirtMat = createPixelMaterial(dirtTex, surfaceBias);
  const dirtRutMat = createPixelMaterial("#967145", surfaceBias);
  const sandRoadMat = createPixelMaterial(sandRoadTex, surfaceBias);
  const sandRutMat = createPixelMaterial("#cbb184", surfaceBias);
  const cobbleMat = createPixelMaterial(cobbleTex, surfaceBias);
  const sidewalkMat = harbor ? createPixelMaterial(harborFinish("pavement"),{color:"#989489",...surfaceBias}) : createPixelMaterial(sidewalkTex, surfaceBias);
  const apronMat = harbor ? createPixelMaterial(harborFinish("pavement"),{color:"#858176",...surfaceBias}) : createPixelMaterial(sidewalkTex, {color:"#bcc1c6",...surfaceBias});
  const curbSidewalkMat = createPixelMaterial(curbSidewalkTex, {...surfaceBias,vertexColors:true});
  const yellowLineMat = createPixelMaterial(harbor?"#c7a95f":"#f5ca48", markingBias);
  const whiteLineMat = createPixelMaterial(harbor?"#cfcbc1":"#f0ede2", markingBias);
  const shoulderMat = createPixelMaterial(harbor?"#b0aea6":"#d8dce0", markingBias);
  const woodMat = createPixelMaterial(woodTex, surfaceBias);
  const pilingMat = createPixelMaterial("#664428");
  const bridgeRailMat = createPixelMaterial("#d7dce0");
  const poleMat = createPixelMaterial("#6b4a30");
  const armMat = createPixelMaterial("#573b26");
  const wireMat = createPixelMaterial("#252038");

  const roadMaterials = {
    bridgeStyles: { concrete: createPixelMaterial("#efe3c7"), teal: createPixelMaterial("#18b5ad"), coral: createPixelMaterial("#ff7059") },
    bridgeSlab: createPixelMaterial("#737988"),
    grassMat: harbor ? createPixelMaterial(grassTex) : grassMat,
    roadMat,
    dirtMat,
    dirtRutMat,
    sandRoadMat,
    sandRutMat,
    cobbleMat,
    sidewalkMat,
    apronMat,
    curbSidewalkMat,
    yellowLineMat,
    whiteLineMat,
    ...(viceKeyPaving ? {fadedJunctionMat:createPixelMaterial("#d5d1bf",{...markingBias,vertexColors:true})} : {}),
    shoulderMat,
    woodMat,
    poleMat,
    armMat,
    wireMat,
  };

  // =========================================================
  // 1. STYLIZED 2.5D OCEAN (compact 3D wave grid in gameplay, flat 2-tri plane in editor)
  // =========================================================
  const oceanGeo = editorTerrainChunks ? new THREE.PlaneGeometry(2400, 2400) : createOceanWaveGeometry();
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = OCEAN_SURFACE_Y;
  ocean.receiveShadow = true;
  if (!editorTerrainChunks) {
    ocean.frustumCulled = false;
    water.attachOceanMesh(ocean);
  } else {
    water.setVertexWavesEnabled(false);
  }
  root.add(ocean);

  // =========================================================
  // 2 & 3. EXTRUDED ISLAND LANDMASS + SAND RIM + BEACH
  // =========================================================
  function offsetPolygonOutward(poly, dist) {
    const n = poly.length;
    if (n < 3) return poly;
    let area2 = 0;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      area2 += a[0] * b[1] - b[0] * a[1];
    }
    const sign = area2 >= 0 ? 1 : -1;
    const out = [];
    for (let i = 0; i < n; i++) {
      const prev = poly[(i - 1 + n) % n];
      const curr = poly[i];
      const next = poly[(i + 1) % n];
      const d1x = curr[0] - prev[0];
      const d1z = curr[1] - prev[1];
      const l1 = Math.hypot(d1x, d1z) || 1;
      const n1x = (sign * d1z) / l1;
      const n1z = (-sign * d1x) / l1;

      const d2x = next[0] - curr[0];
      const d2z = next[1] - curr[1];
      const l2 = Math.hypot(d2x, d2z) || 1;
      const n2x = (sign * d2z) / l2;
      const n2z = (-sign * d2x) / l2;

      let nx = n1x + n2x;
      let nz = n1z + n2z;
      const nl = Math.hypot(nx, nz);
      if (nl < 1e-4) {
        nx = n1x;
        nz = n1z;
      } else {
        nx /= nl;
        nz /= nl;
      }
      out.push([curr[0] + nx * dist, curr[1] + nz * dist]);
    }
    return out;
  }

  function disposeGroupGeometries(grp) {
    if (!grp) return;
    const geometries = new Set();
    grp.traverse(child => {
      if (child.isMesh && child.geometry) geometries.add(child.geometry);
    });
    for (const geometry of geometries) geometry.dispose();
  }

  let northPts = [];
  let southPts = [];
  let gradedCap, gradedChunks, originalGrass, isletGroup, isletGradedCap, isletGradedChunks;
  const runtimeChunks = gameplayTerrainChunks && !editorTerrainChunks;
  let terrainOverview = false;
  function applyTerrainRenderVisibility(cap, chunks) {
    if (chunks) {
      cap.visible = terrainOverview;
      chunks.visible = !terrainOverview;
    }
  }
  let landGroup = new THREE.Group();
  landGroup.name = "IslandLandGroup";
  root.add(landGroup);

  function buildLandMeshes(activeMap, brushPreview = false) {
    if (editorTerrainChunks) activeMap = editorPreviewSampleMap(activeMap);
    gradedCap = gradedChunks = originalGrass = isletGroup = isletGradedCap = isletGradedChunks = null;
    const grp = new THREE.Group();
    grp.name = "IslandLandGroup";
    const activeHalfLen = getIslandHalfLen(activeMap);
    const activeScaleX = activeHalfLen / ISLAND_HALF_LEN;
    const activeNorthRoadBaseZ = getNorthRoadBaseZ(activeMap);
    const customPoly = getCustomIslandPolygon(activeMap);
    if (customPoly?.length === 0) {
      northPts = [];
      southPts = [];
      return grp;
    }

    const islandShape = new THREE.Shape();
    const sandRimShape = new THREE.Shape();

    const nextNorthPts = [];
    const nextSouthPts = [];

    if (customPoly) {
      islandShape.moveTo(customPoly[0][0], customPoly[0][1]);
      for (let i = 1; i < customPoly.length; i++) {
        islandShape.lineTo(customPoly[i][0], customPoly[i][1]);
      }
      islandShape.closePath();

      const rimPoly = offsetPolygonOutward(customPoly, 0.38);
      sandRimShape.moveTo(rimPoly[0][0], rimPoly[0][1]);
      for (let i = 1; i < rimPoly.length; i++) {
        sandRimShape.lineTo(rimPoly[i][0], rimPoly[i][1]);
      }
      sandRimShape.closePath();

      for (let i = 0; i < customPoly.length; i++) {
        nextNorthPts.push(customPoly[i]);
      }
    } else {
      const { north, south } = plateauEdges(activeMap);
      nextNorthPts.push(...north);
      nextSouthPts.push(...south);

      islandShape.moveTo(nextNorthPts[0][0], nextNorthPts[0][1]);
      for (let i = 1; i < nextNorthPts.length; i++) islandShape.lineTo(nextNorthPts[i][0], nextNorthPts[i][1]);
      for (let i = nextSouthPts.length - 1; i >= 0; i--) islandShape.lineTo(nextSouthPts[i][0], nextSouthPts[i][1]);
      islandShape.closePath();

      // Warm sand beach rim peeking out around the whole island edge
      sandRimShape.moveTo(nextNorthPts[0][0] - 0.4, nextNorthPts[0][1] - 0.35);
      for (let i = 1; i < nextNorthPts.length; i++) sandRimShape.lineTo(nextNorthPts[i][0], nextNorthPts[i][1] - 0.35);
      for (let i = nextSouthPts.length - 1; i >= 0; i--) sandRimShape.lineTo(nextSouthPts[i][0], nextSouthPts[i][1] + 0.35);
      sandRimShape.closePath();
    }

    northPts = nextNorthPts;
    southPts = nextSouthPts;

    const islands = [islandShape], rims = [sandRimShape];
    const isletShapes = [], isletRims = [];
    if (customPoly) {
      const vectors = ring => ring.map(([x, z]) => new THREE.Vector2(x, z));
      function addHoles(shape, rim, holes = []) {
        for (const hole of holes) {
          shape.holes.push(new THREE.Path(vectors(hole)));
          rim.holes.push(new THREE.Path(vectors(hole)));
        }
      }
      addHoles(islandShape, sandRimShape, activeMap.terrain.holes);
      for (const [outer, ...holes] of activeMap.terrain.islets ?? []) {
        const shape = new THREE.Shape(vectors(outer));
        const rim = new THREE.Shape(vectors(offsetPolygonOutward(outer, 0.38)));
        addHoles(shape, rim, holes);
        isletShapes.push(shape);
        isletRims.push(rim);
      }
    }
    // Editor props remain independently draggable; excavate the rendered terrain
    // from the saved prop transforms when starting gameplay.
    const poolOpenings = editorTerrainChunks ? [] : poolGroundOpenings(activeMap);
    const mainGround = openPoolGroundShapes(islands,poolOpenings);
    const isletGround = openPoolGroundShapes(isletShapes,poolOpenings);
    const backwater = activeMap?.terrain?.backwaterTint;
    const wallMaterial = backwater ? stainedBankMat : shoreWallMat;
    const sandRimGeo = new THREE.ExtrudeGeometry(openPoolGroundShapes(rims,poolOpenings), { depth: 0.45, bevelEnabled: false });
    sandRimGeo.rotateX(Math.PI / 2);
    if (backwater) stainBackwaterBank(sandRimGeo, shoreSandMat.color, backwater, true);
    const sandRimMesh = new THREE.Mesh(sandRimGeo, backwater ? stainedBankMat : shoreSandMat);
    sandRimMesh.position.y = -0.22;
    sandRimMesh.receiveShadow = true;
    grp.add(sandRimMesh);

    // Main grass island plateau
    const islandGeo = new THREE.ExtrudeGeometry(mainGround, {
      depth: 1.0,
      bevelEnabled: false,
    });
    islandGeo.rotateX(Math.PI / 2);
    if (backwater) stainBackwaterBank(islandGeo, shoreWallMat.color, backwater);

    const uvAttr = islandGeo.attributes.uv;
    const posAttr = islandGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      uvAttr.setXY(i, posAttr.getX(i) / 4.0, posAttr.getZ(i) / 4.0);
    }
    uvAttr.needsUpdate = true;

    const widths = activeMap?.terrain?.beachWidths;
    let surface = grassMat;
    const strokes = activeMap?.terrain?.beachStrokes;
    if (customPoly && (strokes?.length || widths?.length === customPoly.length)) {
      beachSurface ??= createBeachSurface(grassMat, sandTex,
        hasTerrainGrade(activeMap) ? 7 : 4,
        activeMap?.regionId === "vice-key-1",
        { concrete: plazaConcreteTex, asphalt: lotAsphaltTex });
      surface = beachSurface.rebuild(customPoly, widths, strokes, activeMap.terrain.islets);
    }
    const grassCuts = activeMap?.terrain?.grassCuts;
    const graded = Boolean(hasTerrainGrade(activeMap) || grassCuts);
    if (graded) {
      const walls = islandGeo.groups.filter(g => g.materialIndex===1)
        .flatMap(g=>Array.from({length:g.count},(_,i)=>g.start+i));
      islandGeo.clearGroups();
      islandGeo.setIndex(walls);
      gradedCap = buildGradedCap(mainGround,activeMap,surface,brushPreview);
      originalGrass = gradedCap.geometry;
      if (grassCuts && !brushPreview) {
        gradedCap.geometry = cutGrassGeometry(originalGrass, grassCuts);
        if (!editorTerrainChunks) {
          originalGrass.dispose();
          originalGrass = null;
        }
      }
      grp.add(gradedCap);
      if (runtimeChunks && !brushPreview) {
        gradedChunks = buildGameplayTerrainChunks(gradedCap);
        if (gradedChunks) grp.add(gradedChunks);
        applyTerrainRenderVisibility(gradedCap, gradedChunks);
      }
    }
    const islandMesh = new THREE.Mesh(islandGeo, graded ? wallMaterial : [surface, wallMaterial]);
    islandMesh.position.y = 0.0;
    islandMesh.receiveShadow = true;
    grp.add(islandMesh);

    if (isletShapes.length) {
      isletGroup = new THREE.Group();
      isletGroup.name = "IslandIsletsGroup";
      const isletSandRimGeo = new THREE.ExtrudeGeometry(openPoolGroundShapes(isletRims,poolOpenings), { depth: 0.45, bevelEnabled: false });
      isletSandRimGeo.rotateX(Math.PI / 2);
      if (backwater) stainBackwaterBank(isletSandRimGeo, shoreSandMat.color, backwater, true);
      const isletSandRimMesh = new THREE.Mesh(isletSandRimGeo, backwater ? stainedBankMat : shoreSandMat);
      isletSandRimMesh.position.y = -0.22;
      isletSandRimMesh.receiveShadow = true;
      isletGroup.add(isletSandRimMesh);

      const isletGeo = new THREE.ExtrudeGeometry(isletGround, {
        depth: 1.0,
        bevelEnabled: false,
      });
      isletGeo.rotateX(Math.PI / 2);
      if (backwater) stainBackwaterBank(isletGeo, shoreWallMat.color, backwater);
      const iUvAttr = isletGeo.attributes.uv;
      const iPosAttr = isletGeo.attributes.position;
      for (let i = 0; i < iPosAttr.count; i++) {
        iUvAttr.setXY(i, iPosAttr.getX(i) / 4.0, iPosAttr.getZ(i) / 4.0);
      }
      iUvAttr.needsUpdate = true;

      if (graded) {
        const walls = isletGeo.groups.filter(g => g.materialIndex === 1)
          .flatMap(g => Array.from({ length: g.count }, (_, i) => g.start + i));
        isletGeo.clearGroups();
        isletGeo.setIndex(walls);
        isletGradedCap = buildGradedCap(isletGround, activeMap, surface, brushPreview);
        if (grassCuts && !brushPreview) {
          const uncut = isletGradedCap.geometry;
          isletGradedCap.geometry = cutGrassGeometry(uncut, grassCuts);
          uncut.dispose();
        }
        isletGroup.add(isletGradedCap);
        if (runtimeChunks && !brushPreview) {
          isletGradedChunks = buildGameplayTerrainChunks(isletGradedCap);
          if (isletGradedChunks) isletGroup.add(isletGradedChunks);
          applyTerrainRenderVisibility(isletGradedCap, isletGradedChunks);
        }
      }
      const isletMesh = new THREE.Mesh(isletGeo, graded ? wallMaterial : [surface, wallMaterial]);
      isletMesh.position.y = 0.0;
      isletMesh.receiveShadow = true;
      isletGroup.add(isletMesh);
      grp.add(isletGroup);
    }

    // North-east golden sandy beach strip (skip if custom polygon is concave/small around north)
    if (!customPoly) {
      const beachShape = new THREE.Shape();
      const beachXStart = -24 * activeScaleX;
      const beachXEnd = 108 * activeScaleX;
      const beachSteps = 28;
      const bOuter = [];
      const bInner = [];
      for (let i = 0; i <= beachSteps; i++) {
        const x = beachXStart + (i / beachSteps) * (beachXEnd - beachXStart);
        const b = getIslandBoundsZ(x, activeMap);
        if (!b) continue;
        bOuter.push([x, b.northZ + 0.1]);
        bInner.push([x, Math.min(b.northZ + 14.0, activeNorthRoadBaseZ - 4.8)]);
      }
      if (bOuter.length > 2) {
        beachShape.moveTo(bOuter[0][0], bOuter[0][1]);
        for (let i = 1; i < bOuter.length; i++) beachShape.lineTo(bOuter[i][0], bOuter[i][1]);
        for (let i = bInner.length - 1; i >= 0; i--) beachShape.lineTo(bInner[i][0], bInner[i][1]);
        beachShape.closePath();

        const beachGeo = new THREE.ExtrudeGeometry(openPoolGroundShapes([beachShape],poolOpenings), { depth: 0.055, bevelEnabled: false });
        beachGeo.rotateX(Math.PI / 2);
        const bUv = beachGeo.attributes.uv;
        const bPos = beachGeo.attributes.position;
        for (let i = 0; i < bPos.count; i++) {
          bUv.setXY(i, bPos.getX(i) / 3.0, bPos.getZ(i) / 3.0);
        }
        bUv.needsUpdate = true;

        const beachMesh = new THREE.Mesh(beachGeo, sandMat);
        beachMesh.position.y = 0.055;
        beachMesh.receiveShadow = true;
        grp.add(beachMesh);
      }
    }

    return grp;
  }

  root.remove(landGroup);
  landGroup = buildLandMeshes(map);
  root.add(landGroup);

  let walkways;
  function rebuildWalkways(nextMap) {
    if (walkways) {
      root.remove(walkways);
      disposeGroupGeometries(walkways);
      for (const mat of new Set(walkways.children.map(mesh => mesh.material))) mat.dispose();
    }
    walkways = nextMap?.terrain?.walkways?.length ? buildIslandWalkways(nextMap) : null;
    if (walkways) {
      root.add(walkways);
      if (freezeLocked) freezeEditorStaticMatrices(walkways);
    }
  }
  rebuildWalkways(map);

  // =========================================================
  // 4 & 5. ROAD NETWORK (Sidewalks, Medians, Crosswalks) + UTILITY POLES
  // =========================================================
  const poleColliders = [];
  const cullables = [];
  let roadLayers = buildRoadAndPoleGroups(map, roadMaterials, poleColliders, cullables, roadFootprints, {indexPavement,reuseDrapeSamples,drapeHeightAt,editorPreview:editorTerrainChunks});
  let { roadGroup, poleGroup } = roadLayers;
  root.add(roadGroup);
  root.add(poleGroup);

  function rebuildRoads(nextMap) {
    if (!editorTerrainChunks) registerStaticRoadLayout(nextMap);
    roadLayers.dispose();
    poleColliders.length = 0;
    for (let i = cullables.length - 1; i >= 0; i--) {
      if (cullables[i].tier === "pole" || cullables[i].tier === "wire") {
        cullables.splice(i, 1);
      }
    }
    roadLayers = buildRoadAndPoleGroups(nextMap, roadMaterials, poleColliders, cullables, roadFootprints, {indexPavement,reuseDrapeSamples,drapeHeightAt,editorPreview:editorTerrainChunks});
    ({ roadGroup, poleGroup } = roadLayers);
    root.add(roadGroup);
    root.add(poleGroup);
    if (freezeLocked) {
      freezeEditorStaticMatrices(roadGroup);
      freezeEditorStaticMatrices(poleGroup);
    }
    return { roadGroup, poleGroup, junctions: roadLayers.junctions };
  }

  // =========================================================
  // 6. WEST & EAST CAUSEWAY BRIDGES + OVERHEAD HIGHWAY GANTRY
  // =========================================================
  if (!Array.isArray(map?.roads?.paths)) {
  for (const side of [-1, 1]) {
    const startX = side * (halfLen - 5);
    const endX = side * bridgeExtent;
    const midX = (startX + endX) * 0.5;
    const len = Math.abs(endX - startX);
    const bz = getMainRoadZ(startX, map);

    const deck = createWorldBox(len, 0.45, 11.4, sidewalkMat, 4.0);
    deck.position.set(midX, -0.18, bz);
    root.add(deck);

    for (const gz of [-5.5, 5.5]) {
      const rail = createWorldBox(len, 0.65, 0.35, bridgeRailMat, 4.0);
      rail.position.set(midX, 0.35, bz + gz);
      root.add(rail);
    }

    const supports = [];
    for (let px = Math.min(startX, endX) + 8; px < Math.max(startX, endX); px += 14) {
      for (const pz of [-4.2, 4.2]) {
        const pier = createWorldBox(1.2, 2.2, 1.2, bridgeRailMat, 2.0);
        pier.position.set(px, -1.2, bz + pz);
        root.add(pier);
        supports.push({ x: px, z: bz + pz, width: 1.2, depth: 1.2, top: -.1, bottom: -2.3 });
      }
    }
    addWaterContacts(root, supports);
  }

  // East Bridge Overhead Highway Gantry Sign
  const gantryX = halfLen - 10;
  const gantryZ = getMainRoadZ(gantryX, map);
  const gantryMat = createPixelMaterial("#cfd4d8");
  const signBoardMat = createPixelMaterial("#226b48");
  for (const gz of [-6.0, 6.0]) {
    const leg = createWorldBox(0.45, 5.4, 0.45, gantryMat);
    leg.position.set(gantryX, 2.7, gantryZ + gz);
    root.add(leg);
  }
  const crossBeam = createWorldBox(0.45, 0.45, 12.5, gantryMat);
  crossBeam.position.set(gantryX, 5.2, gantryZ);
  root.add(crossBeam);

  const gantryBoard = createWorldBox(0.3, 1.8, 7.6, signBoardMat);
  gantryBoard.position.set(gantryX - 0.15, 4.8, gantryZ);
  root.add(gantryBoard);
  }

  // Piers are now spawned as editable world objects in game3d/world.js
  function disposeDetachedOriginalGrass() {
    if (originalGrass && originalGrass !== gradedCap?.geometry) originalGrass.dispose();
  }

  function rebuildTerrain(nextMap, { brushPreview = false } = {}) {
    if (!editorTerrainChunks) {
      registerStaticCoastline(nextMap?.terrain);
      registerStaticRoadLayout(nextMap);
    }
    disposeDetachedOriginalGrass();
    root.remove(landGroup);
    disposeGroupGeometries(landGroup);
    landGroup = buildLandMeshes(nextMap, brushPreview);
    root.add(landGroup);
    if (freezeLocked) freezeEditorStaticMatrices(landGroup);
    if (!brushPreview) rebuildWalkways(nextMap);

    water.updateTerrain(nextMap);
  }

  // Brush edits affect only the grass surface. Reuse the unpainted terrain
  // so restoring a stroke also restores its original triangles exactly.
  function updateGrassCuts(nextMap) {
    if (runtimeChunks) {
      rebuildTerrain(nextMap);
      return;
    }
    const { grassCuts } = nextMap.terrain;
    if (!originalGrass || (!grassCuts && !hasTerrainGrade(nextMap))) {
      rebuildTerrain(nextMap);
      return;
    }
    if (gradedChunks) {
      landGroup.remove(gradedChunks);
      disposeGroupGeometries(gradedChunks);
      gradedChunks = null;
    }
    if (gradedCap.geometry !== originalGrass) gradedCap.geometry.dispose();
    gradedCap.geometry = grassCuts ? cutGrassGeometry(originalGrass, grassCuts) : originalGrass;
    gradedCap.visible = true;
  }

  function updateTerrainHeights(nextMap, bounds = null) {
    if (!gradedCap) {
      rebuildTerrain(nextMap);
      return;
    }
    // Reuse one copied, registered sample view across the cap, uncut grass
    // and islets. Never register the editor's mutable terrain/rings.
    const sampleMap = editorTerrainChunks ? editorPreviewSampleMap(nextMap) : nextMap;
    if(partialTerrainUploads)for(const geometry of [gradedCap.geometry,originalGrass,isletGradedCap?.geometry]){
      if(geometry)registerEditorTerrainUpload(geometry);
    }
    const updated = updateGradedCapHeights(gradedCap.geometry, sampleMap, bounds);
    if (originalGrass && originalGrass !== gradedCap.geometry) {
      updateGradedCapHeights(originalGrass, sampleMap, bounds);
    }
    const isletUpdated = isletGradedCap && updateGradedCapHeights(isletGradedCap.geometry, sampleMap, bounds);
    if (updated) refreshChunkBounds(gradedChunks,bounds);
    if (isletUpdated) refreshChunkBounds(isletGradedChunks,bounds);
  }

  function refreshChunkBounds(chunks, bounds) {
    if (chunks) {
      const point = new THREE.Vector3();
      const pad = 4;
      for (const chunk of chunks.children) {
        const cb = chunk.geometry.boundingBox;
        if (bounds && cb && (cb.max.x < bounds.minX - pad || cb.min.x > bounds.maxX + pad ||
            cb.max.z < bounds.minZ - pad || cb.min.z > bounds.maxZ + pad)) continue;
        const index = chunk.geometry.index;
        const pos = chunk.geometry.attributes.position;
        const nextBox = new THREE.Box3();
        const { start, count } = chunk.geometry.drawRange;
        for (let i = start; i < Math.min(index.count, start + count); i++) {
          nextBox.expandByPoint(point.fromBufferAttribute(pos, index.getX(i)));
        }
        chunk.geometry.boundingBox = nextBox;
        chunk.geometry.boundingSphere = nextBox.getBoundingSphere(new THREE.Sphere());
        if (chunk.userData.terrainChunk) chunk.geometry.boundingSphere.radius += 1e-6;
      }
    }
  }

  // Full editor island replacement owns these assets. Shared road foliage,
  // wire/planter assets and contact shaders are handled by roadLayers first.
  // Harbor/walkway finish textures are globally cached, so dispose materials
  // but only the explicitly created private island textures.
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    roadLayers.dispose();
    disposeDetachedOriginalGrass();
    disposeGroupGeometries(root);
    const materials = new Set([
      grassMat, sandMat, shoreSandMat, shoreWallMat, stainedBankMat, pilingMat, bridgeRailMat,
      ...Object.values(roadMaterials).filter(mat => mat.isMaterial),
      ...Object.values(roadMaterials.bridgeStyles),
    ]);
    root.traverse(obj => {
      if (!obj.isMesh) return;
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        if (mat) materials.add(mat);
      }
    });
    materials.delete(oceanMat);
    materials.delete(beachSurface?.material);
    for (const mat of materials) mat.dispose();
    for (const texture of [grassTex,sandTex,sidewalkTex,curbSidewalkTex,plazaConcreteTex,lotAsphaltTex,roadAsphaltTex,woodTex,dirtTex,sandRoadTex,cobbleTex]) {
      texture.dispose();
    }
    beachSurface?.dispose();
    water.dispose();
    root.removeFromParent();
  }

  // The editor creates and replaces these scenery subtrees; the ocean
  // stays dynamic, and editable world objects live in a separate scene root.
  if (freezeLocked) freezeEditorStaticMatrices(root, ocean);
  return {
    group: root,
    ocean,
    dispose,
    get isletGroup() { return isletGroup; },
    get editorLandGroup() { return editorTerrainChunks ? landGroup : null; },
    setIsletsVisible(visible) {
      if (isletGroup) isletGroup.visible = visible;
    },
    get roadGroup() { return roadGroup; },
    get medianTrees() { return roadLayers.medianTrees; },
    get editorRoadSource() { return roadLayers.editorRoadSource; },
    get walkways() { return walkways; },
    get poleGroup() { return poleGroup; },
    rebuildRoads,
    rebuildTerrain,
    updateGrassCuts,
    updateTerrainHeights,
    setTerrainRenderOverview(overview) {
      if (!runtimeChunks || terrainOverview === overview) return;
      terrainOverview = overview;
      applyTerrainRenderVisibility(gradedCap, gradedChunks);
      applyTerrainRenderVisibility(isletGradedCap, isletGradedChunks);
    },
    setTerrainChunksVisible(visible) {
      if (!editorTerrainChunks || !gradedCap) return;
      if (visible && !gradedChunks) {
        gradedChunks = chunkGradedCap(gradedCap);
        landGroup.add(gradedChunks);
        if (freezeLocked) freezeEditorStaticMatrices(gradedChunks);
      }
      gradedCap.visible = !visible;
      if (gradedChunks) gradedChunks.visible = visible;
    },
    rebuildWalkways,
    setRoadPlanterDensity(id, density) {
      const rebuilt = roadLayers.setPlanterDensity(id, density);
      if (rebuilt && freezeLocked) freezeEditorStaticMatrices(roadLayers.getPlanterGroup(id));
      return rebuilt;
    },
    disposeRoadPlanters() { roadLayers.disposePlanters(); },
    disposeRoadLayers() { roadLayers.dispose(); },
    paintBeachStroke(stroke) {
      if (stroke.shape === "polygon") beachSurface.drawPolygon(stroke);
      else for (let i = 0; i < stroke.points.length; i += 2) beachSurface.drawSegment(stroke, i);
    },
    get northPts() { return northPts; },
    get southPts() { return southPts; },
    poleColliders,
    water,
    cullables,
  };
}
