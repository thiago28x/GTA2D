import * as THREE from "three";
import { roadFinishSettings } from "./paint-finish.js";
import { createElCaminoBody, createRallyWheelTexture } from "./el-camino.js";
import { createCarWheel, createExtrudedCarBody } from "./geometry.js";
import {
  createCarSideTexture,
  createCarWrapTexture,
  createPixelMaterial,
  createWheelTexture,
  createCyberWheelTexture,
  getSharedDoorwayMaterial,
  shadeHex,
} from "./textures.js";
import { attachVehicleAccessories } from "./accessories.js";
import { buildEvergladesAirboat } from "./archetypes/everglades-airboat.js";
import { CHERRY_TRUCK_TOP } from "./cherry-poppers-truck.js";
import { REFERENCE_CAR_SPECS, makeCarSpec } from "./reference-specs.js";
import { FAMOUS_CAR_IDS, FAMOUS_CAR_SPECS } from "./famous-cars.js";
import { BRAZIL_CAR_IDS, BRAZIL_CAR_SPECS } from "./brazil-cars.js";
import { PROFILES } from "./show-models/profiles.js";
import {
  SPECIAL_VEHICLE_CATALOG,
  SPECIAL_VEHICLE_ORDER,
  buildSpecialVehicle,
  isSpecialVehicle,
} from "./special-vehicles.js";

