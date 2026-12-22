import { makeCarSpec } from "./reference-specs.js";

/**
 * Iconic Brazilian cars #83-94 (90s street fleet).
 * Boxy hatches, sedans, Kombi/Fiorino vans and a Saveiro pickup.
 * Traffic recolors them (catalog palettes), like real BR streets.
 */
function pal(body, accent, extra = {}) {
  return {
    body, accent,
    trim: "#22252d", bumper: "#262932",
    glass: "#22303f", glassHighlight: "#55708c",
    rim: "#c9ced4",
    ...extra,
  };
}
const W = (x, r = 0.22) => ({ x, y: r, radius: r, archR: r + 0.05 });

/** Boxy hatchback: short hood, tall cabin, near-vertical tail (Uno/Gol/Corsa). */
function hatch({ hoodY = 0.62, roofY = 1.08, xF = 1.62, xR = -1.62, tailSlope = 0.12 } = {}) {
  return {
    xFront: xF, xRear: xR,
    upperPoints: [
      { x: xF + 0.02, y: 0.34, tag: "front" },
      { x: xF - 0.03, y: hoodY - 0.06, tag: "hood" },
      { x: 0.68, y: hoodY, tag: "windshield" },
      { x: 0.22, y: roofY, tag: "roof" },
      { x: xR + tailSlope + 0.28, y: roofY, tag: "rearWindow" },
      { x: xR + 0.04, y: hoodY + 0.1, tag: "trunk" },
      { x: xR, y: hoodY, tag: "rear" },
      { x: xR - 0.02, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.04, hoodY + 0.05], [0.6, hoodY + 0.05], [0.2, roofY - 0.06], [-0.04, roofY - 0.06]],
      [[xR + tailSlope + 0.42, hoodY + 0.05], [-0.14, hoodY + 0.05], [-0.14, roofY - 0.06], [xR + tailSlope + 0.36, roofY - 0.06]],
    ],
    beltlineY: hoodY,
  };
}
/** Three-box sedan with proper trunk (Monza/Opala/Logan/Chevette). */
function sedan({ hoodY = 0.66, roofY = 1.04, tailY = 0.72, xF = 1.78, xR = -1.78 } = {}) {
  return {
    xFront: xF, xRear: xR,
    upperPoints: [
      { x: xF + 0.02, y: 0.35, tag: "front" },
      { x: xF - 0.04, y: hoodY - 0.07, tag: "hood" },
      { x: 0.72, y: hoodY, tag: "windshield" },
      { x: 0.24, y: roofY, tag: "roof" },
      { x: -0.52, y: roofY, tag: "rearWindow" },
      { x: -1.18, y: tailY, tag: "trunk" },
      { x: xR, y: tailY - 0.03, tag: "rear" },
      { x: xR - 0.02, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.03, hoodY + 0.05], [0.62, hoodY + 0.05], [0.22, roofY - 0.06], [-0.03, roofY - 0.06]],
      [[-0.88, hoodY + 0.05], [-0.13, hoodY + 0.05], [-0.13, roofY - 0.06], [-0.5, roofY - 0.06]],
    ],
    beltlineY: hoodY,
  };
}
/** Tall boxy van (Kombi/Fiorino). */
function van({ roofY = 1.5, noseY = 0.78, xF = 1.72, xR = -1.8, cabX = 0.78 } = {}) {
  return {
    xFront: xF, xRear: xR,
    upperPoints: [
      { x: xF + 0.02, y: 0.33, tag: "front" },
      { x: xF - 0.02, y: noseY, tag: "hood" },
      { x: cabX + 0.3, y: noseY + 0.1, tag: "windshield" },
      { x: cabX, y: roofY, tag: "roof" },
      { x: xR + 0.08, y: roofY, tag: "rearWindow" },
      { x: xR, y: roofY - 0.05, tag: "rear" },
      { x: xR - 0.02, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[cabX - 0.5, noseY + 0.16], [cabX + 0.2, noseY + 0.16], [cabX - 0.04, roofY - 0.09], [cabX - 0.5, roofY - 0.09]],
      [[-0.55, noseY + 0.16], [cabX - 0.62, noseY + 0.16], [cabX - 0.62, roofY - 0.09], [-0.55, roofY - 0.09]],
      [[xR + 0.26, noseY + 0.16], [-0.68, noseY + 0.16], [-0.68, roofY - 0.09], [xR + 0.26, roofY - 0.09]],
    ],
    beltlineY: noseY + 0.08,
  };
}
/** Small pickup cab + open bed (Saveiro). */
function pickup({ hoodY = 0.64, roofY = 1.06, bedY = 0.72, xF = 1.74, xR = -1.82 } = {}) {
  return {
    xFront: xF, xRear: xR,
    upperPoints: [
      { x: xF + 0.02, y: 0.34, tag: "front" },
      { x: xF - 0.04, y: hoodY - 0.06, tag: "hood" },
      { x: 0.7, y: hoodY, tag: "windshield" },
      { x: 0.24, y: roofY, tag: "roof" },
      { x: -0.34, y: roofY, tag: "rearWindow" },
      { x: -0.42, y: bedY, tag: "trunk" },
      { x: xR, y: bedY, tag: "rear" },
      { x: xR - 0.02, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.28, hoodY + 0.05], [0.6, hoodY + 0.05], [0.22, roofY - 0.06], [-0.28, roofY - 0.06]],
    ],
    beltlineY: hoodY,
  };
}
function br(id, name, n, cfg) {
  return makeCarSpec({
    id, name, label: `${n}. ${name}`,
    width: 1.48, yBottom: 0.17,
    wheels: [W(-1.02), W(1.02)],
    trimY: 0.4,
    shaping: { cabinTaper: 0.12, roofCrown: 0.04, noseTaper: 0.04, tailTaper: 0.03 },
    ...cfg,
  });
}

