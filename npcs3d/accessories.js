import * as THREE from "three";
import { PLACEHOLDER_COLORS } from "./archetypes.js";
import { createCachedSolidMaterial, shadeHex } from "./textures.js";

/**
 * Modular 3D head accessories (hair, hats, glasses) attached to an NPC's headPivot.
 * All parts are composed from crisp boxes with slight geometric offsets so the
 * pixel-art depth/normal outline shader reads them cleanly at pixelScale=3.
 */

function addBox(parent, w, h, d, x, y, z, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const HAIR_STYLES_WITH_SIDE_COVERAGE = new Set([
  "ponytail",
  "long",
  "longWavy",
  "highPonytail",
  "sidePartLong",
  "twinBraids",
]);

export function buildHairAccessory(hairStyle, hairColor, headDims, debugPlaceholder = false) {
  if (!hairStyle || hairStyle === "none") return null;

  const group = new THREE.Group();
  group.name = `Hair_${hairStyle}`;

  const hex = debugPlaceholder ? PLACEHOLDER_COLORS.hair : hairColor;
  const mat = createCachedSolidMaterial(hex);
  const darkMat = createCachedSolidMaterial(shadeHex(hex, -0.09, 0.2));

  const { w, h, d } = headDims;
  const topY = h * 0.5;
  const backZ = -d * 0.5;
  const frontZ = d * 0.5;

  // Anchor the back to the crown so the cap overlaps it on every head size.
  function addBackToCrown(width, bottomY, depth, z, x = 0) {
    addBox(group, width, topY - bottomY, depth, x, (topY + bottomY) / 2, z, darkMat);
  }

  if (HAIR_STYLES_WITH_SIDE_COVERAGE.has(hairStyle)) {
    for (const side of [-1, 1]) {
      addBox(group, 0.12, h + 0.04, d + 0.06,
        side * (w * 0.5 + 0.01), 0, 0, darkMat);
    }
  }

  switch (hairStyle) {
    case "short": {
      addBox(group, w + 0.05, 0.11, d + 0.05, 0, topY + 0.02, -0.01, mat);
      addBox(group, w + 0.05, h * 0.58, 0.08, 0, 0.08, backZ - 0.02, darkMat);
      addBox(group, 0.06, h * 0.36, d * 0.55, -(w * 0.5 + 0.01), 0.10, -0.05, darkMat);
      addBox(group, 0.06, h * 0.36, d * 0.55, w * 0.5 + 0.01, 0.10, -0.05, darkMat);
      break;
    }
    case "parted": {
      addBox(group, w + 0.06, 0.13, d + 0.07, 0.02, topY + 0.03, 0.01, mat);
      addBox(group, w * 0.65, 0.07, 0.08, 0.06, topY - 0.04, frontZ + 0.02, mat);
      addBox(group, w + 0.05, h * 0.65, 0.09, 0, 0.06, backZ - 0.02, darkMat);
      addBox(group, 0.06, h * 0.42, d * 0.58, -(w * 0.5 + 0.01), 0.08, -0.06, darkMat);
      addBox(group, 0.06, h * 0.42, d * 0.58, w * 0.5 + 0.01, 0.08, -0.06, darkMat);
      break;
    }
    case "spiky": {
      addBox(group, w + 0.05, 0.10, d + 0.05, 0, topY + 0.02, 0, mat);
      addBox(group, 0.11, 0.12, 0.11, -0.11, topY + 0.10, 0.04, mat);
      addBox(group, 0.12, 0.15, 0.12, 0.02, topY + 0.12, 0.06, mat);
      addBox(group, 0.11, 0.11, 0.11, 0.13, topY + 0.09, -0.02, mat);
      addBox(group, w + 0.04, h * 0.52, 0.08, 0, 0.08, backZ - 0.02, darkMat);
      break;
    }
    case "afro": {
      addBox(group, w + 0.22, 0.26, d + 0.22, 0, topY + 0.08, -0.03, mat);
      addBox(group, w + 0.20, h * 0.72, 0.16, 0, 0.08, backZ - 0.06, darkMat);
      addBox(group, 0.11, h * 0.48, d * 0.68, -(w * 0.5 + 0.06), 0.10, -0.04, darkMat);
      addBox(group, 0.11, h * 0.48, d * 0.68, w * 0.5 + 0.06, 0.10, -0.04, darkMat);
      break;
    }
    case "bun": {
      addBox(group, w + 0.05, 0.11, d + 0.05, 0, topY + 0.02, -0.01, mat);
      addBox(group, w + 0.05, h * 0.68, 0.09, 0, 0.05, backZ - 0.02, darkMat);
      addBox(group, 0.06, h * 0.48, d * 0.62, -(w * 0.5 + 0.01), 0.06, -0.05, darkMat);
      addBox(group, 0.06, h * 0.48, d * 0.62, w * 0.5 + 0.01, 0.06, -0.05, darkMat);
      // Top-back bun
      addBox(group, 0.18, 0.16, 0.18, 0, topY + 0.09, backZ - 0.02, mat);
      break;
    }
    case "ponytail": {
      addBox(group, w + 0.05, 0.11, d + 0.05, 0, topY + 0.02, -0.01, mat);
      addBox(group, w + 0.05, h * 0.66, 0.045, 0, 0.06, backZ + 0.0025, darkMat);
      addBox(group, 0.06, h * 0.44, d * 0.60, -(w * 0.5 + 0.01), 0.07, -0.05, darkMat);
      addBox(group, 0.06, h * 0.44, d * 0.60, w * 0.5 + 0.01, 0.07, -0.05, darkMat);
      // Hanging tail behind head
      addBox(group, 0.14, 0.34, 0.065, 0, -0.06, backZ - 0.0775, mat);
      break;
    }
    case "bob": {
      addBox(group, w + 0.08, 0.12, d + 0.08, 0, topY + 0.02, -0.01, mat);
      addBackToCrown(w + 0.10, -0.02 - h * 0.46, 0.11, backZ - 0.03);
      addBox(group, 0.08, h * 0.86, d * 0.72, -(w * 0.5 + 0.02), -0.02, -0.05, mat);
      addBox(group, 0.08, h * 0.86, d * 0.72, w * 0.5 + 0.02, -0.02, -0.05, mat);
      break;
    }
    case "long": {
      addBox(group, w + 0.08, 0.12, d + 0.08, 0, topY + 0.02, -0.01, mat);
      addBackToCrown(w + 0.10, -0.15 - h * 0.74, 0.06, backZ - 0.01);
      addBox(group, 0.08, h * 1.25, d * 0.64, -(w * 0.5 + 0.02), -0.10, -0.06, mat);
      addBox(group, 0.08, h * 1.25, d * 0.64, w * 0.5 + 0.02, -0.10, -0.06, mat);
      break;
    }
    case "longWavy": {
      // Voluminous waves: cap + long back sheet with alternating wave offsets
      // + front strands falling over both shoulders
      addBox(group, w + 0.07, 0.12, d + 0.07, 0, topY + 0.02, -0.01, mat);
      addBox(group, w * 0.7, 0.08, 0.08, -0.03, topY - 0.05, frontZ + 0.02, mat); // swept fringe
      addBackToCrown(w + 0.12, -0.08 - h * 0.31, 0.065, backZ - 0.0175, -0.035);
      for (let i = 1; i < 4; i++) {
        addBox(group, w + 0.12 - i * 0.02, h * 0.62, 0.065,
          (i % 2 ? 0.035 : -0.035), -0.08 - i * h * 0.52, backZ - 0.0175 - i * 0.012,
          i % 2 ? mat : darkMat);
      }
      for (const side of [-1, 1]) {
        addBox(group, 0.1, h * 1.15, 0.14, side * (w * 0.5 + 0.03), -0.12, 0.02, mat);
        addBox(group, 0.09, h * 0.95, 0.1, side * (w * 0.5 + 0.02), -0.32, frontZ - 0.04, darkMat);
      }
      break;
    }
    case "highPonytail": {
      addBox(group, w + 0.06, 0.12, d + 0.06, 0, topY + 0.02, -0.01, mat);
      addBox(group, w + 0.05, h * 0.62, 0.045, 0, 0.06, backZ + 0.0025, darkMat);
      addBox(group, 0.06, h * 0.5, d * 0.6, -(w * 0.5 + 0.01), 0.04, -0.05, darkMat);
      addBox(group, 0.06, h * 0.5, d * 0.6, w * 0.5 + 0.01, 0.04, -0.05, darkMat);
      addBox(group, w * 0.66, 0.07, 0.08, 0, topY - 0.04, frontZ + 0.02, mat); // fringe
      // Knot + long tail curving down the back
      addBox(group, 0.17, 0.17, 0.17, 0, topY + 0.13, backZ + 0.02, mat);
      for (let i = 0; i < 4; i++) {
        addBox(group, 0.15 - i * 0.015, 0.3, 0.07,
          (i % 2 ? 0.03 : -0.02), topY - 0.08 - i * 0.27, backZ - 0.095 - Math.sin(i * 0.9) * 0.045,
          i % 2 ? darkMat : mat);
      }
      break;
    }
    case "sidePartLong": {
      // Asymmetric side-swept fringe + sleek long back, one front strand
      addBox(group, w + 0.07, 0.12, d + 0.07, 0.02, topY + 0.02, -0.01, mat);
      addBox(group, w * 0.85, 0.09, 0.09, 0.05, topY - 0.05, frontZ + 0.02, mat);
      addBox(group, w * 0.4, 0.16, 0.09, w * 0.32, topY - 0.12, frontZ + 0.01, darkMat);
      addBackToCrown(w + 0.1, -0.22 - h * 0.85, 0.06, backZ - 0.01);
      addBox(group, 0.09, h * 1.35, 0.12, w * 0.5 + 0.03, -0.18, 0.0, mat);
      addBox(group, 0.08, h * 1.0, 0.1, -(w * 0.5 + 0.02), -0.05, -0.04, mat);
      break;
    }
    case "twinBraids": {
      addBox(group, w + 0.08, 0.12, d + 0.08, 0, topY + 0.02, -0.01, mat);
      addBox(group, w + 0.06, h * 0.7, 0.05, 0, 0.02, backZ - 0.005, darkMat);
      addBox(group, w * 0.7, 0.07, 0.08, 0, topY - 0.04, frontZ + 0.02, mat); // bangs
      // Two braided columns over the shoulders, alternating segment offsets
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          addBox(group, 0.11, 0.13, 0.11,
            side * (w * 0.5 + 0.04) + (i % 2 ? side * 0.022 : -side * 0.01),
            -0.02 - i * 0.125, frontZ - 0.06,
            i % 2 ? darkMat : mat);
        }
      }
      break;
    }
    default:
      return null;
  }

  return group;
}

