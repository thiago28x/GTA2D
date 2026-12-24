import { layout as jacarandaRanch } from "./jacaranda-ranch.js";
import { layout as cypressCourt } from "./cypress-court.js";
import { layout as kingfisherSplit } from "./kingfisher-split.js";
import { layout as buttonwoodBend } from "./buttonwood-bend.js";
import { layout as evergreenFamilyHouse } from "./evergreen-family-house.js";

// The rear rooms use the same shell as the exterior; the street-facing edge
// stays at z=.61, including its door and adjoining angled garage.
const palmBendRearDepth = 2.65;

// Label and palette live in the building preset. Keep these dimensions shared
// by the renderer, editor ground resolver and authoritative collision.
export const FLORIDA_HOME_LAYOUTS = {
  jacarandaRanch, cypressCourt, kingfisherSplit, buttonwoodBend, evergreenFamilyHouse,
  biscayne: {
    lot: [14.8,13.1],
    parts: [
      { role:"main", x:-.65, z:-2.62, w:8.45, d:4.8, h:2.69, ridge:1.05 },
      { role:"wing", x:-3.96, z:.18, w:3.95, d:4.33, h:2.54, ridge:.87 },
      { role:"garage", x:4.06, z:-2.30, w:3.52, d:4.97, h:2.38, ridge:.85 },
    ],
    entry: [-.83,-.22,2.08,1.45,"hip"],
    palms: [[-4.85,4.15,.65]],
    windows: [[0,.96,1.36,1.72,1.04],[1,-.07,1.29,1.96,1.07]],
    palette: { wall:"#ecbb9d", wing:"#f2d2a9", roof:"#326f67", trim:"#f4e2c8", door:"#388379", garage:"#dbdac6" },
  },
  coral: {
    lot: [13.95,13.6],
    parts: [
      { role:"main", x:-.66, z:-2.44, w:6.75, d:5.20, h:4.99, ridge:1.12 },
      { role:"wing", x:-3.4, z:-.60, w:3.78, d:4.65, h:2.48, ridge:.70 },
      { role:"garage", x:3.15, z:-.22, w:3.47, d:5.02, h:2.47, ridge:.69 },
    ],
    entry: [-3.36,1.725,2.18,1.05,"flat"],
    palms: [[-4.65,4.54,.71]],
    windows: [[0,-1.75,3.62,1.25,1.20],[0,.02,3.62,1.42,1.20],[0,1.75,3.62,1.13,1.20],[1,1.16,1.36,.75,1.05]],
    palette: { wall:"#ebd2b0", wing:"#e4b2a1", roof:"#a75d4b", trim:"#f4e7cf", door:"#446980", garage:"#e6d4c0" },
  },
  suncoast: {
    lot: [14.5,13.3],
    parts: [
      { role:"main", x:0, z:-2.94, w:9.70, d:4.53, h:2.75, ridge:1.13 },
      { role:"screen", x:-3.67, z:.24, w:3.45, d:4.36, h:2.36, ridge:.72 },
      { role:"garage", x:3.45, z:.22, w:3.52, d:4.77, h:2.41, ridge:.92 },
    ],
    entry: [.04,-.675,2.37,1.13,"flat"],
    palms: [[-4.95,4.5,.62],[-1.52,3.25,.38]],
    windows: [[0,1.30,1.39,.74,.91]],
    palette: { wall:"#cde0c2", wing:"#81a9a0", roof:"#5d7b7f", trim:"#eadfc3", door:"#2f6b66", garage:"#d7e4d2" },
  },
  palmBend: {
    lot: [16.0,13.25],
    // Extend only the rear lawn; lot[1] still sets the original driveway edge.
    rearYardDepth: 1.75,
    parts: [
      { role:"main", x:1.39, z:-2.23-palmBendRearDepth/2, w:7.9, d:5.68+palmBendRearDepth,
        h:2.93, ridge:1.0, roofRearExtension:palmBendRearDepth },
      { role:"wing", x:3.89, z:-.04, w:3.43, d:3.36, h:2.51, ridge:.79 },
      { role:"garage", x:-2.99, z:.02, w:3.51, d:5.36, h:2.34, ridge:1.09, heading:-.465 },
    ],
    entry: [1.08,.61,2.29,1.4,"flat"],
    palms: [[4.9,4.26,.74],[3.1,4.97,.54]],
    windows: [[0,-1.64,1.44,1.13,.96],[1,-.05,1.41,2.09,.98]],
    // Rear bedroom and frosted bath; leave the storage-room wall blank.
    rearWindows: [[-.81,1.85,1.60,.53,"#73a2ac"],[2.065,1.98,.80,.42,"#b6cacc"]],
    palette: { wall:"#b3d4db", wing:"#89b3bb", roof:"#557376", trim:"#f2e6d3", door:"#b96855", garage:"#d8e7df" },
  },
};

