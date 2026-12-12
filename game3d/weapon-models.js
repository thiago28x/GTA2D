import * as THREE from "three";

/**
 * Procedural low-poly / stylized 3D mesh builders for every weapon in the game.
 *
 * Coordinate convention (matches npcs3d rightHandMount local space):
 * - Origin (0, 0, 0) is the center of the character's right hand grip.
 * - +Z points forward along the barrel (or blade/swing direction).
 * - +Y points upward.
 * - +X points to the character's left.
 *
 * Built in unscaled NPC rig units (NPC root scales by NPC_WORLD_SCALE = 0.74).
 */

const materialCache = new Map();

function getMat(hex, { roughness = 0.55, metalness = 0.25, emissive = 0x000000, emissiveIntensity = 0 } = {}) {
  const key = `${hex}_${roughness}_${metalness}_${emissive}_${emissiveIntensity}`;
  let mat = materialCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
      flatShading: true,
    });
    materialCache.set(key, mat);
  }
  return mat;
}

const MATS = {
  gunmetalDark: () => getMat(0x232830, { roughness: 0.42, metalness: 0.65 }),
  gunmetalMid: () => getMat(0x3b424d, { roughness: 0.4, metalness: 0.62 }),
  steelBright: () => getMat(0xc5cdd8, { roughness: 0.24, metalness: 0.85 }),
  steelBlade: () => getMat(0xdce5f0, { roughness: 0.18, metalness: 0.9 }),
  chrome: () => getMat(0xe2e8f0, { roughness: 0.15, metalness: 0.92 }),
  polymerBlack: () => getMat(0x181b20, { roughness: 0.78, metalness: 0.08 }),
  gripTape: () => getMat(0x1c1e24, { roughness: 0.88, metalness: 0.05 }),
  woodWarm: () => getMat(0x8c562c, { roughness: 0.72, metalness: 0.04 }),
  woodAsh: () => getMat(0xd6aa70, { roughness: 0.68, metalness: 0.04 }),
  woodMahogany: () => getMat(0x69341d, { roughness: 0.65, metalness: 0.05 }),
  oliveDrab: () => getMat(0x45523b, { roughness: 0.72, metalness: 0.15 }),
  brass: () => getMat(0xc89e48, { roughness: 0.32, metalness: 0.75 }),
  scopeLens: () => getMat(0x2d8cff, { roughness: 0.15, metalness: 0.3, emissive: 0x0b2a52, emissiveIntensity: 0.5 }),
  accentRed: () => getMat(0xc4372d, { roughness: 0.55, metalness: 0.1 }),
  warheadGreen: () => getMat(0x36472c, { roughness: 0.6, metalness: 0.25 }),
};

