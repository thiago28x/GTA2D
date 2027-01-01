import * as THREE from "three";
import {
  NPC_BODY_TYPES,
  PLACEHOLDER_COLORS,
} from "./archetypes.js";
import {
  buildGlamExtras,
  buildGlassesAccessory,
  buildHairAccessory,
  buildHandbag,
  buildHatAccessory,
} from "./accessories.js";
import { normalizeNpcConfig } from "./presets.js";
import { FASHION_DRESS_STYLES } from "./fashion-patterns.js";
import { createContouredBodice, hasContouredBodice, bodiceChestFraction } from "./fashion-fit.js";
import {
  TURNOUT_TAPE_CORE,
  createCachedSolidMaterial,
  getFishnetMaterial,
  getFashionFabricMaterial,
  getHeadMaterials,
  getLimbMaterial,
  getPrintedSleeve,
  getTorsoMaterials,
  shadeHex,
} from "./textures.js";

/**
 * Shared modular 3D pixel-art NPC builder.
 *
 * Local coordinate convention:
 * - Feet rest cleanly at y = 0.
 * - Character faces +Z (matching PlayerCar and TrafficRenderer forwardAxis = "z").
 * - Single unified rig works identically across all 3 body archetypes
 *   ("regular", "woman", "heavy").
 */