export function suburbanYard(layout) {
  const [width, frontDepth] = layout.lot;
  const rear = layout.rearYardDepth ?? 0;
  return {width, depth:frontDepth+rear, centerZ:-rear/2};
}

export function suburbanLayout(recipe) {
  return FLORIDA_HOME_LAYOUTS[recipe.suburban];
}

export function suburbanPartBoxes(layout, scale = 1) {
  const wallT = 0.28;
  const out = [];
  for (const part of [...layout.parts, ...(layout.projections ?? [])]) {
    const { x, z, w, d, heading = 0, role } = part;
    if (role === "garage") {
      // Hollow 3-wall garage collider (open front) so players can pull inside.
      const c = Math.cos(heading), s = Math.sin(heading);
      const addWall = (lx, lz, hw, hd) => out.push({
        x: (x + lx * c + lz * s) * scale,
        z: (z - lx * s + lz * c) * scale,
        halfW: hw * scale,
        halfD: hd * scale,
        heading,
      });
      addWall(-w / 2 + wallT / 2, 0, wallT / 2, d / 2);
      addWall(w / 2 - wallT / 2, 0, wallT / 2, d / 2);
      addWall(0, -d / 2 + wallT / 2, w / 2, wallT / 2);
    } else {
      out.push({ x: x * scale, z: z * scale, halfW: w * scale / 2, halfD: d * scale / 2, heading });
    }
  }
  return out;
}

export function suburbanBodyBounds(layout) {
  const xs=[], zs=[];
  for(const {x,z,halfW,halfD,heading} of suburbanPartBoxes(layout)) {
    const c=Math.abs(Math.cos(heading)),s=Math.abs(Math.sin(heading));
    xs.push(x-halfW*c-halfD*s,x+halfW*c+halfD*s);
    zs.push(z-halfW*s-halfD*c,z+halfW*s+halfD*c);
  }
  return { minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs) };
}

// Keep the facade and the shared driveway resolver on the same garage spec.
export function suburbanGarageBays(garage) {
  if (garage.bays !== 2) return [{ x: 0, w: garage.doorW ?? 2.69, h: 2.02 }];
  const w = (garage.w - 1.02) / 2;
  const x = (w + .34) / 2;
  return [{ x: -x, w, h: 2.12 }, { x, w, h: 2.12 }];
}

export function suburbanDrive(layout) {
  const garage=layout.parts.find(p=>p.role==="garage");
  const heading=garage.heading || 0;
  const dx=Math.sin(heading),dz=Math.cos(heading);
  const near=garage.d/2+.015;
  // Leave a little space at the end so the angled driveway never paints a neighbour's lot.
  const halfW = garage.bays === 2 ? garage.w / 2 - .22 : Math.max(1.56, (garage.doorW ?? 0) / 2 + .10);
  let far = (layout.lot[1]/2-.56-garage.z)/dz;
  if (garage.bays === 2) {
    far -= Math.abs(dx) * halfW / dz;
    if (Math.abs(dx) > 1e-4) {
      const sideEdge = layout.lot[0] / 2 - .20 - halfW * dz;
      far = Math.min(far, (sideEdge - Math.sign(dx) * garage.x) / Math.abs(dx));
    }
  }
  return {
    x: garage.x+dx*(near+far)/2, z: garage.z+dz*(near+far)/2,
    halfW, halfD:(far-near)/2, heading,
  };
}

export function suburbanHasFence(seed) {
  return (Math.trunc(seed) & 1) === 0;
}