function addBox(parent, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCyl(parent, rTop, rBot, len, segs, mat, x = 0, y = 0, z = 0, rx = Math.PI / 2, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, segs), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildKnife(root) {
  // Handle centered in hand
  addBox(root, 0.042, 0.055, 0.15, MATS.polymerBlack(), 0, 0, -0.01);
  // Pommel cap
  addBox(root, 0.048, 0.06, 0.025, MATS.gunmetalMid(), 0, 0, -0.095);
  // Brass crossguard
  addBox(root, 0.055, 0.11, 0.026, MATS.brass(), 0, 0.008, 0.075);
  // Main tactical blade extending along +Z
  addBox(root, 0.016, 0.062, 0.22, MATS.steelBlade(), 0, 0.008, 0.195);
  // Spine bevel
  addBox(root, 0.02, 0.022, 0.20, MATS.gunmetalMid(), 0, 0.032, 0.185);
  // Pointed tip
  const tipGeo = new THREE.ConeGeometry(0.034, 0.09, 4);
  tipGeo.scale(0.32, 1, 1);
  const tip = new THREE.Mesh(tipGeo, MATS.steelBlade());
  tip.rotation.x = Math.PI / 2;
  tip.position.set(0, 0.008, 0.35);
  tip.castShadow = true;
  root.add(tip);

  return new THREE.Vector3(0, 0.01, 0.39);
}

function buildBat(root) {
  // Bat extends mostly along +Y (vertical/angled up when held, sweeps smoothly on swing)
  // Pommel knob below hand
  addCyl(root, 0.032, 0.028, 0.03, 8, MATS.gripTape(), 0, -0.09, 0, 0, 0, 0);
  // Taped grip handle
  addCyl(root, 0.026, 0.022, 0.24, 8, MATS.gripTape(), 0, 0.04, 0, 0, 0, 0);
  // Tapered wooden mid-shaft
  addCyl(root, 0.044, 0.026, 0.26, 8, MATS.woodAsh(), 0, 0.29, 0, 0, 0, 0);
  // Red team stripe ring
  addCyl(root, 0.046, 0.044, 0.04, 8, MATS.accentRed(), 0, 0.43, 0, 0, 0, 0);
  // Thick ash barrel
  addCyl(root, 0.052, 0.046, 0.34, 8, MATS.woodAsh(), 0, 0.62, 0, 0, 0, 0);
  // Rounded end cap
  addCyl(root, 0.034, 0.052, 0.04, 8, MATS.woodWarm(), 0, 0.81, 0, 0, 0, 0);

  return new THREE.Vector3(0, 0.82, 0);
}

function buildPistol(root) {
  // Polymer grip tilted slightly back
  addBox(root, 0.052, 0.145, 0.072, MATS.polymerBlack(), 0, -0.02, -0.01, -0.22, 0, 0);
  // Trigger guard
  addBox(root, 0.024, 0.042, 0.07, MATS.polymerBlack(), 0, 0.035, 0.055);
  // Lower frame
  addBox(root, 0.054, 0.04, 0.25, MATS.gunmetalMid(), 0, 0.068, 0.09);
  // Upper slide
  addBox(root, 0.058, 0.056, 0.275, MATS.gunmetalDark(), 0, 0.106, 0.095);
  // Ejection port highlight
  addBox(root, 0.06, 0.024, 0.065, MATS.steelBright(), 0, 0.114, 0.085);
  // Front & rear iron sights
  addBox(root, 0.016, 0.018, 0.02, MATS.steelBright(), 0, 0.14, 0.215);
  addBox(root, 0.044, 0.016, 0.018, MATS.gunmetalDark(), 0, 0.14, -0.025);
  // Barrel tip
  addCyl(root, 0.016, 0.016, 0.04, 6, MATS.steelBright(), 0, 0.104, 0.245);

  return new THREE.Vector3(0, 0.105, 0.27);
}

function buildRevolver(root) {
  // Contoured mahogany grip
  addBox(root, 0.052, 0.155, 0.075, MATS.woodMahogany(), 0, -0.025, -0.02, -0.28, 0, 0);
  // Chrome frame & backstrap
  addBox(root, 0.054, 0.088, 0.16, MATS.chrome(), 0, 0.082, 0.055);
  // Fluted cylinder
  addCyl(root, 0.046, 0.046, 0.095, 6, MATS.steelBright(), 0, 0.095, 0.08);
  // Trigger guard
  addBox(root, 0.024, 0.04, 0.068, MATS.chrome(), 0, 0.028, 0.055);
  // Hammer spur
  addBox(root, 0.022, 0.036, 0.032, MATS.gunmetalDark(), 0, 0.125, -0.02, -0.4, 0, 0);
  // Long heavy magnum barrel + underlug
  addBox(root, 0.038, 0.052, 0.25, MATS.chrome(), 0, 0.115, 0.245);
  addBox(root, 0.026, 0.022, 0.22, MATS.steelBright(), 0, 0.082, 0.23);
  // Front sight ramp
  addBox(root, 0.014, 0.024, 0.034, MATS.accentRed(), 0, 0.148, 0.35);

  return new THREE.Vector3(0, 0.118, 0.38);
}

function buildSmg(root) {
  // Grip + extended stick magazine protruding below
  addBox(root, 0.056, 0.15, 0.078, MATS.polymerBlack(), 0, -0.02, 0.0, -0.1, 0, 0);
  addBox(root, 0.04, 0.20, 0.055, MATS.gunmetalDark(), 0, -0.16, 0.015, -0.06, 0, 0);
  // Boxy Uzi/MAC-style receiver
  addBox(root, 0.074, 0.105, 0.31, MATS.gunmetalDark(), 0, 0.095, 0.075);
  // Top charging knob & sights
  addBox(root, 0.026, 0.024, 0.045, MATS.steelBright(), 0, 0.158, 0.06);
  addBox(root, 0.022, 0.022, 0.022, MATS.gunmetalMid(), 0, 0.155, 0.205);
  // Folded wire stock along rear
  addBox(root, 0.02, 0.02, 0.18, MATS.gunmetalMid(), 0.044, 0.09, -0.02);
  addBox(root, 0.07, 0.08, 0.02, MATS.gunmetalMid(), 0, 0.09, -0.09);
  // Short shrouded barrel + compensator
  addCyl(root, 0.024, 0.024, 0.14, 8, MATS.gunmetalMid(), 0, 0.10, 0.28);
  addCyl(root, 0.028, 0.028, 0.04, 8, MATS.steelBright(), 0, 0.10, 0.35);

  return new THREE.Vector3(0, 0.10, 0.38);
}

function buildShotgun(root) {
  // Walnut shoulder stock extending back
  addBox(root, 0.06, 0.115, 0.28, MATS.woodWarm(), 0, 0.015, -0.21, 0.14, 0, 0);
  // Angled grip wrist
  addBox(root, 0.054, 0.085, 0.12, MATS.woodWarm(), 0, 0.015, -0.02, -0.35, 0, 0);
  // Steel receiver
  addBox(root, 0.068, 0.098, 0.24, MATS.gunmetalDark(), 0, 0.085, 0.11);
  // Side ejection port
  addBox(root, 0.072, 0.034, 0.085, MATS.steelBright(), 0, 0.098, 0.12);
  // Long top barrel
  addCyl(root, 0.024, 0.026, 0.50, 8, MATS.gunmetalDark(), 0, 0.115, 0.46);
  // Under-barrel magazine tube
  addCyl(root, 0.02, 0.02, 0.40, 8, MATS.gunmetalMid(), 0, 0.072, 0.41);
  // Ribbed pump forend
  addBox(root, 0.068, 0.068, 0.18, MATS.woodWarm(), 0, 0.072, 0.38);
  // Brass front bead sight
  addBox(root, 0.016, 0.018, 0.018, MATS.brass(), 0, 0.142, 0.69);

  return new THREE.Vector3(0, 0.115, 0.72);
}

function buildRifle(root) {
  // Tactical / AK-inspired stock
  addBox(root, 0.056, 0.11, 0.26, MATS.woodWarm(), 0, 0.055, -0.20, 0.06, 0, 0);
  // Pistol grip
  addBox(root, 0.048, 0.145, 0.068, MATS.polymerBlack(), 0, -0.02, -0.01, -0.24, 0, 0);
  // Receiver body
  addBox(root, 0.068, 0.105, 0.28, MATS.gunmetalDark(), 0, 0.092, 0.10);
  // Top rail / dust cover
  addBox(root, 0.056, 0.024, 0.24, MATS.gunmetalMid(), 0, 0.15, 0.09);
  // Curved 30-round magazine (two angled segments for classic banana silhouette)
  addBox(root, 0.042, 0.14, 0.072, MATS.gunmetalMid(), 0, -0.02, 0.17, 0.18, 0, 0);
  addBox(root, 0.04, 0.11, 0.068, MATS.gunmetalDark(), 0, -0.125, 0.20, 0.38, 0, 0);
  // Handguard
  addBox(root, 0.064, 0.078, 0.22, MATS.woodWarm(), 0, 0.095, 0.34);
  // Gas tube + barrel
  addCyl(root, 0.016, 0.016, 0.20, 6, MATS.gunmetalMid(), 0, 0.125, 0.42);
  addCyl(root, 0.019, 0.021, 0.30, 8, MATS.gunmetalDark(), 0, 0.098, 0.56);
  // Front sight post + muzzle brake
  addBox(root, 0.018, 0.05, 0.024, MATS.gunmetalDark(), 0, 0.135, 0.63);
  addCyl(root, 0.026, 0.022, 0.055, 6, MATS.steelBright(), 0, 0.098, 0.71);

  return new THREE.Vector3(0, 0.098, 0.75);
}

function buildSniper(root) {
  // Precision olive stock with cheek rest
  addBox(root, 0.058, 0.12, 0.32, MATS.oliveDrab(), 0, 0.045, -0.22, 0.04, 0, 0);
  addBox(root, 0.062, 0.04, 0.12, MATS.polymerBlack(), 0, 0.115, -0.21);
  // Grip
  addBox(root, 0.048, 0.14, 0.068, MATS.polymerBlack(), 0, -0.02, -0.01, -0.22, 0, 0);
  // Chassis & receiver
  addBox(root, 0.068, 0.095, 0.44, MATS.oliveDrab(), 0, 0.088, 0.18);
  addBox(root, 0.058, 0.048, 0.26, MATS.gunmetalDark(), 0, 0.135, 0.11);
  // Bolt handle sticking out right side (-X)
  addBox(root, 0.055, 0.018, 0.018, MATS.steelBright(), -0.05, 0.13, 0.04);
  // Box magazine
  addBox(root, 0.044, 0.10, 0.085, MATS.gunmetalDark(), 0, 0.01, 0.15);
  // Elevated telescopic scope + rings + lenses
  addBox(root, 0.024, 0.045, 0.024, MATS.gunmetalMid(), 0, 0.175, 0.07);
  addBox(root, 0.024, 0.045, 0.024, MATS.gunmetalMid(), 0, 0.175, 0.21);
  addCyl(root, 0.032, 0.028, 0.30, 8, MATS.polymerBlack(), 0, 0.21, 0.14);
  addCyl(root, 0.038, 0.032, 0.06, 8, MATS.gunmetalDark(), 0, 0.21, 0.30);
  addCyl(root, 0.03, 0.03, 0.012, 8, MATS.scopeLens(), 0, 0.21, 0.33);
  // Long fluted barrel + heavy compensator
  addCyl(root, 0.018, 0.024, 0.52, 8, MATS.gunmetalDark(), 0, 0.115, 0.62);
  addBox(root, 0.042, 0.036, 0.08, MATS.gunmetalMid(), 0, 0.115, 0.89);
  // Folded bipod legs under forend
  addCyl(root, 0.011, 0.011, 0.18, 6, MATS.gunmetalMid(), 0.034, 0.048, 0.44);
  addCyl(root, 0.011, 0.011, 0.18, 6, MATS.gunmetalMid(), -0.034, 0.048, 0.44);

  return new THREE.Vector3(0, 0.115, 0.94);
}

function buildRpg(root) {
  // Pistol grip at hand origin + forward grip
  addBox(root, 0.052, 0.15, 0.072, MATS.woodWarm(), 0, -0.01, 0.0, -0.16, 0, 0);
  addBox(root, 0.048, 0.14, 0.062, MATS.polymerBlack(), 0, 0.01, 0.28, 0.1, 0, 0);
  // Main launch tube perched over right shoulder
  addCyl(root, 0.064, 0.064, 1.06, 10, MATS.oliveDrab(), 0, 0.165, 0.02);
  // Heat shield wrap around middle
  addCyl(root, 0.074, 0.074, 0.34, 10, MATS.woodWarm(), 0, 0.165, 0.04);
  // Flared rear exhaust venturi cone
  addCyl(root, 0.064, 0.105, 0.18, 10, MATS.gunmetalDark(), 0, 0.165, -0.58);
  // Side optical sight bracket (left side +X)
  addBox(root, 0.055, 0.065, 0.12, MATS.gunmetalDark(), 0.085, 0.20, 0.16);
  addCyl(root, 0.022, 0.022, 0.02, 8, MATS.scopeLens(), 0.095, 0.21, 0.22);
  // Protruding RPG warhead nosecone at muzzle
  addCyl(root, 0.095, 0.058, 0.16, 10, MATS.warheadGreen(), 0, 0.165, 0.60);
  addCyl(root, 0.016, 0.095, 0.18, 10, MATS.warheadGreen(), 0, 0.165, 0.77);
  // Brass fuse tip
  addCyl(root, 0.012, 0.018, 0.04, 8, MATS.brass(), 0, 0.165, 0.87);

  return new THREE.Vector3(0, 0.165, 0.90);
}

const BUILDERS = {
  knife: buildKnife,
  bat: buildBat,
  pistol: buildPistol,
  revolver: buildRevolver,
  smg: buildSmg,
  shotgun: buildShotgun,
  rifle: buildRifle,
  sniper: buildSniper,
  rpg: buildRpg,
};

/**
 * Builds a 3D weapon mesh group ready to attach to an NPC's `rightHandMount`.
 * Returns null for unarmed (`fists`).
 */
export function buildWeaponMesh(weaponId) {
  const builder = BUILDERS[weaponId];
  if (!builder) return null;

  const group = new THREE.Group();
  group.name = `Weapon_${weaponId}`;

  const muzzleLocal = builder(group);
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.name = "MuzzleAnchor";
  muzzleAnchor.position.copy(muzzleLocal);
  group.add(muzzleAnchor);

  function dispose() {
    group.traverse((obj) => {
      if (obj.isMesh && obj.geometry) {
        obj.geometry.dispose();
      }
    });
  }

  return {
    weaponId,
    group,
    muzzleAnchor,
    muzzleLocal,
    dispose,
  };
}

/**
 * Computes the world-space position of a built weapon's muzzle tip.
 */
export function getWeaponMuzzleWorldPosition(weaponEntry, out = new THREE.Vector3()) {
  if (!weaponEntry?.muzzleAnchor) return null;
  weaponEntry.muzzleAnchor.updateWorldMatrix(true, false);
  return weaponEntry.muzzleAnchor.getWorldPosition(out);
}

/**
 * Builds a standalone flying RPG rocket mesh (faces +Z).
 */
export function buildRocketProjectileMesh() {
  const group = new THREE.Group();
  group.name = "RocketProjectile";

  addCyl(group, 0.048, 0.042, 0.42, 8, MATS.gunmetalMid(), 0, 0, -0.1);
  addCyl(group, 0.088, 0.048, 0.16, 8, MATS.warheadGreen(), 0, 0, 0.16);
  addCyl(group, 0.015, 0.088, 0.18, 8, MATS.warheadGreen(), 0, 0, 0.33);
  addCyl(group, 0.012, 0.018, 0.04, 6, MATS.brass(), 0, 0, 0.43);

  // Tail fins
  addBox(group, 0.22, 0.014, 0.09, MATS.gunmetalDark(), 0, 0, -0.26);
  addBox(group, 0.014, 0.22, 0.09, MATS.gunmetalDark(), 0, 0, -0.26);

  // Glowing rocket motor exhaust cone
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffa63b,
    transparent: true,
    opacity: 0.92,
  });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 7), flameMat);
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(0, 0, -0.44);
  group.add(flame);

  function dispose() {
    group.traverse((obj) => {
      if (obj.isMesh && obj.geometry) obj.geometry.dispose();
    });
    flameMat.dispose();
  }

  return { group, flame, dispose };
}