/**
 * Small glam extras driven by config flags: earrings, hair bow, necklace.
 * Attached to headPivot (necklace hangs just below the chin).
 */
export function buildGlamExtras(config, headDims, debugPlaceholder = false) {
  if (debugPlaceholder) return null;
  const { w, h, d } = headDims;
  const group = new THREE.Group();
  group.name = "GlamExtras";
  let any = false;

  if (config.earrings) {
    const gold = createCachedSolidMaterial("#f4cc4d");
    for (const side of [-1, 1]) {
      addBox(group, 0.045, 0.045, 0.045, side * (w * 0.5 + 0.03), -0.02, 0.02, gold);
      addBox(group, 0.04, 0.1, 0.04, side * (w * 0.5 + 0.03), -0.1, 0.02, gold);
    }
    any = true;
  }
  if (config.bowColor) {
    const bowMat = createCachedSolidMaterial(config.bowColor);
    const bx = w * 0.34, by = h * 0.5 + 0.1, bz = d * 0.28;
    addBox(group, 0.13, 0.09, 0.05, bx - 0.08, by, bz, bowMat);
    addBox(group, 0.13, 0.09, 0.05, bx + 0.08, by, bz, bowMat);
    addBox(group, 0.06, 0.06, 0.06, bx, by, bz + 0.01, bowMat);
    any = true;
  }
  if (config.bandanaColor) {
    const scarf = createCachedSolidMaterial(config.bandanaColor);
    const trim = createCachedSolidMaterial(shadeHex(config.bandanaColor,-0.15));
    addBox(group,w+.12,h*.19,d+.12,0,h*.39,0,scarf);
    addBox(group,w+.14,.025,d+.13,0,h*.30,0,trim);
    addBox(group,.1,.15,.07,.09,-h*.01,-d*.55,scarf);
    any=true;
  }
  if (config.necklace) {
    const gold = createCachedSolidMaterial("#f4cc4d");
    addBox(group, 0.2, 0.035, 0.035, 0, -h * 0.5 - 0.07, d * 0.34, gold);
    addBox(group, 0.06, 0.08, 0.04, 0, -h * 0.5 - 0.14, d * 0.36, gold); // pendant
    any = true;
  }
  return any ? group : null;
}