export const BRAZIL_CAR_SPECS = {
  // 83. Uno Mille (tall flat-sided box, wedge nose, black bumpers + low
  // molding, square windows, ladder on the roof)
  unoMille: br("unoMille", "Fiasco Uno Mille", 83, {
    xFront: 1.6, xRear: -1.6,
    upperPoints: [
      { x: 1.62, y: 0.32, tag: "front" },
      { x: 1.6, y: 0.52, tag: "hood" },
      { x: 0.78, y: 0.66, tag: "windshield" },
      { x: 0.34, y: 1.14, tag: "roof" },
      { x: -1.18, y: 1.14, tag: "rearWindow" },
      { x: -1.56, y: 0.78, tag: "rear" },
      { x: -1.6, y: 0.4, tag: "rear" },
      { x: -1.6, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.16, 0.72], [0.66, 0.72], [0.32, 1.08], [-0.16, 1.08]],
      [[-1.08, 0.72], [-0.28, 0.72], [-0.28, 1.08], [-1.08, 1.08]],
    ],
    beltlineY: 0.66,
    width: 1.46,
    wheels: [W(-1.04, 0.24), W(1.04, 0.24)],
    palette: pal("#f2f2ee", "#1c1e24", {
      bodyLight: "#ffffff", bodyDark: "#cfccc0", grille: "#1c1e24",
      bumper: "#1c1e24", trim: "#1c1e24", rim: "#e8edf2",
    }),
    pillarsX: [-0.22],
    doorHandlesX: [-0.3, -1.0],
    shaping: { cabinTaper: 0.04, roofCrown: 0.02, noseTaper: 0.03, tailTaper: 0.02 },
    features: { famousGear: "unoLadder", livery: "uno", sideTrim: false, mirrorX: 0.58 },
  }),
  // 84. Gol Quadrado (long flat hood, fastback rear glass, black spoiler,
  // grey bumpers + thin grey molding, burgundy)
  golQuadrado: br("golQuadrado", "Folkswagen Gol Quadrado", 84, {
    xFront: 1.7, xRear: -1.7,
    upperPoints: [
      { x: 1.72, y: 0.34, tag: "front" },
      { x: 1.68, y: 0.62, tag: "hood" },
      { x: 0.72, y: 0.68, tag: "windshield" },
      { x: 0.2, y: 1.08, tag: "roof" },
      { x: -0.62, y: 1.08, tag: "rearWindow" },
      { x: -1.62, y: 0.74, tag: "trunk" },
      { x: -1.7, y: 0.66, tag: "rear" },
      { x: -1.7, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.14, 0.74], [0.6, 0.74], [0.18, 1.02], [-0.14, 1.02]],
      [[-1.42, 0.74], [-0.26, 0.74], [-0.26, 1.02], [-0.68, 1.02]],
    ],
    beltlineY: 0.68,
    width: 1.5,
    wheels: [W(-1.08, 0.24), W(1.08, 0.24)],
    palette: pal("#f2f2ee", "#5a626e", {
      bodyLight: "#ffffff", bodyDark: "#cfccc0", grille: "#1c1e24",
      bumper: "#5a626e", trim: "#1c1e24", rim: "#5a626e",
    }),
    pillarsX: [-0.2],
    doorHandlesX: [-0.28],
    shaping: { cabinTaper: 0.08, roofCrown: 0.03, noseTaper: 0.04, tailTaper: 0.03 },
    features: { famousGear: "golSpoiler", livery: "gol", sideTrim: false, mirrorX: 0.52 },
  }),
  // 85. Corsa Wind '98: the Brazilian three-door Corsa B, not the later facelift.
  // Original 1998 reference: https://www.autoo.com.br/galeria/corsa-wind-a-venda-tem-quase-30-anos-mas-brilha-como-novo--veja-preco/
  corsaWind: br("corsaWind", "Chevre Corsa Wind '98", 85, {
    xFront: 1.56, xRear: -1.56,
    upperPoints: [
      { x: 1.58, y: 0.29, tag: "front" },
      { x: 1.56, y: 0.54, tag: "hood" },
      { x: 1.29, y: 0.62, tag: "hood" },
      { x: 0.59, y: 0.73, tag: "windshield" },
      { x: 0.11, y: 1.10, tag: "roof" },
      { x: -0.36, y: 1.16, tag: "roof" },
      { x: -0.84, y: 1.13, tag: "roof" },
      { x: -1.02, y: 1.07, tag: "rearWindow" },
      { x: -1.41, y: 0.81, tag: "trunk" },
      { x: -1.53, y: 0.66, tag: "rear" },
      { x: -1.56, y: 0.43, tag: "rear" },
      { x: -1.56, y: 0.27, tag: "rear" },
    ],
    sideWindows: [
      [[-0.40, 0.742], [0.49, 0.742], [0.32, 0.902], [0.065, 1.058], [-0.395, 1.096]],
      [[-1.27, 0.755], [-0.51, 0.742], [-0.51, 1.089], [-0.79, 1.067], [-0.99, 0.995], [-1.18, 0.847]],
    ],
    beltlineY: 0.71,
    width: 1.5,
    wheels: [W(-1.0, 0.23), W(1.0, 0.23)],
    palette: pal("#159a8c", "#1c1e24", {
      bodyLight: "#28b4a5", bodyDark: "#10786d", grille: "#171b20",
      bumper: "#262a30", trim: "#25292f", rim: "#d8dde2",
      headlight: "#e1e0cf",
    }),
    pillarsX: [-0.455],
    doorHandlesX: [-0.40],
    shaping: { cabinTaper: 0.19, roofCrown: 0.062, hoodCrown: 0.034, noseTaper: 0.15, tailTaper: 0.12, noseRound: 0.082 },
    features: { famousGear: "corsa98", livery: "corsa", sideTrim: false, mirrorX: 0.47 },
  }),
  // 86. Brasilia (gold wagon, sloping tail, rear louver vents, side stripe)
  brasilia: br("brasilia", "Folkswagen Brasília", 86, {
    xFront: 1.66, xRear: -1.66,
    upperPoints: [
      { x: 1.68, y: 0.34, tag: "front" },
      { x: 1.64, y: 0.64, tag: "hood" },
      { x: 0.74, y: 0.7, tag: "windshield" },
      { x: 0.28, y: 1.12, tag: "roof" },
      { x: -1.02, y: 1.12, tag: "rearWindow" },
      { x: -1.6, y: 0.72, tag: "rear" },
      { x: -1.66, y: 0.4, tag: "rear" },
      { x: -1.66, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.1, 0.76], [0.62, 0.76], [0.26, 1.06], [-0.1, 1.06]],
      [[-1.34, 0.76], [-0.22, 0.76], [-0.22, 1.06], [-1.04, 1.06]],
    ],
    beltlineY: 0.7,
    width: 1.52,
    wheels: [W(-1.06, 0.24), W(1.06, 0.24)],
    palette: pal("#d9a84c", "#4a2c14", {
      bodyLight: "#ecc06a", bodyDark: "#b3852f", grille: "#1c1e24",
      bumper: "#1c1e24", chrome: "#eef3f8", rim: "#2c313c",
    }),
    pillarsX: [-0.16],
    doorHandlesX: [-0.24],
    shaping: { cabinTaper: 0.06, roofCrown: 0.04, noseTaper: 0.04, tailTaper: 0.03 },
    features: { livery: "brasilia", roundHeadlights: true, sideTrim: false, mirrorX: 0.56 },
  }),
  // 87. Kombi (T1 split-window: flat nose, NO engine bay, narrow body,
  // two-tone white over turquoise, safari windshield, roof racks)
  kombi: br("kombi", "Folkswagen Kombi", 87, {
    xFront: 1.66, xRear: -1.78,
    upperPoints: [
      { x: 1.68, y: 0.3, tag: "front" },
      { x: 1.68, y: 0.92, tag: "front" },
      { x: 1.52, y: 1.34, tag: "windshield" },
      { x: 1.28, y: 1.52, tag: "roof" },
      { x: -1.66, y: 1.52, tag: "roof" },
      { x: -1.78, y: 1.4, tag: "rearWindow" },
      { x: -1.78, y: 1.0, tag: "rear" },
      { x: -1.78, y: 0.3, tag: "rear" },
      { x: -1.78, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[0.86, 0.98], [1.44, 0.98], [1.3, 1.42], [0.86, 1.42]],
      [[0.08, 0.98], [0.74, 0.98], [0.74, 1.42], [0.08, 1.42]],
      [[-0.72, 0.98], [-0.04, 0.98], [-0.04, 1.42], [-0.72, 1.42]],
      [[-1.48, 0.98], [-0.84, 0.98], [-0.84, 1.42], [-1.48, 1.42]],
    ],
    beltlineY: 0.92,
    width: 1.42,
    wheels: [W(-1.08, 0.25), W(1.08, 0.25)],
    palette: pal("#22b8d8", "#f2f2ee", {
      bodyLight: "#4fd2ec", bodyDark: "#1590b0", roof: "#f2f2ee",
      grille: "#f2f2ee", bumper: "#f2f2ee", chrome: "#eef3f8", rim: "#d8dde2",
      glass: "#bfe4ee", glassHighlight: "#e8f6fa",
    }),
    pillarsX: [0.8, 0.02, -0.78],
    doorHandlesX: [0.68, -0.12],
    shaping: { cabinTaper: 0.1, roofCrown: 0.07, noseTaper: 0.1, tailTaper: 0.05 },
    features: {
      famousGear: "kombiT1", livery: "kombiT1", roundHeadlights: true,
      chromeBumperBars: true, sideTrim: false, mirrorX: 1.42, rearGlassRoofFrame: true,
    },
  }),
  // 88. Chevette (silver 2-door, long hood, black molding band + bumpers)
  chevette: br("chevette", "Chevre Chevette", 88, {
    ...sedan({ hoodY: 0.63, roofY: 1.0, tailY: 0.7, xF: 1.76, xR: -1.76 }),
    width: 1.52,
    wheels: [W(-1.08, 0.24), W(1.08, 0.24)],
    palette: pal("#7a4a28", "#1c1e24", {
      bodyLight: "#9c6536", bodyDark: "#57331a", grille: "#1c1e24",
      bumper: "#1c1e24", trim: "#1c1e24", rim: "#d8dde2",
    }),
    pillarsX: [-0.1],
    doorHandlesX: [-0.2],
    features: { livery: "chevette", sideTrim: false, mirrorX: 0.54 },
  }),
  // 89. Opala Diplomata (dark blue, very long hood/trunk, black lower cladding)
  opalaDiplomata: br("opalaDiplomata", "Chevre Opala Diplomata", 89, {
    ...sedan({ hoodY: 0.66, roofY: 1.04, tailY: 0.72, xF: 1.98, xR: -1.98 }),
    width: 1.62,
    wheels: [W(-1.22, 0.25), W(1.22, 0.25)],
    palette: pal("#1e2c3c", "#8a939e", {
      bodyLight: "#2c3f54", bodyDark: "#101a26", grille: "#1c1e24",
      bumper: "#1c1e24", trim: "#1c1e24", rim: "#e8edf2",
    }),
    pillarsX: [-0.1],
    doorHandlesX: [-0.2, -0.84],
    features: { livery: "opala", sideTrim: false, mirrorX: 0.56 },
  }),
  // 90. Monza (beige 2-door, wedge nose, black molding + bumpers, C vents)
  monza: br("monza", "Chevre Monza", 90, {
    xFront: 1.82, xRear: -1.82,
    upperPoints: [
      { x: 1.84, y: 0.34, tag: "front" },
      { x: 1.78, y: 0.56, tag: "hood" },
      { x: 0.74, y: 0.66, tag: "windshield" },
      { x: 0.22, y: 1.04, tag: "roof" },
      { x: -0.56, y: 1.04, tag: "rearWindow" },
      { x: -1.24, y: 0.74, tag: "trunk" },
      { x: -1.82, y: 0.72, tag: "rear" },
      { x: -1.82, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.12, 0.72], [0.62, 0.72], [0.2, 0.98], [-0.12, 0.98]],
      [[-1.08, 0.72], [-0.24, 0.72], [-0.24, 0.98], [-0.58, 0.98]],
    ],
    beltlineY: 0.66,
    width: 1.56,
    wheels: [W(-1.12, 0.24), W(1.12, 0.24)],
    palette: pal("#6e1423", "#1c1e24", {
      bodyLight: "#8f1f31", bodyDark: "#4d0d18", grille: "#1c1e24",
      bumper: "#1c1e24", trim: "#1c1e24", rim: "#e8edf2",
    }),
    pillarsX: [-0.18],
    doorHandlesX: [-0.26],
    features: { livery: "monza", sideTrim: false, mirrorX: 0.54 },
  }),
  // 91. Palio (red rounded hatch, sloping nose, black molding, body bumpers)
  palio: br("palio", "Fiasco Palio", 91, {
    xFront: 1.62, xRear: -1.62,
    upperPoints: [
      { x: 1.64, y: 0.32, tag: "front" },
      { x: 1.58, y: 0.52, tag: "hood" },
      { x: 0.68, y: 0.66, tag: "windshield" },
      { x: 0.14, y: 1.12, tag: "roof" },
      { x: -0.86, y: 1.13, tag: "rearWindow" },
      { x: -1.44, y: 0.94, tag: "trunk" },
      { x: -1.62, y: 0.64, tag: "rear" },
      { x: -1.62, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.24, 0.72], [0.56, 0.72], [0.12, 1.06], [-0.24, 1.06]],
      [[-1.18, 0.72], [-0.36, 0.72], [-0.36, 1.06], [-0.9, 1.06]],
    ],
    beltlineY: 0.66,
    width: 1.52,
    wheels: [W(-1.04, 0.23), W(1.04, 0.23)],
    palette: pal("#c81e28", "#1c1e24", {
      bodyLight: "#e03440", bodyDark: "#8f121c", grille: "#1c1e24",
      bumper: "#c81e28", trim: "#1c1e24", rim: "#e8edf2",
    }),
    pillarsX: [-0.3],
    doorHandlesX: [-0.38, -1.02],
    shaping: { cabinTaper: 0.17, roofCrown: 0.08, noseTaper: 0.09, tailTaper: 0.07 },
    features: { livery: "palio", sideTrim: false, mirrorX: 0.46 },
  }),
  // 92. Logan (silver tall sedan, high short trunk, vertical tail, plain)
  logan: br("logan", "Dacha Logan", 92, {
    xFront: 1.8, xRear: -1.8,
    upperPoints: [
      { x: 1.82, y: 0.34, tag: "front" },
      { x: 1.76, y: 0.6, tag: "hood" },
      { x: 0.72, y: 0.68, tag: "windshield" },
      { x: 0.18, y: 1.12, tag: "roof" },
      { x: -0.62, y: 1.12, tag: "rearWindow" },
      { x: -1.3, y: 0.86, tag: "trunk" },
      { x: -1.8, y: 0.84, tag: "rear" },
      { x: -1.8, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[-0.14, 0.74], [0.6, 0.74], [0.16, 1.06], [-0.14, 1.06]],
      [[-1.02, 0.74], [-0.26, 0.74], [-0.26, 1.06], [-0.64, 1.06]],
    ],
    beltlineY: 0.68,
    width: 1.56,
    wheels: [W(-1.1, 0.24), W(1.1, 0.24)],
    palette: pal("#c8cdd2", "#5a626e", {
      bodyLight: "#e2e6ea", bodyDark: "#9aa39b", grille: "#1c1e24",
      bumper: "#c8cdd2", trim: "#5a626e", rim: "#e8edf2",
    }),
    pillarsX: [-0.2],
    doorHandlesX: [-0.28, -0.92],
    shaping: { cabinTaper: 0.12, roofCrown: 0.06, noseTaper: 0.06, tailTaper: 0.04 },
    features: { sideTrim: true, mirrorX: 0.52 },
  }),
  // 93. Saveiro (silver G2 rounded nose, body bumper, black steel wheels,
  // open bed with roll bar)
  saveiro: br("saveiro", "Folkswagen Saveiro", 93, {
    ...pickup({ hoodY: 0.62, roofY: 1.08, bedY: 0.74, xF: 1.78, xR: -1.86 }),
    width: 1.52,
    wheels: [W(-1.12, 0.24), W(1.12, 0.24)],
    palette: pal("#c8cdd2", "#1c1e24", {
      bodyLight: "#e2e6ea", bodyDark: "#9aa39b", grille: "#1c1e24",
      bumper: "#c8cdd2", trim: "#1c1e24", rim: "#1c1e24", interior: "#3a404c",
    }),
    pillarsX: [],
    doorHandlesX: [-0.2],
    shaping: { cabinTaper: 0.14, roofCrown: 0.06, noseTaper: 0.08, tailTaper: 0.04 },
    features: { famousGear: "saveiroBed", sideTrim: true, mirrorX: 0.52 },
  }),
  // 94. Fiorino (Uno cab + tall white cargo box, black molding + bumpers)
  fiorino: br("fiorino", "Fiasco Fiorino", 94, {
    xFront: 1.62, xRear: -1.78,
    upperPoints: [
      { x: 1.64, y: 0.32, tag: "front" },
      { x: 1.6, y: 0.52, tag: "hood" },
      { x: 0.82, y: 0.66, tag: "windshield" },
      { x: 0.42, y: 1.1, tag: "roof" },
      { x: 0.18, y: 1.1, tag: "roof" },
      { x: 0.1, y: 1.52, tag: "roof" },
      { x: -1.72, y: 1.52, tag: "roof" },
      { x: -1.78, y: 0.4, tag: "rear" },
      { x: -1.78, y: 0.28, tag: "rear" },
    ],
    sideWindows: [
      [[0.02, 0.72], [0.72, 0.72], [0.4, 1.04], [0.02, 1.04]],
    ],
    beltlineY: 0.66,
    width: 1.5,
    wheels: [W(-1.14, 0.24), W(1.06, 0.24)],
    palette: pal("#f2f2ee", "#1c1e24", {
      bodyLight: "#ffffff", bodyDark: "#cfccc0", grille: "#1c1e24",
      bumper: "#1c1e24", trim: "#1c1e24", rim: "#9aa39b",
    }),
    pillarsX: [],
    doorHandlesX: [0.08],
    shaping: { cabinTaper: 0.04, roofCrown: 0.02, noseTaper: 0.03, tailTaper: 0.02 },
    features: { livery: "fiorino2", sideTrim: false, mirrorX: 0.66 },
  }),
};

export const BRAZIL_CAR_IDS = Object.keys(BRAZIL_CAR_SPECS);
