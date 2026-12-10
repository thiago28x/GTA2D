import * as THREE from "three";
import {
  buildBottomProfilePoints,
  computeProfileBounds,
  createCarWheel,
  createExtrudedCarBody,
} from "./geometry.js";
import {
  createCarSideTexture,
  createCarWrapTexture,
  createPixelMaterial,
  createTaxiSignTexture,
  createWheelTexture,
} from "./textures.js";

export const CAR_ORDER = [
  "redHatchback",
  "tanCompactSedan",
  "slateBoxySedan",
  "silverLuxurySedan",
  "yellowTaxiCab",
];

function makeCarSpec({
  id,
  name,
  label,
  width,
  xRear,
  xFront,
  yBottom = 0.18,
  wheels,
  upperPoints,
  palette,
  sideWindows,
  pillarsX,
  doorHandlesX,
  beltlineY,
  trimY,
  checkerY,
  features = {},
}) {
  const bottomPts = buildBottomProfilePoints({ xRear, xFront, yBottom, wheels });
  const profilePoints = [...bottomPts, ...upperPoints];
  const bounds = computeProfileBounds(profilePoints);

  return {
    id,
    name,
    label,
    width,
    length: bounds.xMax - bounds.xMin,
    height: bounds.yMax,
    yBottom,
    bounds,
    wheels,
    profilePoints,
    palette,
    sideWindows,
    pillarsX,
    doorHandlesX,
    beltlineY,
    trimY,
    checkerY,
    features,
  };
}

export const CAR_SPECS = {
  redHatchback: makeCarSpec({
    id: "redHatchback",
    name: "Red Hatchback",
    label: "1. Red Hatchback",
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
      { x: 0.24, y: 1.08, tag: "roof" },
      { x: -1.04, y: 1.08, tag: "rearWindow" },
      { x: -1.36, y: 0.68, tag: "rear" },
      { x: -1.43, y: 0.56, tag: "rear" },
      { x: -1.43, y: 0.28, tag: "rear" },
    ],
    palette: {
      body: "#b84b38",
      bodyLight: "#c85b46",
      bodyDark: "#853022",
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
        [0.24, 1.01],
        [-0.08, 1.01],
      ],
      [
        [-0.98, 0.72],
        [-0.18, 0.72],
        [-0.18, 1.01],
        [-0.96, 1.01],
      ],
    ],
    pillarsX: [-0.13],
    doorHandlesX: [0.06, -0.58],
    beltlineY: 0.66,
    trimY: 0.42,
    features: {
      narrowGrille: true,
    },
  }),

  tanCompactSedan: makeCarSpec({
    id: "tanCompactSedan",
    name: "Tan Compact Sedan",
    label: "2. Tan Compact Sedan",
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
      { x: 0.28, y: 1.04, tag: "roof" },
      { x: -0.56, y: 1.04, tag: "rearWindow" },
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
        [0.28, 0.98],
        [0.02, 0.98],
      ],
      [
        [-0.82, 0.71],
        [-0.08, 0.71],
        [-0.08, 0.98],
        [-0.54, 0.98],
      ],
    ],
    pillarsX: [-0.03],
    doorHandlesX: [0.16, -0.54],
    beltlineY: 0.65,
    trimY: 0.42,
    features: {
      narrowGrille: false,
    },
  }),

  slateBoxySedan: makeCarSpec({
    id: "slateBoxySedan",
    name: "Slate Boxy Sedan",
    label: "3. Slate Boxy Sedan",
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
      { x: 1.69, y: 0.62, tag: "hood" },
      { x: 0.76, y: 0.70, tag: "windshield" },
      { x: 0.36, y: 1.08, tag: "roof" },
      { x: -0.72, y: 1.08, tag: "rearWindow" },
      { x: -1.04, y: 0.71, tag: "trunk" },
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
        [0.34, 1.02],
        [0.02, 1.02],
      ],
      [
        [-0.86, 0.74],
        [-0.08, 0.74],
        [-0.08, 1.02],
        [-0.66, 1.02],
      ],
    ],
    pillarsX: [-0.03],
    doorHandlesX: [0.16, -0.58],
    beltlineY: 0.68,
    trimY: 0.44,
    features: {
      luxuryGrille: true,
    },
  }),

  silverLuxurySedan: makeCarSpec({
    id: "silverLuxurySedan",
    name: "Silver Luxury Sedan",
    label: "4. Silver Luxury Sedan (Sunroof)",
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
      { x: 0.34, y: 1.06, tag: "roof" },
      { x: -0.56, y: 1.06, tag: "rearWindow" },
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
        [0.32, 1.00],
        [0.02, 1.00],
      ],
      [
        [-0.90, 0.74],
        [-0.08, 0.74],
        [-0.08, 1.00],
        [-0.55, 1.00],
      ],
    ],
    pillarsX: [-0.03],
    doorHandlesX: [0.18, -0.56],
    beltlineY: 0.68,
    trimY: 0.42,
    features: {
      sunroof: true,
      luxuryGrille: true,
    },
  }),

  yellowTaxiCab: makeCarSpec({
    id: "yellowTaxiCab",
    name: "Yellow Taxi Cab",
    label: "5. Yellow Taxi Cab",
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
      { x: 0.34, y: 1.08, tag: "roof" },
      { x: -0.64, y: 1.08, tag: "rearWindow" },
      { x: -1.02, y: 0.70, tag: "trunk" },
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
        [0.32, 1.02],
        [0.02, 1.02],
      ],
      [
        [-0.86, 0.74],
        [-0.08, 0.74],
        [-0.08, 1.02],
        [-0.60, 1.02],
      ],
    ],
    pillarsX: [-0.03],
    doorHandlesX: [0.16, -0.56],
    beltlineY: 0.67,
    trimY: 0.42,
    checkerY: 0.53,
    features: {
      sideTrim: false,
      taxiCheckers: true,
      taxiSign: true,
    },
  }),
};