/** Handbag hanging from a forearm pivot (handle + body + clasp). */
export function buildHandbag(color) {
  const group = new THREE.Group();
  group.name = "Handbag";
  const mat = createCachedSolidMaterial(color);
  const darkMat = createCachedSolidMaterial(shadeHex(color, -0.16, 0.2));
  const gold = createCachedSolidMaterial("#f4cc4d");
  addBox(group, 0.3, 0.26, 0.13, 0, -0.34, 0.02, mat);
  addBox(group, 0.32, 0.07, 0.15, 0, -0.23, 0.02, darkMat); // flap
  addBox(group, 0.07, 0.06, 0.04, 0, -0.26, 0.1, gold); // clasp
  addBox(group, 0.04, 0.2, 0.04, -0.11, -0.1, 0.02, darkMat); // handle posts
  addBox(group, 0.04, 0.2, 0.04, 0.11, -0.1, 0.02, darkMat);
  addBox(group, 0.26, 0.04, 0.04, 0, 0.0, 0.02, darkMat); // handle bar
  return group;
}

export function buildHatAccessory(hatStyle, hatColor, headDims, debugPlaceholder = false) {
  if (!hatStyle || hatStyle === "none") return null;

  const group = new THREE.Group();
  group.name = `Hat_${hatStyle}`;

  const hex = debugPlaceholder ? PLACEHOLDER_COLORS.hat : hatColor;
  const mat = createCachedSolidMaterial(hex);
  const trimMat = createCachedSolidMaterial(shadeHex(hex, -0.18, 0.25));
  const goldMat = createCachedSolidMaterial("#f4cc4d");

  const { w, h, d } = headDims;
  const topY = h * 0.5;
  const frontZ = d * 0.5;

  switch (hatStyle) {
    case "cap": {
      addBox(group, w + 0.08, 0.16, d + 0.08, 0, topY + 0.07, 0, mat);
      // Forward visor brim
      addBox(group, w + 0.06, 0.05, 0.22, 0, topY + 0.01, frontZ + 0.09, trimMat);
      break;
    }
    case "visor": {
      addBox(group, w + 0.09, 0.08, d + 0.09, 0, topY + 0.01, 0, mat);
      addBox(group, w + 0.06, 0.04, 0.20, 0, topY - 0.01, frontZ + 0.09, trimMat);
      break;
    }
    case "bucketHat": {
      // Classic rounded-blocky bucket hat (like Grenzo's heavy tourist NPC!)
      addBox(group, w + 0.08, 0.18, d + 0.08, 0, topY + 0.09, 0, mat);
      addBox(group, w + 0.26, 0.06, d + 0.26, 0, topY + 0.01, 0, trimMat);
      break;
    }
    case "sunHat": {
      // Wide coastal straw sun hat with ribbon band
      addBox(group, w + 0.06, 0.16, d + 0.06, 0, topY + 0.09, 0, mat);
      addBox(group, w + 0.09, 0.05, d + 0.09, 0, topY + 0.04, 0, trimMat);
      addBox(group, w + 0.44, 0.05, d + 0.44, 0, topY + 0.01, 0, mat);
      break;
    }
    case "beanie": {
      addBox(group, w + 0.09, 0.11, d + 0.09, 0, topY + 0.04, 0, trimMat);
      addBox(group, w + 0.03, 0.16, d + 0.03, 0, topY + 0.14, -0.02, mat);
      break;
    }
    case "fireHelmet": {
      const shieldMat = createCachedSolidMaterial("#482a28");
      const flapMat = createCachedSolidMaterial("#3c393c");
      const badgeMat = createCachedSolidMaterial("#f8e4a1");
      // Stepped crown and longer rear brim distinguish the helmet from a hard hat.
      addBox(group, w + 0.10, 0.15, d + 0.11, 0, topY + 0.086, -0.015, mat);
      addBox(group, w * 0.77, 0.078, d * 0.81, 0, topY + 0.183, -0.03, mat);
      addBox(group, w * 0.34, 0.025, d * 0.92, 0, topY + 0.222, -0.048, trimMat);
      addBox(group, w + 0.26, 0.047, d + 0.26, 0, topY + 0.003, -0.052, trimMat);
      addBox(group, w + 0.045, 0.15, 0.055, 0, topY - 0.078, -frontZ - 0.034, flapMat);
      addBox(group, w * 0.29, 0.132, 0.034, 0, topY + 0.079, frontZ + 0.052, shieldMat);
      addBox(group, w * 0.10, 0.056, 0.018, 0, topY + 0.086, frontZ + 0.075, badgeMat);
      break;
    }
    case "policeCap": {
      const navyMat = createCachedSolidMaterial(debugPlaceholder ? PLACEHOLDER_COLORS.hat : "#21314d");
      const visorMat = createCachedSolidMaterial("#181b22");
      addBox(group, w + 0.12, 0.13, d + 0.12, 0, topY + 0.11, -0.01, navyMat);
      addBox(group, w + 0.06, 0.08, d + 0.06, 0, topY + 0.04, 0, visorMat);
      addBox(group, w + 0.04, 0.04, 0.18, 0, topY + 0.01, frontZ + 0.08, visorMat);
      addBox(group, 0.09, 0.08, 0.04, 0, topY + 0.10, frontZ + 0.06, goldMat);
      break;
    }
    default:
      return null;
  }

  return group;
}