export const BASE_CAR_SPECS = {
  redHatchback: makeCarSpec({
    id: "redHatchback",
    name: "Folkswagen Gulf",
    label: "1. Folkswagen Gulf",
    width: 1.44,
    xRear: -1.41,
    xFront: 1.41,
    yBottom: 0.18,
    wheels: [
      { x: -0.92, y: 0.22, radius: 0.22, archR: 0.26 },
      { x: 0.90, y: 0.22, radius: 0.22, archR: 0.26 },
    ],
    upperPoints: [
      { x: 1.43, y: 0.33, tag: "front" },
      { x: 1.39, y: 0.51, tag: "hood" },
      { x: 0.76, y: 0.68, tag: "windshield" },
      { x: 0.24, y: 1.06, tag: "roof" },
      { x: -0.96, y: 1.06, tag: "rearWindow" },
      { x: -1.36, y: 0.68, tag: "rear" },
      { x: -1.43, y: 0.56, tag: "rear" },
      { x: -1.43, y: 0.28, tag: "rear" },
    ],
    palette: {
      body: "#161922",
      bodyLight: "#353946",
      bodyDark: "#0c0e15",
      trim: "#262830",
      bumper: "#262830",
      grille: "#1c1e24",
      glass: "#283545",
      glassHighlight: "#526b82",
      rim: "#cfd5dc",
    },
    sideWindows: [
      [
        [-0.08, 0.72],
        [0.64, 0.72],
        [0.24, 1.00],
        [-0.08, 1.00],
      ],
      [
        [-0.96, 0.72],
        [-0.18, 0.72],
        [-0.18, 1.00],
        [-0.90, 1.00],
      ],
    ],
    pillarsX: [-0.13],
    doorHandlesX: [0.06, -0.58],
    beltlineY: 0.66,
    trimY: 0.42,
    shaping: { cabinTaper: 0.20, roofCrown: 0.055, noseTaper: 0.065, tailTaper: 0.05, noseRound: 0.045 },
    features: {
      narrowGrille: true,
    },
  }),

  tanCompactSedan: makeCarSpec({
    id: "tanCompactSedan",
    name: "Toyoda Corrala",
    label: "2. Toyoda Corrala",
    width: 1.48,
    xRear: -1.61,
    xFront: 1.61,
    yBottom: 0.18,
    wheels: [
      { x: -1.02, y: 0.22, radius: 0.22, archR: 0.26 },
      { x: 1.00, y: 0.22, radius: 0.22, archR: 0.26 },
    ],
    upperPoints: [
      { x: 1.63, y: 0.34, tag: "front" },
      { x: 1.58, y: 0.49, tag: "hood" },
      { x: 0.84, y: 0.67, tag: "windshield" },
      { x: 0.28, y: 1.03, tag: "roof" },
      { x: -0.54, y: 1.03, tag: "rearWindow" },
      { x: -1.08, y: 0.69, tag: "trunk" },
      { x: -1.60, y: 0.62, tag: "rear" },
      { x: -1.63, y: 0.28, tag: "rear" },
    ],
    palette: {
      body: "#cbb27d",
      bodyLight: "#d9c496",
      bodyDark: "#9c8558",
      trim: "#282a30",
      bumper: "#26282f",
      grille: "#1c1f26",
      glass: "#263342",
      glassHighlight: "#4e667e",
      rim: "#d2d7de",
    },
    sideWindows: [
      [
        [0.02, 0.71],
        [0.72, 0.71],
        [0.28, 0.97],
        [0.02, 0.97],
      ],
      [
        [-0.82, 0.71],
        [-0.08, 0.71],
        [-0.08, 0.97],
        [-0.52, 0.97],
      ],
    ],
    pillarsX: [-0.03],
    doorHandlesX: [0.16, -0.54],
    beltlineY: 0.65,
    trimY: 0.42,
    shaping: { cabinTaper: 0.21, roofCrown: 0.055, noseTaper: 0.065, tailTaper: 0.045, noseRound: 0.045 },
    features: {
      narrowGrille: false,
    },
  }),

  slateBoxySedan: makeCarSpec({
    id: "slateBoxySedan",
    name: "Volvlo 240 Brick",
    label: "3. Volvlo 240 Brick",
    width: 1.52,
    xRear: -1.71,
    xFront: 1.71,
    yBottom: 0.18,
    wheels: [
      { x: -1.06, y: 0.22, radius: 0.22, archR: 0.27 },
      { x: 1.04, y: 0.22, radius: 0.22, archR: 0.27 },
    ],
    upperPoints: [
      { x: 1.73, y: 0.40, tag: "front" },
      { x: 1.69, y: 0.60, tag: "hood" },
      { x: 0.78, y: 0.70, tag: "windshield" },
      { x: 0.34, y: 1.06, tag: "roof" },
      { x: -0.68, y: 1.06, tag: "rearWindow" },
      { x: -1.06, y: 0.71, tag: "trunk" },
      { x: -1.70, y: 0.66, tag: "rear" },
      { x: -1.73, y: 0.28, tag: "rear" },
    ],
    palette: {
      body: "#8e9fab",
      bodyLight: "#a4b4c0",
      bodyDark: "#637380",
      trim: "#262b33",
      bumper: "#262b33",
      grille: "#20252d",
      chrome: "#cbd3da",
      glass: "#263342",
      glassHighlight: "#4e667d",
      rim: "#d4dae0",
    },
    sideWindows: [
      [
        [0.02, 0.74],
        [0.64, 0.74],
        [0.34, 1.01],
        [0.02, 1.01],
      ],
      [
        [-0.86, 0.74],
        [-0.08, 0.74],
        [-0.08, 1.01],
        [-0.64, 1.01],
      ],
    ],
    pillarsX: [-0.03],
    doorHandlesX: [0.16, -0.58],
    beltlineY: 0.68,
    trimY: 0.44,
    shaping: { cabinTaper: 0.18, roofCrown: 0.05, noseTaper: 0.055, tailTaper: 0.04, noseRound: 0.04 },
    features: {
      luxuryGrille: true,
    },
  }),

  silverLuxurySedan: makeCarSpec({
    id: "silverLuxurySedan",
    name: "Merciless E350",
    label: "4. Merciless E350",
    width: 1.56,
    xRear: -1.74,
    xFront: 1.74,
    yBottom: 0.18,
    wheels: [
      { x: -1.08, y: 0.23, radius: 0.23, archR: 0.27 },
      { x: 1.08, y: 0.23, radius: 0.23, archR: 0.27 },
    ],
    upperPoints: [
      { x: 1.76, y: 0.36, tag: "front" },
      { x: 1.71, y: 0.54, tag: "hood" },
      { x: 0.88, y: 0.70, tag: "windshield" },
      { x: 0.32, y: 1.05, tag: "roof" },
      { x: -0.54, y: 1.05, tag: "rearWindow" },
      { x: -1.10, y: 0.72, tag: "trunk" },
      { x: -1.72, y: 0.64, tag: "rear" },
      { x: -1.76, y: 0.28, tag: "rear" },
    ],
    palette: {
      body: "#c8cdd2",
      bodyLight: "#e0e4e8",
      bodyDark: "#8c949e",
      trim: "#282d36",
      bumper: "#2a2f38",
      grille: "#21262e",
      chrome: "#e6eaee",
      glass: "#253140",
      glassHighlight: "#516982",
      rim: "#e0e4ea",
    },
    sideWindows: [
      [
        [0.02, 0.74],
        [0.74, 0.74],
        [0.32, 0.99],
        [0.02, 0.99],
      ],
      [
        [-0.90, 0.74],
        [-0.08, 0.74],
        [-0.08, 0.99],
        [-0.53, 0.99],
      ],
    ],
    pillarsX: [-0.03],
    doorHandlesX: [0.18, -0.56],
    beltlineY: 0.68,
    trimY: 0.42,
    shaping: { cabinTaper: 0.21, roofCrown: 0.055, noseTaper: 0.07, tailTaper: 0.05, noseRound: 0.05 },
    features: {
      sunroof: true,
      luxuryGrille: true,
    },
  }),

  yellowTaxiCab: makeCarSpec({
    id: "yellowTaxiCab",
    name: "Taxi",
    label: "5. Taxi",
    width: 1.52,
    xRear: -1.66,
    xFront: 1.66,
    yBottom: 0.18,
    wheels: [
      { x: -1.02, y: 0.22, radius: 0.22, archR: 0.27 },
      { x: 1.02, y: 0.22, radius: 0.22, archR: 0.27 },
    ],
    upperPoints: [
      { x: 1.68, y: 0.37, tag: "front" },
      { x: 1.63, y: 0.56, tag: "hood" },
      { x: 0.80, y: 0.70, tag: "windshield" },
      { x: 0.32, y: 1.06, tag: "roof" },
      { x: -0.62, y: 1.06, tag: "rearWindow" },
      { x: -1.04, y: 0.70, tag: "trunk" },
      { x: -1.65, y: 0.64, tag: "rear" },
      { x: -1.68, y: 0.28, tag: "rear" },
    ],
    palette: {
      body: "#ebb01e",
      bodyLight: "#f7c948",
      bodyDark: "#b87f10",
      trim: "#1f2229",
      bumper: "#1f2229",
      grille: "#181a20",
      chrome: "#5e6570",
      glass: "#263342",
      glassHighlight: "#4e667e",
      rim: "#cfd5dc",
    },
    sideWindows: [
      [
        [0.02, 0.74],
        [0.68, 0.74],
        [0.32, 1.00],
        [0.02, 1.00],
      ],
      [
        [-0.86, 0.74],
        [-0.08, 0.74],
        [-0.08, 1.00],
        [-0.58, 1.00],
      ],
    ],
    pillarsX: [-0.03],
    doorHandlesX: [0.16, -0.56],
    beltlineY: 0.67,
    trimY: 0.42,
    checkerY: 0.53,
    shaping: { cabinTaper: 0.19, roofCrown: 0.052, noseTaper: 0.06, tailTaper: 0.045, noseRound: 0.045 },
    features: {
      sideTrim: false,
      taxiCheckers: true,
      taxiSign: true,
    },
  }),
};

