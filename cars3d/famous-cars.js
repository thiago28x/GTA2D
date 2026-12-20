import { makeCarSpec } from "./reference-specs.js";

/**
 * Famous pop-culture / icon cars #62-82.
 * Same spec system as reference-specs.js; signature gear lives in
 * accessories.js (features.famousGear) and paint in textures.js
 * (features.livery). Every car keeps its identity palette (palettes [null]
 * in the shared catalog) so traffic never recolors an icon.
 */

function pal(body, accent, extra = {}) {
  return {
    body,
    accent,
    trim: "#22252d",
    bumper: "#262932",
    glass: "#22303f",
    glassHighlight: "#55708c",
    rim: "#dde3ea",
    ...extra,
  };
}

const W = (x, r = 0.23) => ({ x, y: r, radius: r, archR: r + 0.05 });

/** Low wedge coupe (DeLorean, KITT, Testarossa, Countach, Cybertruck...). */
function wedge({ noseY = 0.42, hoodY = 0.6, roofY = 0.92, tailY = 0.72, xF = 1.82, xR = -1.82 } = {}) {
  return {
    xFront: xF,
    xRear: xR,
    upperPoints: [
      { x: xF + 0.02, y: noseY - 0.12, tag: "front" },
      { x: xF - 0.04, y: noseY, tag: "hood" },
      { x: 0.78, y: hoodY, tag: "windshield" },
      { x: 0.28, y: roofY, tag: "roof" },
      { x: -0.42, y: roofY, tag: "rearWindow" },
      { x: xR + 0.18, y: tailY, tag: "trunk" },
      { x: xR, y: tailY - 0.04, tag: "rear" },
      { x: xR - 0.02, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.02, hoodY + 0.04], [0.68, hoodY + 0.04], [0.26, roofY - 0.05], [-0.02, roofY - 0.05]],
      [[-0.72, hoodY + 0.04], [-0.1, hoodY + 0.04], [-0.1, roofY - 0.05], [-0.4, roofY - 0.05]],
    ],
    beltlineY: hoodY,
  };
}

/** Classic coupe / sedan profile. */
function coupe({ hoodY = 0.66, roofY = 1.0, tailY = 0.68, xF = 1.8, xR = -1.8 } = {}) {
  return {
    xFront: xF,
    xRear: xR,
    upperPoints: [
      { x: xF + 0.02, y: 0.36, tag: "front" },
      { x: xF - 0.04, y: hoodY - 0.08, tag: "hood" },
      { x: 0.74, y: hoodY, tag: "windshield" },
      { x: 0.26, y: roofY, tag: "roof" },
      { x: -0.56, y: roofY, tag: "rearWindow" },
      { x: -1.22, y: tailY, tag: "trunk" },
      { x: xR, y: tailY - 0.04, tag: "rear" },
      { x: xR - 0.02, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.02, hoodY + 0.05], [0.64, hoodY + 0.05], [0.24, roofY - 0.05], [-0.02, roofY - 0.05]],
      [[-0.92, hoodY + 0.05], [-0.1, hoodY + 0.05], [-0.1, roofY - 0.05], [-0.54, roofY - 0.05]],
    ],
    beltlineY: hoodY,
  };
}

/** Boxy van / wagon / bus profile with a near-vertical nose. */
function vanBox({ roofY = 1.42, noseY = 0.86, xF = 1.78, xR = -1.86, cabX = 0.72 } = {}) {
  return {
    xFront: xF,
    xRear: xR,
    upperPoints: [
      { x: xF + 0.02, y: 0.34, tag: "front" },
      { x: xF - 0.02, y: noseY, tag: "hood" },
      { x: cabX + 0.34, y: noseY + 0.08, tag: "windshield" },
      { x: cabX, y: roofY, tag: "roof" },
      { x: xR + 0.1, y: roofY, tag: "rearWindow" },
      { x: xR, y: roofY - 0.06, tag: "rear" },
      { x: xR - 0.02, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[cabX - 0.52, noseY + 0.14], [cabX + 0.22, noseY + 0.14], [cabX - 0.04, roofY - 0.08], [cabX - 0.52, roofY - 0.08]],
      [[-0.62, noseY + 0.14], [cabX - 0.62, noseY + 0.14], [cabX - 0.62, roofY - 0.08], [-0.62, roofY - 0.08]],
      [[xR + 0.28, noseY + 0.14], [-0.74, noseY + 0.14], [-0.74, roofY - 0.08], [xR + 0.28, roofY - 0.08]],
    ],
    beltlineY: noseY + 0.06,
  };
}