export const CAR_CATALOG = CAR_ORDER.map((id) => {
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

/**
 * Builds a complete 3D pixel-art car from a spec.
 * Default local forward axis is +X (matching cars.png iso angle);
 * pass { forwardAxis: "z" } for game3d/ entities expecting +Z forward.
 * Returns { group, dispose, meta }.
 */
export function buildCarFromSpec(spec, options = {}) {
  const root = new THREE.Group();
  root.name = spec.name;

  const modelGroup = new THREE.Group();
  if (options.forwardAxis === "z") {
    modelGroup.rotation.y = -Math.PI * 0.5;
  }
  root.add(modelGroup);

  const textures = [];

  const sideTex = createCarSideTexture(spec);
  const wrapTex = createCarWrapTexture(spec);
  const wheelTex = createWheelTexture(spec.palette.rim);
  textures.push(sideTex, wrapTex, wheelTex);

  const sideMat = createPixelMaterial(sideTex);
  const wrapMat = createPixelMaterial(wrapTex);
  const tireMat = createPixelMaterial("#17191f");
  const wheelCapMat = createPixelMaterial(wheelTex);
  const chassisMat = createPixelMaterial("#16181e");

  // 1. Extruded 2D side-profile silhouette
  const bodyMesh = createExtrudedCarBody(spec.profilePoints, spec.width, sideMat, wrapMat);
  modelGroup.add(bodyMesh);

  // 2. Solid dark underbody/axle core inside wheel wells
  const axleSpan = Math.abs(spec.wheels[1].x - spec.wheels[0].x) + 0.35;
  const underCore = new THREE.Mesh(
    new THREE.BoxGeometry(axleSpan, 0.16, spec.width - 0.16),
    chassisMat
  );
  underCore.position.set(
    (spec.wheels[0].x + spec.wheels[1].x) * 0.5,
    spec.yBottom + 0.08,
    0
  );
  underCore.castShadow = true;
  underCore.receiveShadow = true;
  modelGroup.add(underCore);

  // 3. Four 3D wheels tucked cleanly inside wheel-well cutouts
  const tireWidth = 0.18;
  const wheelOffsetZ = spec.width * 0.5 - 0.07;
  for (const wInfo of spec.wheels) {
    for (const side of [-1, 1]) {
      const wheel = createCarWheel(wInfo.radius, tireWidth, tireMat, wheelCapMat);
      wheel.position.set(wInfo.x, wInfo.y, side * wheelOffsetZ);
      modelGroup.add(wheel);
    }
  }

  // 4. Optional rooftop TAXI sign
  if (spec.features?.taxiSign) {
    const signTex = createTaxiSignTexture();
    textures.push(signTex);

    const signCenterX = -0.14;
    const roofY = spec.bounds.yMax;

    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.04, 0.54),
      createPixelMaterial("#22242a")
    );
    baseMesh.position.set(signCenterX, roofY + 0.02, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    modelGroup.add(baseMesh);

    const signFaceMat = createPixelMaterial(signTex);
    const signWhiteMat = createPixelMaterial("#f4f4ee");
    const signSideMat = createPixelMaterial("#deded6");
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.48), [
      signFaceMat,
      signFaceMat,
      signWhiteMat,
      signWhiteMat,
      signSideMat,
      signSideMat,
    ]);
    signBox.position.set(signCenterX, roofY + 0.12, 0);
    signBox.castShadow = true;
    signBox.receiveShadow = true;
    modelGroup.add(signBox);
  }

  const meta = {
    id: spec.id,
    name: spec.name,
    label: spec.label,
    length: spec.length,
    width: spec.width,
    height: spec.height + (spec.features?.taxiSign ? 0.2 : 0),
  };

  root.userData.carMeta = meta;

  return {
    group: root,
    meta,
    dispose() {
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      textures.forEach((t) => t.dispose());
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

const BUILDERS = {
  redHatchback: buildRedHatchback,
  tanCompactSedan: buildTanCompactSedan,
  slateBoxySedan: buildSlateBoxySedan,
  silverLuxurySedan: buildSilverLuxurySedan,
  yellowTaxiCab: buildYellowTaxiCab,
};

export function buildCar(carId, options) {
  const fn = BUILDERS[carId] || buildRedHatchback;
  return fn(options);
}