export const CAR_SPECS = {
  ...BASE_CAR_SPECS,
  ...REFERENCE_CAR_SPECS,
  ...FAMOUS_CAR_SPECS,
  ...BRAZIL_CAR_SPECS,
};

// Roster #1-26 are spec-built cars; #27-58 are hand-built special vehicles;
// #59+ are post-special spec-built additions (kept after #58 so numbering stays intact).
const POST_SPECIAL_SPEC_IDS = ["elCamino", "flameSabre", "homerPinkSedan", ...FAMOUS_CAR_IDS, ...BRAZIL_CAR_IDS];
const CORE_SPEC_IDS = Object.keys(CAR_SPECS).filter((id) => !POST_SPECIAL_SPEC_IDS.includes(id));
export const CAR_ORDER = [...CORE_SPEC_IDS, ...SPECIAL_VEHICLE_ORDER, ...POST_SPECIAL_SPEC_IDS];

export const CAR_CATALOG = CAR_ORDER.map((id) => {
  if (isSpecialVehicle(id)) {
    return SPECIAL_VEHICLE_CATALOG.find((v) => v.id === id);
  }
  const s = CAR_SPECS[id];
  return {
    id: s.id,
    name: s.name,
    label: s.label,
    length: s.length,
    width: s.width,
    height: s.height,
    color: s.palette.body,
  };
});

function withColorOverride(spec, colorHex) {
  if (!colorHex || typeof colorHex !== "string") return spec;
  return {
    ...spec,
    palette: {
      ...spec.palette,
      body: colorHex,
      bodyLight: shadeHex(colorHex, 0.09),
      bodyDark: shadeHex(colorHex, -0.14, 0.3),
    },
  };
}


/**
 * Opening front doors (prototype: Toyoda Corrala only).
 * The body is one extruded profile with the door painted into the side
 * texture, so each door is a separate hinged panel sitting just proud of
 * the side cap, over a dark doorway cover that hides the painted door
 * when the panel swings open. Panel and cover follow the cabin tumblehome
 * (same taper math as createExtrudedCarBody) so the glass tucks in.
 * Returns [{ group, side, open, target }] with open/target in 0..1;
 * the viewer animates group.rotation.y = side * open * DOOR_SWING.
 */
export const DOOR_SWING = 1.05; // ~60 degrees

// Vehicles where front side-swinging doors do not make sense or use a custom shell
const DOOR_EXCLUDED_IDS = new Set([
  "cityBus",
  "fireTruck",
  "iceCreamTruck",
  "garbageTruck",
  "conchTrain",
  "beachBuggy",
  "flintstoneCar",
  "airboat",
  "hippieBus",
  "kombi",
  "elCamino",
]);

