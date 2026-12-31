/**
 * Three modular blank body archetypes inspired by Grenzo's slot-painted system,
 * tuned with chunky pixel-art-friendly proportions so outlines at pixelScale=3
 * stay crisp without swallowing limbs.
 *
 * All three archetypes share the exact same pivot hierarchy so a single
 * procedural animation set drives every citizen.
 */

export const PLACEHOLDER_COLORS = {
  skin: "#e84848",        // Head / neck / exposed skin (red)
  upperArm: "#39c958",    // Upper arm / short sleeve (bright green)
  lowerArm: "#34c6d4",    // Forearm / lower sleeve / hand (cyan)
  torsoBase: "#f2d23c",   // Torso primary shirt (yellow)
  torsoStrip: "#8ae838",  // Vertical center strip / undershirt / placket (lime)
  torsoPattern: "#d848d0",// Pattern / Hawaiian floral pixels (magenta)
  upperLeg: "#5aa2f2",    // Upper leg / shorts / skirt (light blue)
  lowerLeg: "#2747b8",    // Lower leg / pants / calf (royal blue)
  shoe: "#7f48c9",        // Feet / shoes (purple)
  hair: "#c97a38",        // Hair accessory (orange)
  hat: "#f28a30",         // Hat accessory (amber)
  glasses: "#20242e",     // Sunglasses (charcoal)
};

export const NPC_BODY_ORDER = ["regular", "woman", "heavy", "glam"];

export const NPC_BODY_TYPES = {
  regular: {
    id: "regular",
    label: "Regular",
    totalHeight: 1.64,
    head: { w: 0.42, h: 0.42, d: 0.40 },
    neckH: 0.04,
    torso: { w: 0.50, h: 0.56, d: 0.30 },
    pelvis: { w: 0.48, h: 0.14, d: 0.28 },
    arm: { w: 0.18, d: 0.18, upperH: 0.27, lowerH: 0.27, handH: 0.09, gapX: 0.01 },
    leg: { w: 0.21, d: 0.22, upperH: 0.28, lowerH: 0.24, shoeH: 0.12, shoeD: 0.28, offsetX: 0.125 },
    skirt: { topW: 0.50, bottomW: 0.56, h: 0.30, d: 0.33 },
  },
  woman: {
    id: "woman",
    label: "Mulher",
    totalHeight: 1.56,
    head: { w: 0.40, h: 0.40, d: 0.38 },
    neckH: 0.04,
    torso: { w: 0.44, h: 0.52, d: 0.26 },
    pelvis: { w: 0.46, h: 0.13, d: 0.27 },
    arm: { w: 0.16, d: 0.16, upperH: 0.25, lowerH: 0.25, handH: 0.08, gapX: 0.01 },
    leg: { w: 0.19, d: 0.20, upperH: 0.27, lowerH: 0.23, shoeH: 0.11, shoeD: 0.26, offsetX: 0.115 },
    skirt: { topW: 0.46, bottomW: 0.58, h: 0.32, d: 0.34 },
  },
  // Slim-waist fashion archetype: narrow waist block, longer legs, slimmer
  // arms, wider skirt flare. Same rig/pivots as the other three.
  glam: {
    id: "glam",
    label: "Glam",
    totalHeight: 1.62,
    head: { w: 0.38, h: 0.40, d: 0.36 },
    neckH: 0.06,
    torso: { w: 0.42, h: 0.50, d: 0.25 },
    waistW: 0.30,
    pelvis: { w: 0.44, h: 0.13, d: 0.26 },
    arm: { w: 0.13, d: 0.13, upperH: 0.26, lowerH: 0.25, handH: 0.08, gapX: 0.01 },
    leg: { w: 0.17, d: 0.18, upperH: 0.30, lowerH: 0.27, shoeH: 0.11, shoeD: 0.26, offsetX: 0.105 },
    skirt: { topW: 0.44, bottomW: 0.62, h: 0.32, d: 0.36 },
  },
  heavy: {
    id: "heavy",
    label: "Grande",
    totalHeight: 1.70,
    head: { w: 0.44, h: 0.44, d: 0.42 },
    neckH: 0.03,
    torso: { w: 0.66, h: 0.60, d: 0.42 },
    pelvis: { w: 0.62, h: 0.15, d: 0.38 },
    arm: { w: 0.22, d: 0.22, upperH: 0.29, lowerH: 0.27, handH: 0.09, gapX: 0.01 },
    leg: { w: 0.25, d: 0.26, upperH: 0.27, lowerH: 0.23, shoeH: 0.13, shoeD: 0.32, offsetX: 0.165 },
    skirt: { topW: 0.64, bottomW: 0.72, h: 0.32, d: 0.44 },
  },
};

export const NPC_TOP_STYLES = [
  "tshirt",
  "tank",
  "hawaiian",
  "hibiscus",
  "sunsetPalm",
  "openShirt",
  "longsleeve",
  "jacket",
  "striped",
  "police",
  "dress",
  "shirtless",
  "cropTop",
  "bikiniTop",
  "sundress",
  "turnoutCoat",
  "clubCorset",
  "laceDress",
  "halter",
  "leopardDress",
  "raveSuit",
  "leatherVest",
];

export const NPC_BOTTOM_STYLES = [
  "shorts",
  "pants",
  "skirt",
  "swim",
  "miniSkirt",
  "cuteShorts",
  "bikiniBottom",
  "turnoutPants",
  "flareJeans",
  "sarong",
];

export const NPC_HAIRS = [
  "none",
  "short",
  "parted",
  "spiky",
  "afro",
  "bun",
  "ponytail",
  "long",
  "bob",
  "longWavy",
  "highPonytail",
  "sidePartLong",
  "twinBraids",
];

export const NPC_HATS = [
  "none",
  "cap",
  "bucketHat",
  "sunHat",
  "beanie",
  "policeCap",
  "visor",
  "fireHelmet",
];

export const NPC_GLASSES = [
  "none",
  "sunglasses",
  "aviator",
  "round",
];

export const NPC_BEARDS = [
  "none",
  "stubble",
  "mustache",
  "full",
];