/** Open-top roadster: flat beltline, interior + windshield from accessories. */
function openCar({ beltY = 0.64, xF = 1.8, xR = -1.8 } = {}) {
  return {
    xFront: xF,
    xRear: xR,
    upperPoints: [
      { x: xF + 0.02, y: 0.34, tag: "front" },
      { x: xF - 0.04, y: beltY - 0.1, tag: "hood" },
      { x: 0.72, y: beltY, tag: "roof" },
      { x: -1.05, y: beltY, tag: "trunk" },
      { x: xR, y: beltY - 0.04, tag: "rear" },
      { x: xR - 0.02, y: 0.28, tag: "rear" },
    ],
    sideWindows: [],
    beltlineY: beltY,
  };
}

function famous(id, name, n, cfg) {
  return makeCarSpec({
    id,
    name,
    label: `${n}. ${name}`,
    width: 1.56,
    yBottom: 0.17,
    wheels: [W(-1.08), W(1.08)],
    trimY: 0.4,
    shaping: { cabinTaper: 0.16, roofCrown: 0.04, noseTaper: 0.05, tailTaper: 0.04 },
    ...cfg,
  });
}

export const FAMOUS_CAR_SPECS = {
  // 62. DeLorean Time Machine (stainless wedge, rear vents, flux glow)
  deloreanTimeMachine: famous("deloreanTimeMachine", "DeBorean Time Machine", 62, {
    ...wedge({ noseY: 0.48, hoodY: 0.62, roofY: 0.94, tailY: 0.78 }),
    width: 1.58,
    palette: pal("#b9c0c7", "#2ee6e0", {
      bodyLight: "#d3d9df", bodyDark: "#8d959f", grille: "#2b2e35",
      bumper: "#3a3f47", glass: "#1c2733", rim: "#c9d1da",
    }),
    pillarsX: [-0.06],
    doorHandlesX: [0.04],
    features: { famousGear: "delorean", livery: "delorean", noFrontGrille: true, sideTrim: false, mirrorX: 0.52 },
  }),

  // 63. Mystery Machine (teal/green van, orange flowers)
  mysteryMachine: famous("mysteryMachine", "Misery Machine", 63, {
    ...vanBox({ roofY: 1.44, noseY: 0.82 }),
    width: 1.6,
    wheels: [W(-1.12, 0.25), W(1.12, 0.25)],
    palette: pal("#2aa8a0", "#f06414", {
      bodyLight: "#3ec2b8", bodyDark: "#1d7d76", roof: "#2aa8a0",
      bumper: "#d8dde2", chrome: "#eef3f8", grille: "#2b2e35", rim: "#e8edf2",
    }),
    pillarsX: [0.14, -0.68],
    doorHandlesX: [0.42],
    shaping: { cabinTaper: 0.05, roofCrown: 0.05, noseTaper: 0.04, tailTaper: 0.03 },
    features: { livery: "mystery", roundHeadlights: true, chromeBumperBars: true, mirrorX: 0.95 },
  }),

  // 64. Ecto Wagon (white finned wagon, roof ghost gear, red fins)
  ectoWagon: famous("ectoWagon", "Ghostbusted Ecto Wagon", 64, {
    ...coupe({ hoodY: 0.7, roofY: 1.04, tailY: 0.74, xF: 1.86, xR: -1.92 }),
    width: 1.6,
    wheels: [W(-1.18, 0.24), W(1.14, 0.24)],
    palette: pal("#f2f0e8", "#d92b20", {
      bodyLight: "#ffffff", bodyDark: "#cfccc0", bumper: "#d8dde2",
      chrome: "#eef3f8", grille: "#2b2e35", rim: "#e8edf2",
    }),
    pillarsX: [-0.06, -0.98],
    doorHandlesX: [0.06, -0.62],
    features: { famousGear: "ecto", livery: "ecto", roundHeadlights: true, chromeBumperBars: true, heavyChromeBumper: true, mirrorX: 0.55 },
  }),

  // 65. Batmobile '66 (black, red pinstripes, bubble canopies, turbine)
  batmobile66: famous("batmobile66", "Bratmobile '66", 65, {
    ...openCar({ beltY: 0.6, xF: 1.92, xR: -1.92 }),
    width: 1.62,
    wheels: [W(-1.18, 0.24), W(1.18, 0.24)],
    palette: pal("#14161c", "#e03428", {
      bodyLight: "#232833", bodyDark: "#08090d", interior: "#1c1f28",
      seat: "#2c313c", grille: "#0c0e12", bumper: "#14161c", rim: "#3a404c",
    }),
    doorHandlesX: [],
    shaping: { cabinTaper: 0.1, roofCrown: 0.01, noseTaper: 0.07, tailTaper: 0.05 },
    features: {
      famousGear: "batmobile", livery: "batmobile", openTop: true,
      cabinFloorY: 0.44, seatBackH: 0.24, seatBackY: 0.18,
      cabinCenterX: -0.1, cabinLen: 1.25, windshieldX: 0.62,
      windshieldH: 0.3, windshieldTilt: 0.5, sideTrim: false,
    },
  }),

  // 66. KITT Trans Am (black wedge, red scanner bar)
  kittTransAm: famous("kittTransAm", "KITTEN Trans Am", 66, {
    ...wedge({ noseY: 0.44, hoodY: 0.6, roofY: 0.92, tailY: 0.74 }),
    width: 1.6,
    palette: pal("#101216", "#e03428", {
      bodyLight: "#1e222c", bodyDark: "#060709", grille: "#0c0e12",
      bumper: "#14161c", glass: "#141c26", rim: "#2c313c",
    }),
    pillarsX: [-0.06],
    doorHandlesX: [0.04],
    features: { famousGear: "kitt", livery: "kitt", noFrontGrille: true, sideTrim: false, mirrorX: 0.52 },
  }),

  // 67. Jurassic Jeep (tan/red Wrangler, roll cage)
  jurassicJeep: famous("jurassicJeep", "Jurassic Jeepers", 67, {
    ...openCar({ beltY: 0.72, xF: 1.68, xR: -1.68 }),
    width: 1.56,
    yBottom: 0.24,
    wheels: [W(-1.0, 0.29), W(1.0, 0.29)],
    palette: pal("#d8c9a3", "#c22a1c", {
      bodyLight: "#e8dcbc", bodyDark: "#b3a37e", interior: "#4a4234",
      seat: "#8a7a5c", grille: "#2b2e35", bumper: "#2b2e35", rim: "#c9c2ae",
    }),
    doorHandlesX: [0.1],
    shaping: { cabinTaper: 0.03, roofCrown: 0.01, noseTaper: 0.02, tailTaper: 0.02 },
    features: {
      livery: "jurassic", openTop: true, rearBench: true, rollCage: "full",
      jeepGrille: true, roundHeadlights: true, pushBumper: true,
      cabinFloorY: 0.52, cabinCenterX: -0.22, cabinLen: 1.5,
      windshieldX: 0.58, windshieldH: 0.42, windshieldTilt: 0.18,
      seatBackH: 0.3, seatBackY: 0.22,
    },
  }),

  // 68. A-Team Van (black/grey, red stripe, roof spoiler, turbine wheels)
  aTeamVan: famous("aTeamVan", "B-Team Van", 68, {
    ...vanBox({ roofY: 1.46, noseY: 0.88 }),
    width: 1.62,
    wheels: [W(-1.12, 0.26), W(1.12, 0.26)],
    palette: pal("#1c1f26", "#e03428", {
      bodyLight: "#2c313c", bodyDark: "#0e1014", roof: "#1c1f26",
      grille: "#3a404c", bumper: "#14161c", chrome: "#c9d1da", rim: "#e03428",
    }),
    pillarsX: [0.14],
    doorHandlesX: [0.42],
    shaping: { cabinTaper: 0.04, roofCrown: 0.04, noseTaper: 0.03, tailTaper: 0.03 },
    features: { famousGear: "ateam", livery: "ateam", mirrorX: 0.95 },
  }),

  // 69. Mach 5 (white wedge, red M, tail fins)
  mach5: famous("mach5", "Mach Five-O", 69, {
    ...openCar({ beltY: 0.58, xF: 1.9, xR: -1.84 }),
    width: 1.6,
    wheels: [W(-1.14, 0.23), W(1.16, 0.23)],
    palette: pal("#f4f6f8", "#d92b20", {
      bodyLight: "#ffffff", bodyDark: "#c9d1da", interior: "#8f1228",
      seat: "#c81e3a", grille: "#2b2e35", bumper: "#d8dde2", rim: "#e8edf2",
      glass: "#9fd8e8",
    }),
    shaping: { cabinTaper: 0.08, roofCrown: 0.01, noseTaper: 0.08, tailTaper: 0.05 },
    features: {
      famousGear: "mach5", livery: "mach5", openTop: true,
      cabinFloorY: 0.42, seatBackH: 0.24, seatBackY: 0.18,
      cabinCenterX: -0.18, cabinLen: 1.1, windshieldX: 0.5,
      windshieldH: 0.28, windshieldTilt: 0.55, roundHeadlights: true, sideTrim: false,
    },
  }),

  // 70. Flintstone Car (log frame, stone wheels, fabric canopy)
  flintstoneCar: famous("flintstoneCar", "Flintstun Footmobile", 70, {
    ...openCar({ beltY: 0.66, xF: 1.62, xR: -1.62 }),
    width: 1.5,
    yBottom: 0.3,
    wheels: [W(-0.98, 0.34), W(0.98, 0.34)],
    palette: pal("#8a5a34", "#e8dcc0", {
      bodyLight: "#a5713f", bodyDark: "#65401f", interior: "#6d452c",
      seat: "#c9a86a", grille: "#65401f", bumper: "#65401f", rim: "#9aa0a8",
      glass: "#e8dcc0",
    }),
    shaping: { cabinTaper: 0.02, roofCrown: 0.01, noseTaper: 0.02, tailTaper: 0.02 },
    features: {
      famousGear: "flintstone", livery: "flintstone", openTop: true, rearBench: true,
      cabinFloorY: 0.5, seatBackH: 0.3, seatBackY: 0.22,
      cabinCenterX: -0.15, cabinLen: 1.5, windshieldX: 0.62,
      windshieldH: 0.34, windshieldTilt: 0.3, sideTrim: false, sideMirrors: false,
    },
  }),

  // 71. Testarossa Vice (white wedge, side strakes)
  testarossaVice: famous("testarossaVice", "Fettuccine Vice Rosa", 71, {
    ...wedge({ noseY: 0.42, hoodY: 0.58, roofY: 0.9, tailY: 0.76, xF: 1.86, xR: -1.86 }),
    width: 1.66,
    wheels: [W(-1.12, 0.24), W(1.12, 0.24)],
    palette: pal("#f4f2ec", "#d92b20", {
      bodyLight: "#ffffff", bodyDark: "#cfccc2", grille: "#1c1f26",
      bumper: "#e8e4da", glass: "#1c2733", rim: "#e8edf2",
    }),
    pillarsX: [-0.06],
    doorHandlesX: [0.02],
    features: { livery: "testarossa", engineLouvers: true, noFrontGrille: true, sideTrim: false, mirrorX: 0.52 },
  }),

  // 72. Hippie Bus (two-tone VW bus, surfboard on roof)
  hippieBus: famous("hippieBus", "Folkswagen Hippie Bus", 72, {
    ...vanBox({ roofY: 1.5, noseY: 0.92, xF: 1.7, xR: -1.78, cabX: 0.86 }),
    width: 1.58,
    wheels: [W(-1.06, 0.24), W(1.06, 0.24)],
    palette: pal("#2ec8c0", "#f2c230", {
      bodyLight: "#5adcd2", bodyDark: "#1d9a92", roof: "#f6f2e4",
      bumper: "#d8dde2", chrome: "#eef3f8", grille: "#2b2e35", rim: "#f2f0e8",
    }),
    pillarsX: [0.3, -0.55],
    doorHandlesX: [0.58],
    shaping: { cabinTaper: 0.06, roofCrown: 0.07, noseTaper: 0.06, tailTaper: 0.04 },
    features: { famousGear: "hippie", livery: "hippie", roundHeadlights: true, chromeBumperBars: true, mirrorX: 1.05 },
  }),

  // 73. Donk Caprice (candy paint, giant chrome wheels, lifted)
  donkCaprice: famous("donkCaprice", "Chevre Donkprice", 73, {
    ...coupe({ hoodY: 0.74, roofY: 1.1, tailY: 0.76, xF: 1.84, xR: -1.84 }),
    width: 1.6,
    yBottom: 0.34,
    wheels: [W(-1.12, 0.36), W(1.12, 0.36)],
    palette: pal("#7a2ec8", "#f2c230", {
      bodyLight: "#9a4ce0", bodyDark: "#551d8f", roof: "#2c1a3a",
      grille: "#d8dde2", bumper: "#d8dde2", chrome: "#eef3f8", rim: "#f2c230",
      glass: "#1c1428",
    }),
    pillarsX: [-0.06],
    doorHandlesX: [0.06],
    features: { livery: "donk", luxuryGrille: true, chromeBumperBars: true, mirrorX: 0.55 },
  }),

  // 74. Airboat (flat hull, bench seats, giant fan cage)
  airboat: famous("airboat", "Everglades Fan Boat", 74, {
    ...openCar({ beltY: 0.52, xF: 1.78, xR: -1.7 }),
    width: 1.66,
    yBottom: 0, // the flat-bottom hull rests directly on the showroom floor
    wheels: [],
    palette: pal("#3e7a4a", "#f2c230", {
      bodyLight: "#52965e", bodyDark: "#2c5a36", interior: "#5d4226",
      seat: "#8a6a48", grille: "#2c5a36", bumper: "#2c5a36", rim: "#3a404c",
      glass: "#9fd8e8",
    }),
    shaping: { cabinTaper: 0.02, roofCrown: 0.01, noseTaper: 0.1, tailTaper: 0.02 },
    features: {
      famousGear: "airboat", openTop: true, rearBench: true,
      cabinFloorY: 0.4, seatBackH: 0.34, seatBackY: 0.26,
      cabinCenterX: -0.05, cabinLen: 1.7, windshieldX: 0.95,
      windshieldH: 0.3, windshieldTilt: 0.35, sideTrim: false, sideMirrors: false,
    },
  }),

  // 75. Conch Train (locomotive + two open tour cars)
  conchTrain: famous("conchTrain", "Conch Train", 75, {
    ...vanBox({ roofY: 1.28, noseY: 0.78, xF: 1.66, xR: -1.3, cabX: 0.1 }),
    width: 1.44,
    wheels: [W(-0.82, 0.24), W(1.06, 0.24)],
    palette: pal("#c22a1c", "#f2c230", {
      bodyLight: "#e03428", bodyDark: "#8f1d12", roof: "#f6e8c8",
      grille: "#2b2e35", bumper: "#f2c230", chrome: "#eef3f8", rim: "#2b2e35",
    }),
    pillarsX: [-0.5],
    doorHandlesX: [],
    shaping: { cabinTaper: 0.03, roofCrown: 0.03, noseTaper: 0.03, tailTaper: 0.02 },
    features: { famousGear: "conch", livery: "conch", roundHeadlights: true, mirrorX: 0.42 },
  }),

  // 76. Cybertruck (stainless wedge pickup, light bar)
  cybertruck: famous("cybertruck", "Tesler Cybertrukk", 76, {
    xFront: 1.92,
    xRear: -1.92,
    width: 1.66,
    yBottom: 0.22,
    wheels: [W(-1.18, 0.28), W(1.18, 0.28)],
    upperPoints: [
      { x: 1.94, y: 0.44, tag: "front" },
      { x: 1.86, y: 0.62, tag: "hood" },
      // Split the same sloping plane into hood and actual windshield.
      { x: 0.96, y: 0.62 + 0.52 * (0.90 / 1.68), tag: "windshield" },
      { x: 0.18, y: 1.14, tag: "roof" },
      { x: -1.9, y: 0.86, tag: "trunk" },
      { x: -1.92, y: 0.82, tag: "rear" },
      { x: -1.94, y: 0.3, tag: "rear" },
    ],
    sideWindows: [
      [[0.06, 0.78], [0.92, 0.7], [0.2, 1.08], [0.06, 1.08]],
      [[-0.78, 0.86], [-0.04, 0.8], [-0.04, 1.08], [-0.5, 0.98]],
    ],
    beltlineY: 0.72,
    trimY: 0.44,
    palette: pal("#aeb6bf", "#e8f4ff", {
      bodyLight: "#c9d1da", bodyDark: "#7d8794", grille: "#3a404c",
      bumper: "#2b2e35", glass: "#141c26", rim: "#2b2e35", headlight: "#e8f4ff",
    }),
    pillarsX: [0.01],
    doorHandlesX: [],
    shaping: { cabinTaper: 0.05, roofCrown: 0.005, hoodCrown: 0.005, noseTaper: 0.03, tailTaper: 0.02, noseRound: 0.01 },
    features: { famousGear: "cyber", livery: "cyber", noFrontGrille: true, sideTrim: false, mirrorX: 0.72 },
  }),

  // 77. Countach Wing (wedge, giant rear wing, scissor-door wedge)
  countachWing: famous("countachWing", "Linguini Countash Wing", 77, {
    ...wedge({ noseY: 0.4, hoodY: 0.56, roofY: 0.88, tailY: 0.74, xF: 1.88, xR: -1.84 }),
    width: 1.68,
    wheels: [W(-1.12, 0.25), W(1.12, 0.23)],
    palette: pal("#e03428", "#14161c", {
      bodyLight: "#f0563c", bodyDark: "#a31d12", grille: "#14161c",
      bumper: "#14161c", glass: "#141c26", rim: "#e8edf2",
    }),
    pillarsX: [-0.06],
    doorHandlesX: [],
    features: {
      famousGear: "countach", livery: "countach", rearWing: true,
      wingDeckY: 0.74, wingHeight: 0.34, engineLouvers: true,
      noFrontGrille: true, sideTrim: false, mirrorX: 0.5,
    },
  }),

  // 78. Shelby Cobra (open roadster, side pipes, racing stripes)
  shelbyCobra: famous("shelbyCobra", "Shelby Cobruh", 78, {
    ...openCar({ beltY: 0.6, xF: 1.78, xR: -1.72 }),
    width: 1.6,
    wheels: [W(-1.06, 0.26), W(1.08, 0.24)],
    palette: pal("#2456c8", "#f4f6f8", {
      bodyLight: "#3a74e0", bodyDark: "#173f8f", interior: "#1c1f28",
      seat: "#2c313c", grille: "#14161c", bumper: "#d8dde2", chrome: "#eef3f8",
      rim: "#c9d1da", glass: "#9fd8e8",
    }),
    shaping: { cabinTaper: 0.06, roofCrown: 0.01, noseTaper: 0.07, tailTaper: 0.05 },
    features: {
      famousGear: "cobra", racingStripes: true, openTop: true,
      cabinFloorY: 0.42, seatBackH: 0.26, seatBackY: 0.2,
      cabinCenterX: -0.28, cabinLen: 1.05, windshieldX: 0.34,
      windshieldH: 0.3, windshieldTilt: 0.5, roundHeadlights: true, sideTrim: false,
    },
  }),

  // 79. GT40 Gulf (baby blue / orange, low racer)
  gt40Gulf: famous("gt40Gulf", "Fjord GT-40oz Gulf", 79, {
    ...wedge({ noseY: 0.42, hoodY: 0.56, roofY: 0.86, tailY: 0.72, xF: 1.86, xR: -1.82 }),
    width: 1.66,
    wheels: [W(-1.12, 0.26), W(1.12, 0.24)],
    palette: pal("#7ec8e8", "#f06414", {
      bodyLight: "#a5dcf2", bodyDark: "#4a9ac4", grille: "#14161c",
      bumper: "#7ec8e8", glass: "#1c2733", rim: "#f06414",
    }),
    pillarsX: [-0.06],
    doorHandlesX: [],
    features: { livery: "gulf", racingStripes: true, roundHeadlights: true, sideTrim: false, mirrorX: 0.5 },
  }),

  // 80. AE86 Tofu (panda hatch coupe)
  ae86Tofu: famous("ae86Tofu", "Toyoda AE86 Tofu", 80, {
    ...coupe({ hoodY: 0.64, roofY: 0.98, tailY: 0.72, xF: 1.74, xR: -1.74 }),
    width: 1.5,
    wheels: [W(-1.04, 0.22), W(1.04, 0.22)],
    palette: pal("#f2f2ee", "#14161c", {
      bodyLight: "#ffffff", bodyDark: "#14161c", roof: "#f2f2ee",
      grille: "#14161c", bumper: "#14161c", glass: "#1c2733", rim: "#3a404c",
    }),
    pillarsX: [-0.08],
    doorHandlesX: [0.04],
    features: { livery: "ae86", sideTrim: false, mirrorX: 0.52 },
  }),

  // 81. R34 Skyline (Bayside blue, big rear wing)
  r34Skyline: famous("r34Skyline", "Nissin Skyline R34", 81, {
    ...coupe({ hoodY: 0.68, roofY: 1.02, tailY: 0.76, xF: 1.8, xR: -1.8 }),
    width: 1.6,
    wheels: [W(-1.08, 0.24), W(1.08, 0.24)],
    palette: pal("#2456c8", "#d8dde2", {
      bodyLight: "#3a74e0", bodyDark: "#173f8f", grille: "#14161c",
      bumper: "#2456c8", glass: "#141c26", rim: "#d8dde2",
    }),
    pillarsX: [-0.08],
    doorHandlesX: [0.04],
    features: {
      rearWing: true, wingDeckY: 0.76, wingHeight: 0.3,
      wideSportGrille: true, sideTrim: false, mirrorX: 0.54,
    },
  }),

  // 82. Bean Mini (green classic Mini, black hood, armchair on roof)
  beanMini: famous("beanMini", "Mr. Beanz Mini", 82, {
    ...coupe({ hoodY: 0.66, roofY: 1.06, tailY: 0.7, xF: 1.42, xR: -1.42 }),
    width: 1.42,
    wheels: [W(-0.86, 0.21), W(0.86, 0.21)],
    palette: pal("#7ab648", "#14161c", {
      bodyLight: "#95cc62", bodyDark: "#557f30", roof: "#7ab648",
      grille: "#d8dde2", bumper: "#d8dde2", chrome: "#eef3f8", rim: "#e8edf2",
    }),
    pillarsX: [-0.06],
    doorHandlesX: [0.02],
    shaping: { cabinTaper: 0.1, roofCrown: 0.06, noseTaper: 0.05, tailTaper: 0.04 },
    features: { famousGear: "bean", livery: "bean", roundHeadlights: true, chromeBumperBars: true, mirrorX: 0.44 },
  }),
};

export const FAMOUS_CAR_IDS = Object.keys(FAMOUS_CAR_SPECS);