function makeBox(w, h, d, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Resolves the color of every anatomical slot from the clothing configuration,
 * mirroring Grenzo's slot-recoloring logic:
 *   - tank / shirtless => upper arm & forearm painted skin
 *   - tshirt / hawaiian / openShirt / striped / dress => upper arm painted shirt, forearm painted skin
 *   - longsleeve / jacket / police => upper arm & forearm painted shirt, hand painted skin
 *   - turnout coat => long sleeves + dark gloves; turnout pants => full legs with cuff bands
 *   - shorts / swim / skirt => upper leg painted bottom, lower leg painted skin (+ sock stripe)
 *   - pants => upper leg & lower leg painted bottom
 */
function resolveSlotColors(config, debugPlaceholder) {
  if (debugPlaceholder) {
    return {
      skin: PLACEHOLDER_COLORS.skin,
      upperArm: PLACEHOLDER_COLORS.upperArm,
      lowerArm: PLACEHOLDER_COLORS.lowerArm,
      hand: PLACEHOLDER_COLORS.lowerArm,
      pelvis: PLACEHOLDER_COLORS.upperLeg,
      upperLeg: PLACEHOLDER_COLORS.upperLeg,
      lowerLeg: PLACEHOLDER_COLORS.lowerLeg,
      sockBand: null,
      shoe: PLACEHOLDER_COLORS.shoe,
    };
  }

  const { skin, topStyle, topColor, bottomStyle, bottomColor, shoesColor } = config;

  const isBareUpperArm =
    topStyle === "tank" || topStyle === "shirtless" ||
    topStyle === "cropTop" || topStyle === "bikiniTop" || topStyle === "sundress" || topStyle === "clubCorset" || ["laceDress","halter","leopardDress","raveSuit","leatherVest"].includes(topStyle);
  const isLongSleeve = topStyle === "longsleeve" || topStyle === "jacket" ||
    topStyle === "police" || topStyle === "turnoutCoat";
  const isDress = topStyle === "dress" || topStyle === "sundress" || FASHION_DRESS_STYLES.includes(topStyle);

  const upperArm = isBareUpperArm ? skin : topColor;
  const lowerArm = isLongSleeve ? topColor : skin;
  const hand = topStyle === "turnoutCoat" ? "#363139" : skin;

  const effectiveBottomColor = isDress ? topColor : bottomColor;
  const isPants = (bottomStyle === "pants" || bottomStyle === "turnoutPants" || bottomStyle === "flareJeans") && !isDress;
  // Bikini bottom / skirts paint only the pelvis; thighs stay skin
  const upperLeg =
    bottomStyle === "bikiniBottom" || bottomStyle === "skirt" || bottomStyle === "miniSkirt" || bottomStyle === "sarong"
      ? skin
      : effectiveBottomColor;
  const lowerLeg = isPants ? effectiveBottomColor : skin;
  const sockBand =
    !isPants && (bottomStyle === "shorts" || bottomStyle === "skirt") ? "#eceae2" : null;

  return {
    skin,
    upperArm,
    lowerArm,
    hand,
    pelvis: effectiveBottomColor,
    upperLeg,
    lowerLeg,
    sockBand,
    shoe: shoesColor,
  };
}

export const NPC_WORLD_SCALE = 0.74;

export function buildNpc(configOrId = {}, options = {}) {
  const config = normalizeNpcConfig(configOrId);
  const debugPlaceholder = Boolean(options.debugPlaceholder);
  const scale = Number.isFinite(options.scale) ? options.scale : NPC_WORLD_SCALE;
  const arch = NPC_BODY_TYPES[config.body] || NPC_BODY_TYPES.regular;
  const slots = resolveSlotColors(config, debugPlaceholder);

  const root = new THREE.Group();
  root.name = `NPC_${config.id || config.body}`;
  root.scale.setScalar(scale);

  // Body pivot sits at hip height so the whole character can bob, lean, or fall downed cleanly
  const legTotalH = arch.leg.upperH + arch.leg.lowerH + arch.leg.shoeH;
  const hipY = legTotalH;

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, hipY, 0);
  root.add(bodyPivot);

  // Materials
  const fashionFabric = !debugPlaceholder && (FASHION_DRESS_STYLES.includes(config.topStyle) ? config.topStyle : config.bottomStyle === "sarong" ? "sarong" : null);
  const pelvisMat = fashionFabric ? getFashionFabricMaterial(fashionFabric, slots.pelvis, config.patternColor) : getLimbMaterial(slots.pelvis);
  const torsoMats = getTorsoMaterials(config, debugPlaceholder);
  const headMats = getHeadMaterials(config, debugPlaceholder);
  const skinMat = createCachedSolidMaterial(slots.skin);
  const upperArmMat = (!debugPlaceholder && getPrintedSleeve(config)) || getLimbMaterial(slots.upperArm);
  const sleeveTape = !debugPlaceholder && config.topStyle === "turnoutCoat" ? config.patternColor : null;
  const legTape = !debugPlaceholder && config.bottomStyle === "turnoutPants" &&
    config.topStyle !== "dress" && config.topStyle !== "sundress" ? config.patternColor : null;
  const lowerArmMat = getLimbMaterial(slots.lowerArm, { bandHex: sleeveTape, bandCoreHex: TURNOUT_TAPE_CORE });
  const handMat = createCachedSolidMaterial(slots.hand);
  const fishnet = !debugPlaceholder && config.stockings === "fishnet" &&
    (config.bottomStyle === "miniSkirt" || config.bottomStyle === "skirt") ? getFishnetMaterial(slots.skin) : null;
  const upperLegMat = fishnet || getLimbMaterial(slots.upperLeg);
  const tallBoot = !debugPlaceholder && ["tallBoots","thighHighBoots"].includes(config.shoesStyle);
  const lowerLegMat = tallBoot ? getLimbMaterial(slots.shoe) : fishnet || getLimbMaterial(slots.lowerLeg, {
    bandHex: legTape || slots.sockBand,
    bandCoreHex: legTape ? TURNOUT_TAPE_CORE : null,
    bandAtBottom: true,
  });
  const shoeMat = getLimbMaterial(slots.shoe, {
    bandHex: debugPlaceholder ? null : shadeHex(slots.shoe, -0.22, 0.2),
    bandAtBottom: true,
  });

  // 1) Pelvis / Waist block
  const pelvisMesh = makeBox(arch.pelvis.w, arch.pelvis.h, arch.pelvis.d, pelvisMat);
  pelvisMesh.userData.part = "bottom";
  pelvisMesh.position.set(0, arch.pelvis.h * 0.5, 0);
  bodyPivot.add(pelvisMesh);

  // Optional flared skirt/dress overlay block for skirt or dress styles
  const useSkirt =
    config.bottomStyle === "skirt" || config.bottomStyle === "miniSkirt" || config.bottomStyle === "sarong" ||
    config.topStyle === "dress" || config.topStyle === "sundress" || FASHION_DRESS_STYLES.includes(config.topStyle);
  const seatSkirt=useSkirt&&options.articulated?new THREE.Group():null;
  if(seatSkirt){seatSkirt.position.y=arch.pelvis.h*.61;bodyPivot.add(seatSkirt);}
  if (useSkirt) {
    const skirtH = arch.skirt.h *
      (config.bottomStyle === "miniSkirt" ? 0.62 : config.topStyle === "sundress" ? 1.18 : 1.0);
    const flare = config.bottomStyle === "miniSkirt" ? 1.12 : 1.0;
    const skirtGeo = new THREE.CylinderGeometry(
      arch.skirt.topW * 0.52,
      arch.skirt.bottomW * 0.54 * flare,
      skirtH,
      4
    );
    skirtGeo.rotateY(Math.PI * 0.25);
    skirtGeo.scale(1.0, 1.0, arch.skirt.d / arch.skirt.bottomW);
    const skirtMesh = new THREE.Mesh(skirtGeo, pelvisMat);
    if (config.bottomStyle === "sarong") {
      const knot = makeBox(.095,.075,.065,pelvisMat);
      knot.position.set(arch.pelvis.w*.42,arch.pelvis.h-.04,arch.skirt.d*.45); knot.rotation.z=-.35;
      bodyPivot.add(knot);
      const tail = makeBox(.11,skirtH*.9,.04,pelvisMat);
      tail.position.set(arch.pelvis.w*.42,arch.pelvis.h-skirtH*.58,arch.skirt.d*.47); tail.rotation.z=.21;
      if(seatSkirt){tail.position.y-=seatSkirt.position.y;seatSkirt.add(tail);}
      else bodyPivot.add(tail);
    }
    skirtMesh.userData.part = "bottom";
    skirtMesh.position.set(0, arch.pelvis.h - skirtH * 0.5 + 0.02, 0);
    skirtMesh.castShadow = true;
    skirtMesh.receiveShadow = true;
    if(seatSkirt){skirtMesh.position.y-=seatSkirt.position.y;seatSkirt.add(skirtMesh);}
    else bodyPivot.add(skirtMesh);
  }

  // 2) Torso (glam archetype splits chest / narrow waist for the small-waist read)
  const torsoY = arch.pelvis.h + arch.torso.h * 0.5 - 0.01;
  if (arch.waistW) {
    const chestH = arch.torso.h * 0.6;
    const waistH = arch.torso.h * 0.44;
    const chestMesh = makeBox(arch.torso.w, chestH, arch.torso.d, torsoMats);
    if (hasContouredBodice(config)) {
      chestMesh.geometry.dispose();
      chestMesh.geometry = createContouredBodice(arch.torso.w,chestH,arch.torso.d);
      chestMesh.name = "ContouredBodice";
    }
    chestMesh.userData.part = "top";
    chestMesh.position.set(0, arch.pelvis.h + arch.torso.h - chestH * 0.5 - 0.01, 0);
    bodyPivot.add(chestMesh);
    const bareWaist = config.topStyle === "cropTop" || config.topStyle === "bikiniTop" ||
      config.topStyle === "shirtless" || config.topStyle === "halter";
    const waistMat = FASHION_DRESS_STYLES.includes(config.topStyle) && fashionFabric ? pelvisMat : bareWaist
      ? skinMat
      : createCachedSolidMaterial(debugPlaceholder ? PLACEHOLDER_COLORS.torsoBase : config.topColor);
    const waistMesh = makeBox(arch.waistW, waistH, arch.torso.d * 0.9, waistMat);
    waistMesh.userData.part = "top";
    waistMesh.position.set(0, arch.pelvis.h + waistH * 0.5 - 0.02, 0);
    bodyPivot.add(waistMesh);
  } else {
    const torsoMesh = makeBox(arch.torso.w, arch.torso.h, arch.torso.d, torsoMats);
    if (hasContouredBodice(config)) {
      torsoMesh.geometry.dispose();
      torsoMesh.geometry = createContouredBodice(arch.torso.w,arch.torso.h,arch.torso.d,bodiceChestFraction(config));
      torsoMesh.name = "ContouredBodice";
    }
    torsoMesh.userData.part = "top";
    torsoMesh.position.set(0, torsoY, 0);
    bodyPivot.add(torsoMesh);
  }

  // 3) Neck + Head Pivot + Modular Accessories
  const shoulderTopY = arch.pelvis.h + arch.torso.h - 0.01;
  const neckMesh = makeBox(arch.head.w * 0.42, arch.neckH + 0.04, arch.head.d * 0.42, skinMat);
  neckMesh.userData.part = "skin";
  neckMesh.position.set(0, shoulderTopY + arch.neckH * 0.5, 0);
  bodyPivot.add(neckMesh);
  if (config.choker && !debugPlaceholder) {
    const collar = makeBox(arch.head.w * .46,.033,arch.head.d*.46,createCachedSolidMaterial("#17131d"));
    collar.position.copy(neckMesh.position); collar.name="Choker"; bodyPivot.add(collar);
    const stud=makeBox(.036,.028,.02,createCachedSolidMaterial("#b7acbc"));
    stud.position.copy(collar.position); stud.position.z=arch.head.d*.24; bodyPivot.add(stud);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, shoulderTopY + arch.neckH + arch.head.h * 0.5, 0);
  bodyPivot.add(headPivot);

  const headMesh = makeBox(arch.head.w, arch.head.h, arch.head.d, headMats);
  headMesh.userData.part = "skin";
  headPivot.add(headMesh);

  // Attach Hair (skip bulky top hair conflict only slightly if needed; keep ponytail/long/bob visible under hats!)
  const hairGroup = buildHairAccessory(config.hair, config.hairColor, arch.head, debugPlaceholder);
  if (hairGroup) {
    // Slightly tuck hair height if wearing a hat so hat sits cleanly over hair
    if (config.hat && config.hat !== "none" && config.hair === "spiky") {
      hairGroup.scale.set(0.95, 0.72, 0.95);
    }
    if (config.bigHair) hairGroup.scale.set(1.24,1.10,1.13);
    headPivot.add(hairGroup);
  }

  const hatGroup = buildHatAccessory(config.hat, config.hatColor, arch.head, debugPlaceholder);
  if (hatGroup) headPivot.add(hatGroup);

  const glassesGroup = buildGlassesAccessory(config.glasses, arch.head, debugPlaceholder, config.oversizedGlasses);
  if (glassesGroup) headPivot.add(glassesGroup);

  const glamExtras = buildGlamExtras(config, arch.head, debugPlaceholder);
  if (glamExtras) headPivot.add(glamExtras);
  // Tap targets for character customization (setup screen raycast).
  for (const group of [hairGroup, hatGroup, glassesGroup, glamExtras]) {
    group?.traverse((o) => { o.userData.part = "hair"; });
  }

  // Optional joints keep the existing street/vehicle hierarchy intact.
  function hinge(pivot, name, y, children) {
    const joint = new THREE.Group();
    joint.name = name;
    joint.position.y = y;
    for (const child of children) {
      child.position.y -= y;
      joint.add(child);
    }
    pivot.add(joint);
    return joint;
  }

  // 4) Arms (Left = +X, Right = -X; pivot at shoulder joint)
  const armPivotY = shoulderTopY - 0.06;
  const armOffsetX = arch.torso.w * 0.5 + arch.arm.w * 0.5 - 0.01 + arch.arm.gapX;

  function buildArm(sideSign) {
    const pivot = new THREE.Group();
    pivot.position.set(sideSign * armOffsetX, armPivotY, 0);
    pivot.rotation.order = "YXZ";

    // Upper arm (sleeve slot)
    const upper = makeBox(arch.arm.w, arch.arm.upperH, arch.arm.d, upperArmMat);
    upper.userData.part = "top";
    upper.position.set(0, -arch.arm.upperH * 0.5 + 0.03, 0);
    pivot.add(upper);

    // Forearm (lower sleeve or skin slot)
    const lower = makeBox(arch.arm.w * 0.92, arch.arm.lowerH, arch.arm.d * 0.92, lowerArmMat);
    lower.userData.part = "skin";
    lower.position.set(0, -(arch.arm.upperH + arch.arm.lowerH * 0.5) + 0.04, 0);
    pivot.add(lower);

    // Hand block at tip (skin, or dark gloves for turnout gear)
    const handY = -(arch.arm.upperH + arch.arm.lowerH + arch.arm.handH * 0.35) + 0.04;
    const hand = makeBox(arch.arm.w * 0.84, arch.arm.handH, arch.arm.d * 0.84, handMat);
    hand.userData.part = "skin";
    hand.position.set(0, handY, 0);
    pivot.add(hand);

    // Weapon / held-item mount: oriented so +Z points forward when arm raises to rotation.x = -PI/2
    const handMount = new THREE.Group();
    handMount.name = sideSign > 0 ? "LeftHandMount" : "RightHandMount";
    handMount.position.set(0, handY, 0.02);
    handMount.rotation.x = Math.PI * 0.5;
    pivot.add(handMount);

    bodyPivot.add(pivot);
    const elbow = options.articulated
      ? hinge(pivot, "Elbow", -arch.arm.upperH + .04, [lower,hand,handMount]) : null;
    // Retain an exact palm anchor even when the visible hand and forearm
    // are atlas-batched into one mesh. An exposed mesh would split the batch.
    const palm=elbow?new THREE.Object3D():null;
    if(palm){
      palm.position.copy(hand.position);
      palm.userData.size=hand.geometry.parameters;
      elbow.add(palm);
    }
    return { pivot, palm, handMount, elbow };
  }

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);
  const leftArmPivot = leftArm.pivot;
  const rightArmPivot = rightArm.pivot;
  const leftHandMount = leftArm.handMount;
  const rightHandMount = rightArm.handMount;

  if (config.handbagColor && !debugPlaceholder) {
    const bag = buildHandbag(config.handbagColor);
    bag.position.set(0.04, -(arch.arm.upperH + arch.arm.lowerH) + 0.06, 0.03);
    leftArmPivot.add(bag);
  }

  // 5) Legs (pivot at hip joint; downward from y = 0 in bodyPivot space)
  function buildLeg(sideSign) {
    const pivot = new THREE.Group();
    pivot.position.set(sideSign * arch.leg.offsetX, 0.02, 0);

    // Upper leg (shorts / pants slot); cuteShorts = short hem + bare thigh
    if (config.bottomStyle === "cuteShorts") {
      const hem = makeBox(arch.leg.w * 1.04, arch.leg.upperH * 0.52, arch.leg.d * 1.04, upperLegMat);
      hem.userData.part = "bottom";
      hem.position.set(0, -arch.leg.upperH * 0.26, 0);
      pivot.add(hem);
      const thigh = makeBox(arch.leg.w * 0.94, arch.leg.upperH * 0.52, arch.leg.d * 0.94, skinMat);
      thigh.userData.part = "skin";
      thigh.position.set(0, -arch.leg.upperH * 0.74, 0);
      pivot.add(thigh);
    } else {
      const upper = makeBox(arch.leg.w, arch.leg.upperH, arch.leg.d, upperLegMat);
      upper.userData.part = "bottom";
      upper.position.set(0, -arch.leg.upperH * 0.5, 0);
      pivot.add(upper);
    }

    if (config.shoesStyle === "thighHighBoots") {
      const cuff=makeBox(arch.leg.w*1.03,arch.leg.upperH*.58,arch.leg.d*1.03,shoeMat);
      cuff.name="ThighBoot"; cuff.position.y=-arch.leg.upperH*.71; pivot.add(cuff);
    }
    const firstCalf = pivot.children.length;
    // Lower leg (calf / pants / sock stripe slot)
    const lower = makeBox(arch.leg.w * 0.92, arch.leg.lowerH, arch.leg.d * 0.92, lowerLegMat);
    if (config.bottomStyle === "flareJeans") {
      lower.geometry.dispose();
      const geo = new THREE.CylinderGeometry(arch.leg.w*.64,arch.leg.w*.88,arch.leg.lowerH,4);
      geo.rotateY(Math.PI/4); geo.scale(1,1,arch.leg.d/arch.leg.w); lower.geometry=geo; lower.name="FlaredDenim";
    }
    lower.userData.part = "bottom";
    lower.position.set(0, -(arch.leg.upperH + arch.leg.lowerH * 0.5) + 0.01, 0);
    pivot.add(lower);
    if (config.legWarmers) {
      const warmMat = debugPlaceholder ? shoeMat : getLimbMaterial(config.patternColor,{bandHex:"#fc76b7"});
      for (let i=0;i<3;i++) {
        const puff=makeBox(arch.leg.w*(1.13+i*.036),arch.leg.lowerH*.36,arch.leg.d*(1.13+i*.036),warmMat);
        puff.position.y=-arch.leg.upperH-arch.leg.lowerH*(.19+i*.30); puff.name="LegWarmer"; pivot.add(puff);
      }
    }

    // Shoe (extends slightly forward along +Z so facing direction reads clearly!)
    const shoeBaseY = -(arch.leg.upperH + arch.leg.lowerH + arch.leg.shoeH) + 0.02;
    if (["platformSandals","wedges"].includes(config.shoesStyle)) {
      const {w,d,shoeD,shoeH}=arch.leg;
      const toeZ=(shoeD-d)*.5;
      const wedge=config.shoesStyle==="wedges";
      const sole=makeBox(w*1.06,shoeH*.54,shoeD,shoeMat);
      sole.position.set(0,shoeBaseY+shoeH*.27,toeZ); sole.name="SandalsSole"; pivot.add(sole);
      const heel=makeBox(w,shoeH*.35,shoeD*(wedge ? .58 : .91),shoeMat);
      heel.position.set(0,shoeBaseY+shoeH*.68,wedge?-d*.12:toeZ); pivot.add(heel);
      const foot=makeBox(w*.91,shoeH*.36,shoeD*.88,skinMat);
      foot.position.set(0,shoeBaseY+shoeH*.85,toeZ); pivot.add(foot);
      const strap=makeBox(w*1.03,shoeH*.31,shoeD*.26,shoeMat);
      strap.position.set(0,shoeBaseY+shoeH*.96,toeZ+shoeD*.18); pivot.add(strap);
    } else if (["platformBoots","tallBoots","thighHighBoots"].includes(config.shoesStyle)) {
      const { w, d, shoeD, shoeH } = arch.leg;
      const toeZ = (shoeD - d) * 0.5;
      const soleMat = debugPlaceholder ? shoeMat : createCachedSolidMaterial("#161421");
      const buckleMat = debugPlaceholder ? shoeMat : createCachedSolidMaterial(config.patternColor);
      // These four pieces move together on the calf when the knee bends.
      const parts = [
        [makeBox(w * 1.10, shoeH * 0.44, shoeD * 1.03, soleMat), shoeH * 0.22, toeZ],
        [makeBox(w * 1.04, shoeH * 0.60, shoeD, shoeMat), shoeH * 0.73, toeZ],
        [makeBox(w, shoeH * 1.04, d * 1.03, shoeMat), shoeH * 1.39, 0],
        [makeBox(w * 0.28, shoeH * 0.18, 0.015, buckleMat), shoeH * 1.50, d * 0.52],
      ];
      for (const [piece, y, z] of parts) {
        piece.userData.part = "shoes";
        piece.position.set(0, shoeBaseY + y, z);
        pivot.add(piece);
      }
    } else if (config.shoesStyle === "heels") {
      // Raised sole on a slim heel post at the back
      const sole = makeBox(arch.leg.w * 0.92, arch.leg.shoeH * 0.5, arch.leg.shoeD, shoeMat);
      sole.position.set(0, shoeBaseY + arch.leg.shoeH * 0.75, (arch.leg.shoeD - arch.leg.d) * 0.5);
      sole.rotation.x = 0.16;
      pivot.add(sole);
      const heel = makeBox(arch.leg.w * 0.5, arch.leg.shoeH * 0.72, 0.05, shoeMat);
      heel.position.set(0, shoeBaseY + arch.leg.shoeH * 0.36, -arch.leg.d * 0.32);
      pivot.add(heel);
    } else {
      const shoe = makeBox(arch.leg.w * 0.98, arch.leg.shoeH, arch.leg.shoeD, shoeMat);
      shoe.position.set(
        0,
        shoeBaseY + arch.leg.shoeH * 0.5,
        (arch.leg.shoeD - arch.leg.d) * 0.5
      );
      pivot.add(shoe);
    }

    if (options.articulated) {
      hinge(pivot, "Knee", -arch.leg.upperH + .01, pivot.children.slice(firstCalf));
    }
    bodyPivot.add(pivot);
    return pivot;
  }

  const leftLegPivot = buildLeg(1);
  const rightLegPivot = buildLeg(-1);

  const parts = {
    bodyPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftHandMount,
    rightHandMount,
    leftPalm:leftArm.palm, rightPalm:rightArm.palm,
    leftLegPivot,
    rightLegPivot,
    hipY,seatSkirt,seatFrame:{active:false},
    seatRig:{depth:arch.leg.d,heelDepth:arch.leg.d*(config.legWarmers?.58:.51)},
    leftElbow:leftArm.elbow, rightElbow:rightArm.elbow,
    leftKnee:leftLegPivot.getObjectByName("Knee"), rightKnee:rightLegPivot.getObjectByName("Knee"),
  };

  function clampVal(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  /**
   * Layers weapon-holding, aiming, recoil, reload, melee swing, and vehicle drive-by
   * animations cleanly on top of any locomotion or seated pose.
   */
  function applyWeaponPoseOverlay(w, state, phase) {
    if (!w || !w.holdStyle) return;
    if (
      state === "downed" ||
      state === "eject" ||
      state === "eject_getup" ||
      state === "swim" ||
      state === "swim_idle"
    ) {
      return;
    }

    const style = w.holdStyle;
    const aimActive = Boolean(w.aimActive);
    const recoil = clampVal(Number(w.recoil) || 0, 0, 1.5);
    const swing = clampVal(Number(w.swingPhase) || 0, 0, 1);
    const swingAlt = w.swingAlt < 0 ? -1 : 1;
    const reload = clampVal(Number(w.reloadProgress) || 0, 0, 1);
    const pump = clampVal(Number(w.pumpPhase) || 0, 0, 1);
    const isMoving = state === "walk" || state === "run" || state === "dodge";
    const sway = isMoving ? Math.sin(phase * (state === "run" ? 1.65 : 1.0)) * 0.06 : Math.sin(phase * 2.0) * 0.015;

    // ── Vehicle Drive-By (Bikes, ATVs, Scooters, Bicycles, Jet Skis, Open Cars) ──
    if (w.driveBy && state.startsWith("sit_")) {
      const rawYaw = Number.isFinite(w.aimYaw) ? w.aimYaw : 0;
      // Keep left hand firmly on the handlebar / steering wheel; right arm aims & fires!
      const clampedArmYaw = clampVal(rawYaw, -1.75, 1.45);
      const torsoTwist = clampVal(rawYaw * 0.32, -0.48, 0.48);
      const headTurn = clampVal(rawYaw - torsoTwist, -1.05, 1.05);

      bodyPivot.rotation.y += torsoTwist;
      headPivot.rotation.y = headTurn;

      if (reload > 0) {
        const dip = Math.sin(reload * Math.PI);
        rightArmPivot.rotation.set(-0.72 + dip * 0.35, 0.38 * dip, 0.25 * dip);
      } else {
        // Right arm aims out toward target; slight forward-level pitch compensating for rider torso lean
        const armPitch = -1.52 - bodyPivot.rotation.x * 0.65 - recoil * 0.36;
        const armRoll = clampedArmYaw < -0.35 ? -0.22 : clampedArmYaw > 0.35 ? 0.24 : 0;
        rightArmPivot.rotation.set(armPitch, clampedArmYaw - torsoTwist * 0.65, armRoll);
      }
      return;
    }

    // ── On-Foot Unarmed (Fists) ──
    if (style === "unarmed") {
      if (swing > 0) {
        const snap = Math.sin(swing * Math.PI);
        const jab = Math.sin(Math.min(1, swing * 1.4) * Math.PI);
        bodyPivot.rotation.y += swingAlt * snap * 0.36;
        headPivot.rotation.y -= swingAlt * snap * 0.24;
        if (swingAlt > 0) {
          rightArmPivot.rotation.set(-1.55 * jab - 0.25, 0.18 * jab, -0.06);
          leftArmPivot.rotation.set(-1.15, -0.22, 0.14);
        } else {
          leftArmPivot.rotation.set(-1.55 * jab - 0.25, -0.18 * jab, 0.06);
          rightArmPivot.rotation.set(-1.15, 0.22, -0.14);
        }
      } else if (aimActive) {
        rightArmPivot.rotation.set(-1.05 + sway, 0.22, -0.12);
        leftArmPivot.rotation.set(-1.15 - sway, -0.24, 0.14);
      }
      return;
    }

    // ── Combat Knife ──
    if (style === "knife") {
      if (swing > 0) {
        // Crisp diagonal slash across front
        const wind = swing < 0.25 ? swing / 0.25 : 1;
        const slash = swing < 0.25 ? 0 : Math.min(1, (swing - 0.25) / 0.45);
        const recov = swing > 0.7 ? (swing - 0.7) / 0.3 : 0;
        const easeSlash = slash * (2 - slash);
        const yawAngle = (-0.75 * wind + 1.65 * easeSlash) * swingAlt * (1 - recov * 0.85);
        const pitchAngle = -1.25 - 0.35 * Math.sin(slash * Math.PI);
        bodyPivot.rotation.y += yawAngle * 0.35;
        headPivot.rotation.y -= yawAngle * 0.22;
        rightArmPivot.rotation.set(pitchAngle, yawAngle, -0.35 * swingAlt);
        leftArmPivot.rotation.set(-0.75, -0.18, 0.22);
      } else {
        rightArmPivot.rotation.set(aimActive ? -1.05 + sway : -0.68 + sway, 0.14, -0.14);
        if (aimActive) {
          leftArmPivot.rotation.set(-0.65 - sway * 0.5, -0.12, 0.18);
        }
      }
      return;
    }

    // ── Baseball Bat ──
    if (style === "bat") {
      if (swing > 0) {
        // Classic heavy GTA bat wind-up -> full horizontal power swing -> follow-through
        let yawAngle;
        let pitchAngle;
        let rollAngle;
        if (swing < 0.24) {
          const t = swing / 0.24;
          yawAngle = -0.35 - t * 0.85;
          pitchAngle = -1.95 + t * 0.35;
          rollAngle = -0.35 - t * 0.35;
        } else if (swing < 0.64) {
          const t = (swing - 0.24) / 0.40;
          const ease = t * t * (3 - 2 * t);
          yawAngle = -1.20 + ease * 2.35;
          pitchAngle = -1.60 + Math.sin(ease * Math.PI) * 0.32;
          rollAngle = -0.70 + ease * 1.35;
        } else {
          const t = (swing - 0.64) / 0.36;
          yawAngle = 1.15 * (1 - t) - 0.35 * t;
          pitchAngle = -1.60 - t * 0.35;
          rollAngle = 0.65 * (1 - t) - 0.32 * t;
        }
        bodyPivot.rotation.y += clampVal(yawAngle * 0.42, -0.55, 0.62);
        headPivot.rotation.y -= clampVal(yawAngle * 0.28, -0.38, 0.42);
        rightArmPivot.rotation.set(pitchAngle, yawAngle, rollAngle);
        leftArmPivot.rotation.set(pitchAngle * 0.85, yawAngle * 0.6 - 0.35, rollAngle * 0.4);
      } else if (state === "run") {
        // Lowered slightly when sprinting
        rightArmPivot.rotation.set(-1.05 + sway * 1.4, -0.18, -0.26);
      } else {
        // Cocked up over right shoulder (classic bat carry)
        rightArmPivot.rotation.set(-1.98 + sway, -0.30, -0.34);
        if (aimActive) {
          leftArmPivot.rotation.set(-0.92, -0.22, 0.18);
          bodyPivot.rotation.y += 0.16;
          headPivot.rotation.y -= 0.14;
        }
      }
      return;
    }

    // ── Pistol / Revolver ──
    if (style === "pistol") {
      if (reload > 0) {
        const lift = Math.sin(reload * Math.PI);
        rightArmPivot.rotation.set(-1.12, 0.38, 0.42);
        leftArmPivot.rotation.set(-0.55 - lift * 0.78, -0.45 * lift, -0.15);
        bodyPivot.rotation.y += 0.10;
        return;
      }
      if (aimActive) {
        bodyPivot.rotation.y += 0.14;
        headPivot.rotation.y -= 0.12;
        rightArmPivot.rotation.set(-1.52 - recoil * 0.38 + sway * 0.35, 0.08, 0.04);
        leftArmPivot.rotation.set(-1.42 - recoil * 0.26 + sway * 0.35, -0.42, -0.18);
      } else {
        rightArmPivot.rotation.set(-0.68 + sway, 0.06, -0.06);
      }
      return;
    }

    // ── Micro SMG ──
    if (style === "smg") {
      if (reload > 0) {
        const lift = Math.sin(reload * Math.PI);
        rightArmPivot.rotation.set(-1.08, 0.42, 0.38);
        leftArmPivot.rotation.set(-0.50 - lift * 0.82, -0.48 * lift, -0.18);
        return;
      }
      if (aimActive) {
        bodyPivot.rotation.y += 0.16;
        headPivot.rotation.y -= 0.14;
        const jitter = recoil * 0.28;
        rightArmPivot.rotation.set(-1.46 - jitter + sway * 0.35, 0.10, 0.02);
        leftArmPivot.rotation.set(-1.32 - jitter * 0.7 + sway * 0.35, -0.38, -0.16);
      } else {
        rightArmPivot.rotation.set(-0.82 + sway, 0.14, -0.06);
      }
      return;
    }

    // ── Long Guns: Pump Shotgun, Assault Rifle, Sniper Rifle ──
    if (style === "rifle") {
      if (reload > 0) {
        const lift = Math.sin(reload * Math.PI);
        bodyPivot.rotation.y += 0.18;
        rightArmPivot.rotation.set(-1.02, 0.44, 0.28);
        leftArmPivot.rotation.set(-0.62 - lift * 0.68, -0.56, -0.22);
        return;
      }
      if (aimActive) {
        bodyPivot.rotation.y += 0.22;
        headPivot.rotation.y -= 0.20;
        headPivot.rotation.x += 0.06;
        const pumpOffset = pump > 0 ? Math.sin(pump * Math.PI) * 0.28 : 0;
        rightArmPivot.rotation.set(-1.48 - recoil * 0.34 + sway * 0.25, 0.12, 0.02);
        leftArmPivot.rotation.set(-1.38 - recoil * 0.24 + pumpOffset + sway * 0.25, -0.54, -0.22);
      } else {
        // Two-handed low-ready carry across chest
        rightArmPivot.rotation.set(-0.86 + sway * 0.65, 0.34, -0.06);
        leftArmPivot.rotation.set(-1.06 + sway * 0.65, -0.58, -0.18);
      }
      return;
    }

    // ── Heavy Shoulder-Mounted: Rocket Launcher (RPG) ──
    if (style === "heavy") {
      if (reload > 0) {
        const lift = Math.sin(reload * Math.PI);
        bodyPivot.rotation.y += 0.16;
        rightArmPivot.rotation.set(-0.98, 0.32, 0.18);
        leftArmPivot.rotation.set(-1.15 - lift * 0.45, -0.52, -0.22);
        return;
      }
      bodyPivot.rotation.y += 0.20;
      bodyPivot.rotation.x -= 0.07 + recoil * 0.14;
      headPivot.rotation.y -= 0.18;
      rightArmPivot.rotation.set(-1.62 - recoil * 0.40 + sway * 0.25, 0.06, -0.04);
      leftArmPivot.rotation.set(-1.50 - recoil * 0.30 + sway * 0.25, -0.48, -0.20);
    }
  }

  /**
   * Unified procedural animation controller across all 4 body archetypes.
   * Supports: "idle" | "walk" | "run" | "dodge" | "panic" | "downed" | "swim" | "swim_idle"
   *           | "sit_jetski" | "sit_jetski_idle" | "sit_quad" | "sit_quad_idle"
   *           | "sit_scooter" | "sit_scooter_idle" | "sit_bicycle" | "sit_bicycle_idle"
   *           | "sit_motorcycle" | "sit_motorcycle_idle" | "sit_sportbike" | "sit_sportbike_idle"
   *           | "sit_speedboat" | "sit_speedboat_idle"
   */
  function setBasePose(state = "walk", phase = 0, opts = {}) {
    // Reset base transforms
    if(parts.seatFrame.active){
      parts.seatFrame.active=false;
      if(seatSkirt)seatSkirt.rotation.x=0;
      parts.seatDrape?.(0,0,0);
    }
    bodyPivot.position.set(0, hipY, 0);
    bodyPivot.rotation.set(0, 0, 0);
    headPivot.rotation.set(0, 0, 0);
    leftArmPivot.rotation.set(0, 0, 0);
    rightArmPivot.rotation.set(0, 0, 0);
    leftHandMount.rotation.set(Math.PI/2,0,0);
    rightHandMount.rotation.set(Math.PI/2,0,0);
    leftLegPivot.rotation.set(0, 0, 0);
    rightLegPivot.rotation.set(0, 0, 0);
    if (parts.leftKnee) {
      parts.leftKnee.rotation.x = parts.rightKnee.rotation.x = 0;
      parts.leftElbow.rotation.x = parts.rightElbow.rotation.x = 0;
    }

    if (state === "fish") {
      const reel = Math.sin(phase * 2.6);
      rightArmPivot.rotation.set(-1.38 + 0.05 * reel, 0.08, -0.15);
      leftArmPivot.rotation.set(-1.19 - 0.09 * reel, -0.45, 0.18);
      headPivot.rotation.x = 0.09;
      headPivot.rotation.y = 0.07 * reel;
      return;
    }

    if (state === "idle") {
      const breath = Math.sin(phase * 2.2);
      bodyPivot.position.y = hipY + breath * 0.014;
      leftArmPivot.rotation.z = 0.06 + breath * 0.025;
      rightArmPivot.rotation.z = -(0.06 + breath * 0.025);
      headPivot.rotation.y = Math.sin(phase * 0.85) * 0.14;
      return;
    }

    if (state === "walk") {
      const s = Math.sin(phase);
      const bob = Math.abs(Math.cos(phase)) * 0.045;
      bodyPivot.position.y = hipY + bob;
      bodyPivot.rotation.z = s * 0.035;
      leftLegPivot.rotation.x = s * 0.62;
      rightLegPivot.rotation.x = -s * 0.62;
      leftArmPivot.rotation.x = -s * 0.52;
      rightArmPivot.rotation.x = s * 0.52;
      leftArmPivot.rotation.z = 0.07;
      rightArmPivot.rotation.z = -0.07;
      headPivot.rotation.y = -s * 0.06;
      return;
    }

    if (state === "run" || state === "dodge") {
      const s = Math.sin(phase * 1.65);
      const bob = Math.abs(Math.cos(phase * 1.65)) * 0.085;
      bodyPivot.position.y = hipY + bob;
      bodyPivot.rotation.x = 0.18; // Forward sprint lean
      bodyPivot.rotation.z = s * 0.06;
      leftLegPivot.rotation.x = s * 0.96;
      rightLegPivot.rotation.x = -s * 0.96;
      leftArmPivot.rotation.x = -s * 0.95;
      rightArmPivot.rotation.x = s * 0.95;
      leftArmPivot.rotation.z = 0.14;
      rightArmPivot.rotation.z = -0.14;
      headPivot.rotation.x = -0.14;
      return;
    }

    if (state === "beckon") {
      // Flirty "come here" wave with the free right arm while the purse rests on the left.
      const sway = Math.sin(phase * 1.4);
      const wave = Math.sin(phase * 3.8);
      bodyPivot.position.y = hipY + Math.abs(sway) * 0.018;
      bodyPivot.rotation.x = 0.05;
      bodyPivot.rotation.z = sway * 0.055;
      leftArmPivot.rotation.z = 0.14 + sway * 0.02;
      leftArmPivot.rotation.x = -0.14;
      rightArmPivot.rotation.x = -2.05 + wave * 0.24;
      rightArmPivot.rotation.z = -(0.28 + Math.cos(phase * 3.8) * 0.16);
      headPivot.rotation.z = sway * 0.08;
      headPivot.rotation.y = Math.sin(phase * 1.2) * 0.12;
      return;
    }

    if (state === "reject") {
      // Dismissive "keep moving" palm-out wave-off and head shake.
      const wave = Math.sin(phase * 4.2);
      const shake = Math.sin(phase * 4.0);
      bodyPivot.position.y = hipY;
      bodyPivot.rotation.x = -0.05;
      bodyPivot.rotation.z = -0.03;
      leftArmPivot.rotation.z = 0.16;
      leftArmPivot.rotation.x = -0.12;
      rightArmPivot.rotation.x = -1.28;
      rightArmPivot.rotation.z = -(0.34 + wave * 0.28);
      headPivot.rotation.y = shake * 0.34;
      headPivot.rotation.x = -0.04;
      return;
    }

    if (state === "panic") {
      // Arms raised high & waving in surrender/panic (iconic GTA / Grenzo pose)
      const wave = Math.sin(phase * 2.6);
      bodyPivot.position.y = hipY + Math.abs(wave) * 0.05;
      bodyPivot.rotation.z = wave * 0.06;
      leftArmPivot.rotation.x = -Math.PI * 0.88 + wave * 0.16;
      rightArmPivot.rotation.x = -Math.PI * 0.88 - wave * 0.16;
      leftArmPivot.rotation.z = 0.28 + wave * 0.12;
      rightArmPivot.rotation.z = -(0.28 - wave * 0.12);
      leftLegPivot.rotation.x = wave * 0.35;
      rightLegPivot.rotation.x = -wave * 0.35;
      headPivot.rotation.y = wave * 0.22;
      return;
    }

    if (state === "downed") {
      // Lying flat on the pavement
      bodyPivot.position.set(0, arch.torso.d * 0.52, -0.35);
      bodyPivot.rotation.x = -Math.PI * 0.5;
      leftArmPivot.rotation.z = 0.52;
      rightArmPivot.rotation.z = -0.44;
      leftLegPivot.rotation.z = 0.16;
      rightLegPivot.rotation.z = -0.12;
      headPivot.rotation.z = 0.22;
      return;
    }

    if (state === "eject") {
      // Airborne ragdoll-ish flail: arms thrown up/back, legs kicking.
      const f = Number.isFinite(opts.flail) ? opts.flail : 1;
      const s = Math.sin(phase);
      bodyPivot.position.y = hipY;
      leftArmPivot.rotation.x = -Math.PI * 0.8 + s * 0.35 * f;
      rightArmPivot.rotation.x = -Math.PI * 0.8 - s * 0.35 * f;
      leftArmPivot.rotation.z = 0.5 + s * 0.2 * f;
      rightArmPivot.rotation.z = -(0.5 - s * 0.2 * f);
      leftLegPivot.rotation.x = 0.5 + s * 0.45 * f;
      rightLegPivot.rotation.x = -0.1 - s * 0.45 * f;
      headPivot.rotation.x = -0.3;
      return;
    }

    if (state === "eject_getup") {
      // Quick push-up / lunge recovery from ground to standing (phase = 0..1).
      const g = Math.max(0, Math.min(1, phase));
      const inv = 1 - g;
      const push = Math.sin(g * Math.PI);
      const side = Number.isFinite(opts.side) ? opts.side : 1;

      // Crouch low at start and rise smoothly to standing height
      bodyPivot.position.y = hipY - inv * 0.26;
      bodyPivot.rotation.x = inv * 0.38;
      bodyPivot.rotation.z = push * 0.14 * side;

      // One arm plants/pushes off the ground, the other balances, then both relax to sides
      leftArmPivot.rotation.x = -inv * 1.15 - push * 0.25;
      rightArmPivot.rotation.x = -inv * 0.75 + push * 0.2;
      leftArmPivot.rotation.z = 0.28 * inv + 0.06;
      rightArmPivot.rotation.z = -(0.28 * inv + 0.06);

      // Lunge/plant legs: one knee tucked forward, back leg pushing off
      leftLegPivot.rotation.x = -inv * 0.85 * side;
      rightLegPivot.rotation.x = inv * 0.55 * side;
      headPivot.rotation.x = -inv * 0.28;
      headPivot.rotation.y = push * 0.2 * side;
      return;
    }

    if (state === "water_panic") {
      const strength = clampVal(opts.strength ?? 1, 0, 1);
      const beat = Math.sin(phase * 1.6) * strength;
      bodyPivot.rotation.z = beat * .12;
      leftArmPivot.rotation.set(-1.76 - beat * .90, 0, .50 + beat * .15);
      rightArmPivot.rotation.set(-1.76 + beat * .90, 0, -.50 + beat * .15);
      leftLegPivot.rotation.x = beat * .48;
      rightLegPivot.rotation.x = -beat * .48;
      headPivot.rotation.x = -.16 - Math.abs(beat) * .12;
      headPivot.rotation.y = beat * .14;
      return;
    }

    if (state === "falling") {
      const kick = Math.sin(phase), reach = Math.cos(phase * 1.3);
      bodyPivot.rotation.set(0.32 + kick * 0.09, 0, reach * 0.14);
      headPivot.rotation.x = 0.24;
      leftArmPivot.rotation.set(-0.42 + kick * 0.32, 0, 2.05 + reach * 0.42);
      rightArmPivot.rotation.set(-0.42 - kick * 0.32, 0, -2.05 + reach * 0.42);
      leftLegPivot.rotation.set(-0.22 + kick * 0.52, 0, 0.32);
      rightLegPivot.rotation.set(-0.22 - kick * 0.52, 0, -0.32);
      if (parts.leftKnee) {
        parts.leftKnee.rotation.x = 0.56 - kick * 0.32;
        parts.rightKnee.rotation.x = 0.56 + kick * 0.32;
      }
      return;
    }

    if (state === "swim_idle") {
      const bob = Math.sin(phase * 1.4) * 0.045;
      bodyPivot.position.y = hipY + bob;
      leftArmPivot.rotation.z = 0.45 + Math.sin(phase * 2.2) * 0.25;
      rightArmPivot.rotation.z = -(0.45 + Math.cos(phase * 2.2) * 0.25);
      leftArmPivot.rotation.x = -0.35 + Math.cos(phase * 2.2) * 0.2;
      rightArmPivot.rotation.x = -0.35 - Math.sin(phase * 2.2) * 0.2;
      leftLegPivot.rotation.x = Math.sin(phase * 2.4) * 0.32;
      rightLegPivot.rotation.x = -Math.sin(phase * 2.4) * 0.32;
      headPivot.rotation.y = Math.sin(phase * 0.8) * 0.14;
      return;
    }

    if (state === "swim") {
      const s = Math.sin(phase * 1.5);
      const c = Math.cos(phase * 1.5);
      bodyPivot.position.y = hipY + 0.34 + Math.abs(c) * 0.04;
      bodyPivot.rotation.x = 0.92;
      bodyPivot.rotation.z = s * 0.14;
      leftArmPivot.rotation.x = -phase * 1.5;
      rightArmPivot.rotation.x = -phase * 1.5 + Math.PI;
      leftArmPivot.rotation.z = 0.22;
      rightArmPivot.rotation.z = -0.22;
      leftLegPivot.rotation.x = Math.sin(phase * 3.0) * 0.42;
      rightLegPivot.rotation.x = -Math.sin(phase * 3.0) * 0.42;
      headPivot.rotation.x = -0.68;
      return;
    }

    if (state === "sit_jetski" || state === "sit_jetski_idle") {
      const isIdle = state === "sit_jetski_idle";
      const steer = Number.isFinite(opts.steer) ? opts.steer : 0;
      const breath = Math.sin(phase * (isIdle ? 2.0 : 3.2));
      const sway = Math.sin(phase * 1.1);

      // Lower pelvis onto the jet ski saddle and lean forward toward the handlebars
      bodyPivot.position.set(0, 0.05 + breath * (isIdle ? 0.014 : 0.016), 0);
      bodyPivot.rotation.x = (isIdle ? 0.20 : 0.28) + breath * 0.015;
      bodyPivot.rotation.z = isIdle ? sway * 0.025 : -steer * 0.14 + sway * 0.02;

      // Legs straddling wide outside the saddle into the footwells
      leftLegPivot.rotation.x = -0.42;
      rightLegPivot.rotation.x = -0.42;
      leftLegPivot.rotation.z = 0.56;
      rightLegPivot.rotation.z = -0.56;

      // Arms reaching forward to grip the handlebars
      const armReach = isIdle ? -1.12 : -1.18;
      leftArmPivot.rotation.x = armReach + breath * 0.02 + steer * 0.08;
      rightArmPivot.rotation.x = armReach + breath * 0.02 - steer * 0.08;
      leftArmPivot.rotation.z = 0.14;
      rightArmPivot.rotation.z = -0.14;

      // Keep head level and looking ahead (or subtly scanning when idle)
      headPivot.rotation.x = isIdle ? -0.16 : -0.22;
      headPivot.rotation.y = isIdle ? Math.sin(phase * 0.75) * 0.16 : steer * 0.18;
      return;
    }

    if (state === "sit_quad" || state === "sit_quad_idle") {
      const isIdle = state === "sit_quad_idle";
      const steer = Number.isFinite(opts.steer) ? opts.steer : 0;
      const breath = Math.sin(phase * (isIdle ? 2.0 : 3.2));
      const sway = Math.sin(phase * 1.1);

      // Seated on the ATV saddle, leaning forward to the handlebars
      bodyPivot.position.set(0, 0.05 + breath * (isIdle ? 0.014 : 0.016), 0);
      bodyPivot.rotation.x = (isIdle ? 0.22 : 0.28) + breath * 0.014;
      bodyPivot.rotation.z = isIdle ? sway * 0.022 : -steer * 0.14 + sway * 0.02;

      // Wide straddle clearing the ATV bodywork cleanly onto the side footboards
      leftLegPivot.rotation.x = -0.32;
      rightLegPivot.rotation.x = -0.32;
      leftLegPivot.rotation.z = 0.66;
      rightLegPivot.rotation.z = -0.66;

      // Hands squarely on the quad handlebar grips
      const armReach = isIdle ? -1.02 : -1.06;
      leftArmPivot.rotation.x = armReach + breath * 0.02 + steer * 0.08;
      rightArmPivot.rotation.x = armReach + breath * 0.02 - steer * 0.08;
      leftArmPivot.rotation.z = 0.12;
      rightArmPivot.rotation.z = -0.12;

      headPivot.rotation.x = isIdle ? -0.18 : -0.24;
      headPivot.rotation.y = isIdle ? Math.sin(phase * 0.75) * 0.16 : steer * 0.18;
      return;
    }

    if (state === "sit_scooter" || state === "sit_scooter_idle") {
      const isIdle = state === "sit_scooter_idle";
      const steer = Number.isFinite(opts.steer) ? opts.steer : 0;
      const breath = Math.sin(phase * (isIdle ? 2.0 : 3.0));
      const sway = Math.sin(phase * 1.0);

      // Upright step-through scooter posture
      bodyPivot.position.set(0, 0.04 + breath * (isIdle ? 0.012 : 0.014), 0);
      bodyPivot.rotation.x = (isIdle ? 0.06 : 0.12) + breath * 0.012;
      bodyPivot.rotation.z = isIdle ? sway * 0.02 : -steer * 0.12 + sway * 0.015;

      // Legs together resting forward on the step-through floorboard
      leftLegPivot.rotation.x = -0.76;
      rightLegPivot.rotation.x = -0.76;
      leftLegPivot.rotation.z = 0.05;
      rightLegPivot.rotation.z = -0.05;

      // Hands gripping scooter handlebars
      const armReach = isIdle ? -1.10 : -1.16;
      leftArmPivot.rotation.x = armReach + breath * 0.02 + steer * 0.09;
      rightArmPivot.rotation.x = armReach + breath * 0.02 - steer * 0.09;
      leftArmPivot.rotation.z = 0.08;
      rightArmPivot.rotation.z = -0.08;

      headPivot.rotation.x = -0.06;
      headPivot.rotation.y = isIdle ? Math.sin(phase * 0.75) * 0.18 : steer * 0.16;
      return;
    }

    if (state === "sit_bicycle" || state === "sit_bicycle_idle") {
      const isIdle = state === "sit_bicycle_idle";
      const steer = Number.isFinite(opts.steer) ? opts.steer : 0;
      const breath = Math.sin(phase * (isIdle ? 2.0 : 3.2));
      const sway = Math.sin(phase * 1.1);

      // Forward-leaning cycling posture
      bodyPivot.position.set(0, 0.04 + breath * (isIdle ? 0.012 : 0.016), 0);
      bodyPivot.rotation.x = (isIdle ? 0.24 : 0.34) + breath * 0.015;
      bodyPivot.rotation.z = isIdle ? sway * 0.02 : -steer * 0.14 + Math.sin(phase * 1.6) * 0.035;

      // Animated pedaling when moving, relaxed foot balance when idle
      if (isIdle) {
        leftLegPivot.rotation.x = -0.25;
        rightLegPivot.rotation.x = -0.62;
        leftLegPivot.rotation.z = 0.22;
        rightLegPivot.rotation.z = -0.14;
      } else {
        const pedal = Math.sin(phase * 1.6);
        leftLegPivot.rotation.x = -0.45 + pedal * 0.42;
        rightLegPivot.rotation.x = -0.45 - pedal * 0.42;
        leftLegPivot.rotation.z = 0.14;
        rightLegPivot.rotation.z = -0.14;
      }

      // Hands reaching forward to bicycle grips
      const armReach = isIdle ? -1.16 : -1.24;
      leftArmPivot.rotation.x = armReach + breath * 0.015 + steer * 0.08;
      rightArmPivot.rotation.x = armReach + breath * 0.015 - steer * 0.08;
      leftArmPivot.rotation.z = 0.08;
      rightArmPivot.rotation.z = -0.08;

      headPivot.rotation.x = isIdle ? -0.20 : -0.28;
      headPivot.rotation.y = isIdle ? Math.sin(phase * 0.75) * 0.16 : steer * 0.18;
      return;
    }

    if (state === "sit_motorcycle" || state === "sit_motorcycle_idle") {
      const isIdle = state === "sit_motorcycle_idle";
      const steer = Number.isFinite(opts.steer) ? opts.steer : 0;
      const breath = Math.sin(phase * (isIdle ? 2.0 : 3.2));
      const sway = Math.sin(phase * 1.0);

      // Upright / cruiser / dirt-bike straddle
      bodyPivot.position.set(0, 0.05 + breath * (isIdle ? 0.013 : 0.015), 0);
      bodyPivot.rotation.x = (isIdle ? 0.12 : 0.20) + breath * 0.014;
      bodyPivot.rotation.z = isIdle ? sway * 0.02 : -steer * 0.16 + sway * 0.015;

      leftLegPivot.rotation.x = -0.58;
      rightLegPivot.rotation.x = -0.58;
      leftLegPivot.rotation.z = 0.34;
      rightLegPivot.rotation.z = -0.34;

      const armReach = isIdle ? -1.18 : -1.24;
      leftArmPivot.rotation.x = armReach + breath * 0.02 + steer * 0.08;
      rightArmPivot.rotation.x = armReach + breath * 0.02 - steer * 0.08;
      leftArmPivot.rotation.z = 0.16;
      rightArmPivot.rotation.z = -0.16;

      headPivot.rotation.x = isIdle ? -0.10 : -0.16;
      headPivot.rotation.y = isIdle ? Math.sin(phase * 0.75) * 0.16 : steer * 0.18;
      return;
    }

    if (state === "sit_sportbike" || state === "sit_sportbike_idle") {
      const isIdle = state === "sit_sportbike_idle";
      const steer = Number.isFinite(opts.steer) ? opts.steer : 0;
      const breath = Math.sin(phase * (isIdle ? 2.0 : 3.4));
      const sway = Math.sin(phase * 1.0);

      // Forward sportbike tuck over tank
      bodyPivot.position.set(0, 0.05 + breath * (isIdle ? 0.012 : 0.014), 0);
      bodyPivot.rotation.x = (isIdle ? 0.32 : 0.46) + breath * 0.014;
      bodyPivot.rotation.z = isIdle ? sway * 0.018 : -steer * 0.20;

      leftLegPivot.rotation.x = -0.45;
      rightLegPivot.rotation.x = -0.45;
      leftLegPivot.rotation.z = 0.32;
      rightLegPivot.rotation.z = -0.32;

      const armReach = isIdle ? -1.28 : -1.36;
      leftArmPivot.rotation.x = armReach + breath * 0.015 + steer * 0.07;
      rightArmPivot.rotation.x = armReach + breath * 0.015 - steer * 0.07;
      leftArmPivot.rotation.z = 0.08;
      rightArmPivot.rotation.z = -0.08;

      headPivot.rotation.x = isIdle ? -0.26 : -0.38;
      headPivot.rotation.y = isIdle ? Math.sin(phase * 0.75) * 0.14 : steer * 0.18;
      return;
    }

    if (state === "sit_companion") {
      const t=opts.boarding ?? 1;
      bodyPivot.position.y=hipY+(.03-hipY)*t;
      bodyPivot.rotation.x=-.04*t;
      leftLegPivot.rotation.x=rightLegPivot.rotation.x=-1.48*t;
      if (parts.leftKnee) parts.leftKnee.rotation.x=parts.rightKnee.rotation.x=1.42*t;
      leftArmPivot.rotation.x=rightArmPivot.rotation.x=-.31*t;
      if (parts.leftElbow) parts.leftElbow.rotation.x=parts.rightElbow.rotation.x=-.96*t;
      headPivot.rotation.y=Math.sin(phase*.75)*.13*t;
      return;
    }

    if (state === "sit_speedboat" || state === "sit_speedboat_idle") {
      const isIdle = state === "sit_speedboat_idle";
      const steer = Number.isFinite(opts.steer) ? opts.steer : 0;
      const breath = Math.sin(phase * (isIdle ? 2.0 : 2.8));
      const sway = Math.sin(phase * 0.95);

      // Seated in the bucket seat with a relaxed, slightly reclined posture
      bodyPivot.position.set(0, 0.04 + breath * (isIdle ? 0.012 : 0.014), 0);
      bodyPivot.rotation.x = -0.08 + breath * 0.012;
      bodyPivot.rotation.z = isIdle ? sway * 0.02 : -steer * 0.08 + sway * 0.015;

      // Legs bent forward into the cockpit footwell
      leftLegPivot.rotation.x = -1.38;
      rightLegPivot.rotation.x = -1.38;
      leftLegPivot.rotation.z = 0.06;
      rightLegPivot.rotation.z = -0.06;

      // Hands gripping the steering wheel
      leftArmPivot.rotation.x = -1.10 + breath * 0.02 + steer * 0.10;
      rightArmPivot.rotation.x = -1.10 + breath * 0.02 - steer * 0.10;
      leftArmPivot.rotation.z = -0.06;
      rightArmPivot.rotation.z = 0.06;

      // Level head gaze
      headPivot.rotation.x = 0.06;
      headPivot.rotation.y = isIdle ? Math.sin(phase * 0.7) * 0.18 : steer * 0.16;
    }
  }

  function setPose(state = "walk", phase = 0, opts = {}) {
    setBasePose(state, phase, opts);
    if (opts?.tandemPassenger) {
      // Keep the saddle and lean of the vehicle pose, with arms around the driver.
      leftArmPivot.rotation.set(-1.02,0,.21);
      rightArmPivot.rotation.set(-1.02,0,-.21);
      if (parts.leftElbow) parts.leftElbow.rotation.x = parts.rightElbow.rotation.x = -.36;
    }
    if (opts && opts.weapon) {
      applyWeaponPoseOverlay(opts.weapon, state, phase);
    }
  }

  function setWalkPhase(t) {
    setPose("walk", t);
  }

  function dispose() {
    // Only dispose per-instance geometries (materials & textures are shared in cache)
    root.traverse((obj) => {
      if (obj.isMesh && obj.geometry) {
        obj.geometry.dispose();
      }
    });
  }

  return {
    group: root,
    meta: {
      id: config.id,
      name: config.name,
      body: config.body,
      height: arch.totalHeight * scale,
    },
    config,
    parts,
    setPose,
    setWalkPhase,
    dispose,
  };
}