export function buildGlassesAccessory(glassesStyle, headDims, debugPlaceholder = false, oversized = false) {
  if (!glassesStyle || glassesStyle === "none") return null;

  const group = new THREE.Group();
  group.name = `Glasses_${glassesStyle}`;

  const frameMat = createCachedSolidMaterial(
    debugPlaceholder ? PLACEHOLDER_COLORS.glasses : "#181a22"
  );
  const lensMat = createCachedSolidMaterial(
    glassesStyle === "aviator" ? "#263b4d" : "#1c1f29"
  );
  const { w, h, d } = headDims;
  const eyeY = h * 0.02;
  const frontZ = d * 0.5 + 0.025;

  if (glassesStyle === "sunglasses") {
    // Bold retro shades bar across eyes
    if (oversized) {
      for (const side of [-1,1]) addBox(group,w*.50,.155,.05,side*w*.26,eyeY,frontZ,frameMat);
      addBox(group,w*.12,.035,.045,0,eyeY+.025,frontZ,frameMat);
    } else addBox(group, w * 0.86, 0.10, 0.04, 0, eyeY, frontZ, frameMat);
    // Side temples
    addBox(group, 0.03, 0.04, d * 0.58, -(w * 0.5 + 0.01), eyeY + 0.01, 0.02, frameMat);
    addBox(group, 0.03, 0.04, d * 0.58, w * 0.5 + 0.01, eyeY + 0.01, 0.02, frameMat);
  } else if (glassesStyle === "aviator") {
    const rimMat = createCachedSolidMaterial("#c8a858");
    addBox(group, w * 0.86, 0.03, 0.04, 0, eyeY + 0.05, frontZ, rimMat);
    addBox(group, 0.14, 0.11, 0.04, -0.09, eyeY - 0.01, frontZ, lensMat);
    addBox(group, 0.14, 0.11, 0.04, 0.09, eyeY - 0.01, frontZ, lensMat);
  } else if (glassesStyle === "round") {
    addBox(group, 0.12, 0.10, 0.04, -0.09, eyeY, frontZ, frameMat);
    addBox(group, 0.12, 0.10, 0.04, 0.09, eyeY, frontZ, frameMat);
    addBox(group, 0.06, 0.03, 0.04, 0, eyeY + 0.01, frontZ, frameMat);
  }

  return group;
}
