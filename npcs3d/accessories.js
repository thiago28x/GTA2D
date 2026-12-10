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
      addBox(group, w + 0.05, h * 0.66, 0.09, 0, 0.06, backZ - 0.02, darkMat);
      addBox(group, 0.06, h * 0.44, d * 0.60, -(w * 0.5 + 0.01), 0.07, -0.05, darkMat);
      addBox(group, 0.06, h * 0.44, d * 0.60, w * 0.5 + 0.01, 0.07, -0.05, darkMat);
      // Hanging tail behind head
      addBox(group, 0.14, 0.34, 0.13, 0, -0.06, backZ - 0.11, mat);
      break;
    }
    case "bob": {
      addBox(group, w + 0.08, 0.12, d + 0.08, 0, topY + 0.02, -0.01, mat);
      addBox(group, w + 0.10, h * 0.92, 0.11, 0, -0.02, backZ - 0.03, darkMat);
      addBox(group, 0.08, h * 0.86, d * 0.72, -(w * 0.5 + 0.02), -0.02, -0.05, mat);
      addBox(group, 0.08, h * 0.86, d * 0.72, w * 0.5 + 0.02, -0.02, -0.05, mat);
      break;
    }
    case "long": {
      addBox(group, w + 0.08, 0.12, d + 0.08, 0, topY + 0.02, -0.01, mat);
      addBox(group, w + 0.10, h * 1.48, 0.12, 0, -0.15, backZ - 0.04, darkMat);
      addBox(group, 0.08, h * 1.25, d * 0.64, -(w * 0.5 + 0.02), -0.10, -0.06, mat);
      addBox(group, 0.08, h * 1.25, d * 0.64, w * 0.5 + 0.02, -0.10, -0.06, mat);
      break;
    }
    default:
      return null;
  }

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

export function buildGlassesAccessory(glassesStyle, headDims, debugPlaceholder = false) {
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
    addBox(group, w * 0.86, 0.10, 0.04, 0, eyeY, frontZ, frameMat);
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