// Shared flat-color materials for door parts so 40+ cars reuse the same GPU materials
const _sharedDoorColorMats = new Map();
function getSharedDoorColorMat(hex, extra = null) {
  const key = extra ? `${hex}|ds` : hex;
  let mat = _sharedDoorColorMats.get(key);
  if (!mat) {
    mat = createPixelMaterial(hex, extra || undefined);
    mat.userData.shared = true;
    _sharedDoorColorMats.set(key, mat);
  }
  return mat;
}

function createDoorPanel(points, depth, material, spec, side, zBase, uvBounds = null) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  let geo = depth > 0
    ? new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
    : new THREE.ShapeGeometry(shape);
  const beltY = spec.beltlineY ?? 0.65;
  const upperSpan = Math.max(0.08, spec.height - beltY);
  const taper = spec.shaping?.cabinTaper ?? 0.17;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const uSpan = uvBounds ? Math.max(1e-5, uvBounds.xMax - uvBounds.xMin) : 1;
  const vSpan = uvBounds ? Math.max(1e-5, uvBounds.yMax - uvBounds.yMin) : 1;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    if (uvBounds && uv) {
      const u = Math.max(0, Math.min(1, (x - uvBounds.xMin) / uSpan));
      const v = Math.max(0, Math.min(1, (y - uvBounds.yMin) / vSpan));
      uv.setXY(i, u, v);
    }
    let zScale = 1;
    if (y > beltY) {
      const t = Math.min(1, (y - beltY) / upperSpan);
      zScale = 1 - taper * (t * t * (3 - 2 * t));
    }
    pos.setZ(i, side * ((spec.width * 0.5 + zBase) * zScale + pos.getZ(i)));
  }
  if (side < 0) {
    // Mirroring z flips winding; reverse each triangle so normals face out.
    const flat = geo.index ? geo.toNonIndexed() : geo;
    for (const attr of Object.values(flat.attributes)) {
      const item = attr.itemSize, arr = attr.array;
      for (let i = 0; i < attr.count; i += 3) {
        for (let k = 0; k < item; k++) {
          const a = (i + 1) * item + k, b = (i + 2) * item + k;
          [arr[a], arr[b]] = [arr[b], arr[a]];
        }
      }
    }
    geo = flat;
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildOpeningDoors(bodyGroup, spec, assets) {
  // The panel order and outlines are deterministic for a fixed catalog recipe.
  let panelIndex = 0;
  function doorShapeMesh(points, depth, material, spec, side, zBase, bounds) {
    return roadMesh(assets, "panel" + panelIndex++, material,
      () => createDoorPanel(points, depth, material, spec, side, zBase, bounds));
  }
  if (!spec || DOOR_EXCLUDED_IDS.has(spec.id)) return [];
  const win = spec.sideWindows?.[0];
  if (!win || win.length < 3) return [];

  const winMinX = Math.min(...win.map((p) => p[0]));
  const winMaxX = Math.max(...win.map((p) => p[0]));
  const winMinY = Math.min(...win.map((p) => p[1]));
  const winMaxY = Math.max(...win.map((p) => p[1]));

  const frontWheel = [...(spec.wheels || [])].sort((a, b) => b.x - a.x)[0];
  const archRearX = frontWheel
    ? frontWheel.x - (frontWheel.archR ?? frontWheel.radius + 0.05)
    : 99;

  const rearX = winMinX - 0.04;
  // Keep door hinge cleanly behind the front wheel well
  const hingeX = Math.min(winMaxX + 0.08, archRearX - 0.02);
  if (hingeX - rearX < 0.35) return [];

  const yBottom = Math.max(0.22, (spec.yBottom ?? 0.18) + 0.05);
  const beltY = Math.max(yBottom + 0.16, Math.min(winMinY - 0.01, spec.beltlineY ?? 0.65));

  const topPts = win.filter((p) => p[1] >= winMaxY - 0.04);
  const botPts = win.filter((p) => p[1] < winMaxY - 0.04);
  const topFrontX = Math.min(hingeX, Math.max(...(topPts.length ? topPts : win).map((p) => p[0])) + 0.02);
  const botFrontX = Math.min(hingeX + 0.02, Math.max(...(botPts.length ? botPts : win).map((p) => p[0])) + 0.02);

  // Split at beltlineY so triangulation never cuts diagonally across the
  // vertical-to-tapered cabin bend (which otherwise dips behind the side cap).
  const lowerOutline = [
    [rearX, yBottom], [hingeX, yBottom], [hingeX + 0.02, beltY], [rearX, beltY],
  ];
  const upperOutline = [
    [rearX, beltY], [hingeX + 0.02, beltY],
    [botFrontX, Math.max(beltY + 0.02, winMinY)],
    [topFrontX, winMaxY + 0.01],
    [rearX, winMaxY + 0.01],
  ];

  const doorPaint = assets ? createPixelMaterial : getSharedDoorColorMat;
  const bodyMat = doorPaint(spec.palette.body);
  const glassMat = doorPaint(spec.palette.glass);
  const trimMat = doorPaint(spec.palette.trim || "#262830");
  const innerMat = doorPaint("#4a4238", { side: THREE.DoubleSide });
  const doorwayMat = assets ? createPixelMaterial(getSharedDoorwayMaterial().map, {
    side: THREE.DoubleSide,
  }) : getSharedDoorwayMaterial();
  const doorwayUvBounds = {
    xMin: rearX,
    xMax: hingeX + 0.02,
    yMin: yBottom,
    yMax: winMaxY + 0.01,
  };
  const midWinX = (winMinX + winMaxX) * 0.5;
  const glassPts = win.map(([x, y]) => [
    Math.min(hingeX, Math.max(rearX + 0.02, x + (x > midWinX ? -0.015 : 0.015))),
    y + 0.008,
  ]);
  const handleCandidate = (spec.doorHandlesX || []).find(
    (hx) => hx > rearX + 0.08 && hx < hingeX - 0.08
  );
  const handleX = handleCandidate ?? (rearX + (hingeX - rearX) * 0.24);
  const handleY = Math.max(yBottom + 0.14, beltY - 0.06);
  const hasTrim = Number.isFinite(spec.trimY) && spec.trimY > yBottom + 0.04 && spec.trimY < beltY - 0.04;
  const doors = [];

  for (const side of [1, -1]) {
    // Stylized cabin interior silhouette split at beltlineY; hidden when closed (0 GPU cost).
    const doorway = new THREE.Group();
    doorway.name = side > 0 ? "DoorwayRight" : "DoorwayLeft";
    doorway.add(doorShapeMesh(lowerOutline, 0.014, doorwayMat, spec, side, 0.012, doorwayUvBounds));
    doorway.add(doorShapeMesh(upperOutline, 0.014, doorwayMat, spec, side, 0.012, doorwayUvBounds));
    doorway.visible = false;
    bodyGroup.add(doorway);

    // Hinged door panel: hidden when closed so parked/driving cars pay 0 extra draw calls!
    const hinge = new THREE.Group();
    hinge.name = side > 0 ? "DoorRight" : "DoorLeft";
    hinge.position.set(hingeX, 0, side * spec.width * 0.5);
    hinge.visible = false;
    const panel = new THREE.Group();
    panel.position.set(-hingeX, 0, -side * spec.width * 0.5);
    hinge.add(panel);
    panel.add(doorShapeMesh(lowerOutline, 0.04, bodyMat, spec, side, 0.028));
    panel.add(doorShapeMesh(upperOutline, 0.04, bodyMat, spec, side, 0.028));
    panel.add(doorShapeMesh(glassPts, 0.012, glassMat, spec, side, 0.070));
    if (hasTrim) {
      panel.add(doorShapeMesh(
        [[rearX + 0.02, spec.trimY - 0.025], [hingeX - 0.02, spec.trimY - 0.025],
         [hingeX - 0.02, spec.trimY + 0.025], [rearX + 0.02, spec.trimY + 0.025]],
        0.01, trimMat, spec, side, 0.070));
    }
    panel.add(doorShapeMesh(
      [[handleX - 0.07, handleY - 0.02], [handleX + 0.07, handleY - 0.02],
       [handleX + 0.07, handleY + 0.02], [handleX - 0.07, handleY + 0.02]],
      0.02, trimMat, spec, side, 0.072));
    panel.add(doorShapeMesh(lowerOutline, 0, innerMat, spec, side, 0.026));
    panel.add(doorShapeMesh(upperOutline, 0, innerMat, spec, side, 0.026));
    bodyGroup.add(hinge);
    doors.push({ group: hinge, doorway, side, open: 0, target: 0 });
  }
  return doors;
}

function sampleProfileRows(rows, x) {
  const i = rows.findIndex((r) => r[0] >= x);
  if (i < 0) return rows[rows.length - 1];
  if (i === 0) return rows[0];
  const a = rows[i - 1];
  const b = rows[i];
  const t = (x - a[0]) / Math.max(1e-6, b[0] - a[0]);
  return a.map((v, j) => v + (b[j] - v) * t);
}

/**
 * Builds lightweight, zero-idle-cost opening doors directly on a high-poly
 * show-model's bodyGroup using PROFILES[carId] (no LOD downgrade needed).
 */
export function buildShowModelOpeningDoors(bodyGroup, carId, colorOverride = null) {
  const p = PROFILES[carId];
  if (!bodyGroup || !p?.door) return [];

  const [rearX, frontX] = p.door;
  const hingeX = frontX;
  const sRear = sampleProfileRows(p.stations, rearX);
  const sFront = sampleProfileRows(p.stations, frontX);
  const cRear = sampleProfileRows(p.cab, rearX);
  const cFront = sampleProfileRows(p.cab, frontX);
  const cMid = sampleProfileRows(p.cab, (rearX + frontX) * 0.5);

  const yBottom = Math.max(0.16, p.lip ?? 0.14);
  const beltY = Math.min(sRear[2], sFront[2]);
  const roofRearY = Math.max(beltY + 0.14, cRear[1] - 0.02);
  const roofMidY = Math.max(beltY + 0.16, cMid[1] - 0.02);
  const roofFrontY = Math.max(beltY + 0.08, cFront[1] - 0.02);
  const roofTopY = Math.max(roofRearY, roofMidY, roofFrontY);
  const halfWBase = Math.max(sRear[1], sFront[1]);
  const roofHalfW = Math.min(cRear[2], cMid[2]);

  // Shape helper that conforms cleanly to show-model's halfBreadth -> roofHalfBreadth taper
  const upperSpan = Math.max(0.08, roofTopY - beltY);
  function showDoorMesh(points, depth, material, side, zBase, uvBounds = null) {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
    shape.closePath();
    let geo = depth > 0
      ? new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
      : new THREE.ShapeGeometry(shape);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const uSpan = uvBounds ? Math.max(1e-5, uvBounds.xMax - uvBounds.xMin) : 1;
    const vSpan = uvBounds ? Math.max(1e-5, uvBounds.yMax - uvBounds.yMin) : 1;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      if (uvBounds && uv) {
        uv.setXY(
          i,
          Math.max(0, Math.min(1, (x - uvBounds.xMin) / uSpan)),
          Math.max(0, Math.min(1, (y - uvBounds.yMin) / vSpan))
        );
      }
      const st = sampleProfileRows(p.stations, x);
      let hw = st[1];
      if (y > beltY) {
        const cabAtX = sampleProfileRows(p.cab, x);
        const t = Math.min(1, (y - beltY) / upperSpan);
        const s = t * t * (3 - 2 * t);
        hw = hw + (Math.min(hw, cabAtX[2]) - hw) * s;
      }
      pos.setZ(i, side * (hw + zBase + pos.getZ(i)));
    }
    if (side < 0) {
      const flat = geo.index ? geo.toNonIndexed() : geo;
      for (const attr of Object.values(flat.attributes)) {
        const item = attr.itemSize, arr = attr.array;
        for (let i = 0; i < attr.count; i += 3) {
          for (let k = 0; k < item; k++) {
            const a = (i + 1) * item + k, b = (i + 2) * item + k;
            [arr[a], arr[b]] = [arr[b], arr[a]];
          }
        }
      }
      geo = flat;
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  const lowerOutline = [
    [rearX, yBottom], [hingeX, yBottom], [hingeX, beltY], [rearX, beltY],
  ];
  const upperOutline = [
    [rearX, beltY], [hingeX, beltY],
    [hingeX - 0.04, roofFrontY],
    [(rearX + hingeX) * 0.5, roofMidY],
    [rearX, roofRearY],
  ];
  const glassOutline = [
    [rearX + 0.03, beltY + 0.02],
    [hingeX - 0.04, beltY + 0.02],
    [hingeX - 0.08, Math.max(beltY + 0.06, roofFrontY - 0.02)],
    [(rearX + hingeX) * 0.5, Math.max(beltY + 0.08, roofMidY - 0.025)],
    [rearX + 0.03, Math.max(beltY + 0.08, roofRearY - 0.025)],
  ];

  const bodyMat = getSharedDoorColorMat(colorOverride || p.paint);
  const glassMat = getSharedDoorColorMat("#22303f");
  const trimMat = getSharedDoorColorMat("#22252d");
  const innerMat = getSharedDoorColorMat("#3d3a36", { side: THREE.DoubleSide });
  const doorwayMat = getSharedDoorwayMaterial();
  const doorwayUvBounds = {
    xMin: rearX,
    xMax: hingeX,
    yMin: yBottom,
    yMax: roofTopY,
  };
  const handleX = rearX + (hingeX - rearX) * 0.22;
  const handleY = Math.max(yBottom + 0.14, beltY - 0.07);
  const doors = [];

  for (const side of [1, -1]) {
    const doorway = new THREE.Group();
    doorway.name = side > 0 ? "DoorwayRight" : "DoorwayLeft";
    doorway.add(showDoorMesh(lowerOutline, 0.014, doorwayMat, side, 0.014, doorwayUvBounds));
    doorway.add(showDoorMesh(upperOutline, 0.014, doorwayMat, side, 0.014, doorwayUvBounds));
    doorway.visible = false;
    bodyGroup.add(doorway);

    const hinge = new THREE.Group();
    hinge.name = side > 0 ? "DoorRight" : "DoorLeft";
    hinge.position.set(hingeX, 0, side * sFront[1]);
    hinge.visible = false;
    const panel = new THREE.Group();
    panel.position.set(-hingeX, 0, -side * sFront[1]);
    hinge.add(panel);
    panel.add(showDoorMesh(lowerOutline, 0.036, bodyMat, side, 0.026));
    panel.add(showDoorMesh(upperOutline, 0.036, bodyMat, side, 0.026));
    panel.add(showDoorMesh(glassOutline, 0.01, glassMat, side, 0.064));
    panel.add(showDoorMesh(
      [[handleX - 0.07, handleY - 0.018], [handleX + 0.07, handleY - 0.018],
       [handleX + 0.07, handleY + 0.018], [handleX - 0.07, handleY + 0.018]],
      0.018, trimMat, side, 0.064));
    panel.add(showDoorMesh(lowerOutline, 0, innerMat, side, 0.024));
    panel.add(showDoorMesh(upperOutline, 0, innerMat, side, 0.024));
    bodyGroup.add(hinge);
    doors.push({ group: hinge, doorway, side, open: 0, target: 0 });
  }

  void halfWBase;
  void roofHalfW;
  return doors;
}

/**
 * Builds a complete 3D pixel-art car from a spec.
 * Default local forward axis is +X (matching cars.png iso angle);
 * pass { forwardAxis: "z" } for game3d/ entities expecting +Z forward.
 * Returns { group, bodyGroup, wheels, dispose, meta }.
 */
export function buildCarFromSpec(rawSpec, options = {}) {
  return buildSpecModel(rawSpec, options);
}

// Only immutable buffers and painted canvases cross vehicle boundaries.
// Keep the normal factory for editor builds, custom shells and special vehicles.
export function buildRoadCar(cache, id, options) {
  if (!Object.hasOwn(CAR_SPECS, id) || isSpecialVehicle(id) || id === "elCamino" || id === "airboat")
    return buildCar(id, options);
  const key = JSON.stringify([id, options.color, options.finish, options.decal, options.wing]);
  let assets = cache.get(key);
  if (!assets) {
    if (cache.size >= 40) return buildCar(id, options);
    assets = {
      refs: 0, buffers: new Map(), textures: new Map(),
      release() {
        if (--this.refs) return;
        cache.delete(key);
        for (const geometry of this.buffers.values()) geometry.dispose();
        for (const texture of this.textures.values()) texture.dispose();
      },
    };
    cache.set(key, assets);
  }
  assets.refs++;
  try {
    return buildSpecModel(CAR_SPECS[id], options, assets);
  } catch (error) {
    assets.release();
    throw error;
  }
}

function roadMesh(assets, slot, material, create) {
  if (!assets) return create();
  const geometry = assets.buffers.get(slot);
  if (!geometry) {
    const mesh = create();
    assets.buffers.set(slot, mesh.geometry);
    return mesh;
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function buildSpecModel(rawSpec, options, assets) {
  const spec = options.color ? withColorOverride(rawSpec, options.color) : rawSpec;
  const root = new THREE.Group();
  root.name = spec.name;

  // Suspension & orientation container
  const modelGroup = new THREE.Group();
  if (options.forwardAxis === "z") {
    modelGroup.rotation.y = -Math.PI * 0.5;
  }
  root.add(modelGroup);

  // Separate sprung bodyGroup (tilts on suspension!) from grounded wheel pivots
  const bodyGroup = new THREE.Group();
  bodyGroup.name = "SprungBody";
  modelGroup.add(bodyGroup);

  const textures = [];
  function texture(slot, create) {
    if (assets) {
      if (!assets.textures.has(slot)) assets.textures.set(slot, create());
      return assets.textures.get(slot);
    }
    const map = create();
    textures.push(map);
    return map;
  }
  const axles = spec.wheels;
  const wheels = [];
  const isCaminbro = spec.id === "elCamino";
  const isAirboat = spec.id === "airboat";
  const finish = options.finish && options.finish !== "stock" ? roadFinishSettings(options.finish) : null;
  const bodyMaterial = map => finish ? new THREE.MeshPhysicalMaterial({map, ...finish}) : createPixelMaterial(map);

  // 1. A real recessed cargo bed needs its own shell instead of a solid extrusion.
  if (isCaminbro) {
    bodyGroup.add(createElCaminoBody(spec, textures, finish ? {finish} : undefined, options.decal));
  } else if (isAirboat) {
    buildEvergladesAirboat(bodyGroup, spec.palette.body);
  } else {
    const materials = [
      bodyMaterial(texture("side", () => createCarSideTexture(spec, options.decal))),
      bodyMaterial(texture("wrap", () => createCarWrapTexture(spec))),
    ];
    bodyGroup.add(roadMesh(assets, "body", materials, () => createExtrudedCarBody(
      spec.profilePoints, spec.width, materials[0], materials[1], spec.shaping
    )));
  }

  // 2–3. Only vehicles with axles need a wheel-well backing or tires.
  let wheelBase = 0;
  if (axles.length > 0) {
    const wheelXs = axles.map((axle) => axle.x);
    const minWheelX = Math.min(...wheelXs);
    const maxWheelX = Math.max(...wheelXs);
    wheelBase = maxWheelX - minWheelX;
    const chassisMat = createPixelMaterial("#16181e");
    const underCore = new THREE.Mesh(
      new THREE.BoxGeometry(wheelBase + 0.35, 0.16, spec.width - 0.16),
      chassisMat
    );
    underCore.position.set((minWheelX + maxWheelX) * 0.5, spec.yBottom + 0.08, 0);
    underCore.castShadow = true;
    underCore.receiveShadow = true;
    bodyGroup.add(underCore);

    const wheelsGroup = new THREE.Group();
    wheelsGroup.name = "Wheels";
    modelGroup.add(wheelsGroup);
    const isCybertruck = spec.id === "cybertruck";
    const wheelTex = texture("wheel", () => isCaminbro
      ? createRallyWheelTexture()
      : isCybertruck ? createCyberWheelTexture(spec.palette.rim)
      : createWheelTexture(spec.palette.rim, spec.id === "corsaWind"));
    const tireMat = createPixelMaterial("#17191f");
    const wheelCapMat = createPixelMaterial(wheelTex);
    const tireWidth = isCybertruck || spec.width > 1.72 ? 0.22 : 0.18;
    const wheelOffsetZ = spec.width * 0.5 - 0.065;

    for (const wInfo of axles) {
      const isFront = wInfo.x >= maxWheelX - 0.05;
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(wInfo.x, wInfo.y, side * wheelOffsetZ);
        const wheel = roadMesh(assets, "tire" + wInfo.radius, [tireMat, wheelCapMat, wheelCapMat],
          () => createCarWheel(wInfo.radius, tireWidth, tireMat, wheelCapMat));
        pivot.add(wheel);
        wheelsGroup.add(pivot);
        wheels.push({ pivot, mesh: wheel, isFront, radius: wInfo.radius });
      }
    }
  }

  // 4. Vehicle-specific 3D accessories (lightbars, wings, ice cream cone, ladders, etc.)
  if (!isCaminbro && !isAirboat) attachVehicleAccessories(bodyGroup, spec, textures);

  // 5. Opening front doors (Corrala prototype; empty for other cars)
  const doors = buildOpeningDoors(bodyGroup, spec, assets);

  const extraH = spec.features?.iceCreamCone
    ? CHERRY_TRUCK_TOP - spec.height
    : spec.features?.taxiSign || spec.features?.lightbar
      ? 0.2
      : 0;

  const meta = {
    id: spec.id,
    name: spec.name,
    label: spec.label,
    length: spec.length,
    width: spec.width,
    height: spec.height + extraH,
    wheelBase,
    trackWidth: spec.width - 0.22,
  };

  const policeLightbar = bodyGroup.userData.policeLightbar || null;
  root.userData.carMeta = meta;
  root.userData.bodyGroup = bodyGroup;
  root.userData.wheels = wheels;
  root.userData.doors = doors;
  if (policeLightbar) root.userData.policeLightbar = policeLightbar;

  let disposed = false;
  return {
    group: root,
    bodyGroup,
    wheels,
    doors,
    policeLightbar,
    meta,
    dispose() {
      if (disposed) return;
      disposed = true;
      const shared = assets && new Set(assets.buffers.values());
      root.traverse((obj) => {
        if (obj.isMesh) {
          if (!shared?.has(obj.geometry)) obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => { if (!m?.userData?.shared) m?.dispose(); });
          } else if (!obj.material?.userData?.shared) {
            obj.material?.dispose();
          }
        }
      });
      textures.forEach((t) => t.dispose());
      assets?.release();
    },
  };
}

export function buildRedHatchback(options) {
  return buildCarFromSpec(CAR_SPECS.redHatchback, options);
}

export function buildTanCompactSedan(options) {
  return buildCarFromSpec(CAR_SPECS.tanCompactSedan, options);
}

export function buildSlateBoxySedan(options) {
  return buildCarFromSpec(CAR_SPECS.slateBoxySedan, options);
}

export function buildSilverLuxurySedan(options) {
  return buildCarFromSpec(CAR_SPECS.silverLuxurySedan, options);
}

export function buildYellowTaxiCab(options) {
  return buildCarFromSpec(CAR_SPECS.yellowTaxiCab, options);
}

export function buildCar(carId, options) {
  if (isSpecialVehicle(carId)) return buildSpecialVehicle(carId, options);
  const spec = CAR_SPECS[carId] || CAR_SPECS.redHatchback;
  return buildCarFromSpec(spec, options);
}
