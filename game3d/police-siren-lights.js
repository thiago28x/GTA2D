import * as THREE from "three";

const RED_REST_COLOR = new THREE.Color("#ef302c");
const BLUE_REST_COLOR = new THREE.Color("#2274ff");
const RED_REST_EMISSIVE = new THREE.Color("#550c0b");
const BLUE_REST_EMISSIVE = new THREE.Color("#0b2255");

const RED_FLASH_COLOR = new THREE.Color("#ff6670");
const BLUE_FLASH_COLOR = new THREE.Color("#6eb0ff");
const RED_FLASH_EMISSIVE = new THREE.Color("#ff182a");
const BLUE_FLASH_EMISSIVE = new THREE.Color("#1a78ff");

export const SIREN_RED_HEX = 0xff2238;
export const SIREN_BLUE_HEX = 0x227cff;

const SIREN_CYCLE_SEC = 0.56;

const _parentQuat = new THREE.Quaternion();
const _localQuat = new THREE.Quaternion();

let _sharedGlowTex = null;

function getFallbackGlowTexture() {
  if (_sharedGlowTex) return _sharedGlowTex;
  if (typeof document === "undefined") return null;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.32, "rgba(255,255,255,0.5)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  _sharedGlowTex = tex;
  return tex;
}

function doubleStrobe(localPhase) {
  // Two crisp pulses per half-cycle (0..0.5)
  if (localPhase < 0.16) return 1.0;
  if (localPhase < 0.24) return 0.16;
  if (localPhase < 0.42) return 1.0;
  return 0.0;
}

/**
 * Samples the alternating red-blue double-strobe pattern.
 * Returns { red, blue } intensities in [0, 1].
 */
export function sampleSirenPattern(timeSec, phaseOffset = 0) {
  const raw = (timeSec + phaseOffset) % SIREN_CYCLE_SEC;
  const t = (raw < 0 ? raw + SIREN_CYCLE_SEC : raw) / SIREN_CYCLE_SEC;
  if (t < 0.5) {
    return { red: doubleStrobe(t), blue: 0 };
  }
  return { red: 0, blue: doubleStrobe(t - 0.5) };
}

function hashPhaseOffset(seed) {
  const str = String(seed || "");
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000 * SIREN_CYCLE_SEC;
}

/**
 * Attaches an animated red-blue police siren light rig to a vehicle or car model
 * that has a `policeLightbar` metadata block from cars3d/accessories.js.
 */
export function createPoliceSirenRig(target, { glowTex = null, seed = null, glowLayer = 1 } = {}) {
  const lb = target?.policeLightbar
    || target?.bodyGroup?.userData?.policeLightbar
    || target?.group?.userData?.policeLightbar;
  const rootGroup = target?.group;
  const bodyGroup = target?.bodyGroup || rootGroup?.userData?.bodyGroup || rootGroup;
  if (!lb || !rootGroup || !bodyGroup) return null;

  const tex = glowTex || getFallbackGlowTexture();
  const phaseOffset = hashPhaseOffset(seed || target?.id || rootGroup.uuid);

  const redHaloMat = new THREE.MeshBasicMaterial({
    map: tex,
    color: SIREN_RED_HEX,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const blueHaloMat = new THREE.MeshBasicMaterial({
    map: tex,
    color: SIREN_BLUE_HEX,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const redPoolMat = new THREE.MeshBasicMaterial({
    map: tex,
    color: SIREN_RED_HEX,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const bluePoolMat = new THREE.MeshBasicMaterial({
    map: tex,
    color: SIREN_BLUE_HEX,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  // Additive lens halos live inside bodyGroup (+X forward, +Y up, +Z right)
  // so they follow suspension pitch/roll/heave directly on the lightbar.
  const haloGroup = new THREE.Group();
  haloGroup.name = "PoliceSirenHalos";
  haloGroup.visible = false;

  const haloGeo = new THREE.PlaneGeometry(1.15, 1.15);
  const redHalo = new THREE.Mesh(haloGeo, redHaloMat);
  redHalo.position.set(lb.x, lb.y + 0.04, lb.redZ);
  redHalo.renderOrder = 24;
  if (glowLayer !== 0) redHalo.layers.set(glowLayer);
  haloGroup.add(redHalo);

  const blueHalo = new THREE.Mesh(haloGeo, blueHaloMat);
  blueHalo.position.set(lb.x, lb.y + 0.04, lb.blueZ);
  blueHalo.renderOrder = 24;
  if (glowLayer !== 0) blueHalo.layers.set(glowLayer);
  haloGroup.add(blueHalo);

  bodyGroup.add(haloGroup);

  // Ground light splash pools live on rootGroup (+Z forward, +Y up, -X right after -PI/2 Y rot).
  const poolGroup = new THREE.Group();
  poolGroup.name = "PoliceSirenPools";
  poolGroup.visible = false;

  const poolGeo = new THREE.CircleGeometry(1, 20);
  const redPool = new THREE.Mesh(poolGeo, redPoolMat);
  redPool.rotation.x = -Math.PI / 2;
  redPool.scale.set(3.2, 3.2, 1);
  redPool.position.set(-lb.redZ * 1.6, 0.09, lb.x);
  redPool.renderOrder = 20;
  if (glowLayer !== 0) redPool.layers.set(glowLayer);
  poolGroup.add(redPool);

  const bluePool = new THREE.Mesh(poolGeo, bluePoolMat);
  bluePool.rotation.x = -Math.PI / 2;
  bluePool.scale.set(3.2, 3.2, 1);
  bluePool.position.set(-lb.blueZ * 1.6, 0.09, lb.x);
  bluePool.renderOrder = 20;
  if (glowLayer !== 0) bluePool.layers.set(glowLayer);
  poolGroup.add(bluePool);

  rootGroup.add(poolGroup);

  const rig = {
    active: false,
    redLevel: 0,
    blueLevel: 0,
    lb,
    rootGroup,
    bodyGroup,
    haloGroup,
    poolGroup,
    redHalo,
    blueHalo,
    phaseOffset,

    update(active, timeSec, camera = null, nightFactor = 0) {
      if (!active) {
        if (rig.active) {
          rig.active = false;
          rig.redLevel = 0;
          rig.blueLevel = 0;
          haloGroup.visible = false;
          poolGroup.visible = false;
          lb.redMat.color.copy(RED_REST_COLOR);
          lb.redMat.emissive.copy(RED_REST_EMISSIVE);
          lb.redMat.emissiveIntensity = 1;
          lb.blueMat.color.copy(BLUE_REST_COLOR);
          lb.blueMat.emissive.copy(BLUE_REST_EMISSIVE);
          lb.blueMat.emissiveIntensity = 1;
        }
        return;
      }

      rig.active = true;
      const { red, blue } = sampleSirenPattern(timeSec, phaseOffset);
      rig.redLevel = red;
      rig.blueLevel = blue;

      // Emissive lightbar lenses
      if (red > 0.01) {
        lb.redMat.color.lerpColors(RED_REST_COLOR, RED_FLASH_COLOR, red);
        lb.redMat.emissive.lerpColors(RED_REST_EMISSIVE, RED_FLASH_EMISSIVE, red);
        lb.redMat.emissiveIntensity = 0.6 + red * 2.4;
      } else {
        lb.redMat.color.copy(RED_REST_COLOR);
        lb.redMat.emissive.copy(RED_REST_EMISSIVE);
        lb.redMat.emissiveIntensity = 0.35;
      }

      if (blue > 0.01) {
        lb.blueMat.color.lerpColors(BLUE_REST_COLOR, BLUE_FLASH_COLOR, blue);
        lb.blueMat.emissive.lerpColors(BLUE_REST_EMISSIVE, BLUE_FLASH_EMISSIVE, blue);
        lb.blueMat.emissiveIntensity = 0.6 + blue * 2.4;
      } else {
        lb.blueMat.color.copy(BLUE_REST_COLOR);
        lb.blueMat.emissive.copy(BLUE_REST_EMISSIVE);
        lb.blueMat.emissiveIntensity = 0.35;
      }

      // Additive halos & ground splash
      const haloGain = 0.76 + nightFactor * 0.22;
      const poolGain = 0.16 + nightFactor * 0.22;
      redHaloMat.opacity = red * haloGain;
      blueHaloMat.opacity = blue * haloGain;
      redPoolMat.opacity = red * poolGain;
      bluePoolMat.opacity = blue * poolGain;

      const anyLit = red > 0.01 || blue > 0.01;
      haloGroup.visible = anyLit;
      poolGroup.visible = anyLit;
      redHalo.visible = red > 0.01;
      blueHalo.visible = blue > 0.01;
      redPool.visible = red > 0.01;
      bluePool.visible = blue > 0.01;

      if (camera && anyLit) {
        haloGroup.getWorldQuaternion(_parentQuat);
        _localQuat.copy(_parentQuat).invert().multiply(camera.quaternion);
        redHalo.quaternion.copy(_localQuat);
        blueHalo.quaternion.copy(_localQuat);
      }
    },

    getActiveLightWorldPos(outVec) {
      const mesh = rig.redLevel >= rig.blueLevel ? lb.redMesh : lb.blueMesh;
      mesh.getWorldPosition(outVec);
      outVec.y += 0.45;
      return outVec;
    },

    getActiveLightColorHex() {
      return rig.redLevel >= rig.blueLevel ? SIREN_RED_HEX : SIREN_BLUE_HEX;
    },

    getActiveLightStrength() {
      return Math.max(rig.redLevel, rig.blueLevel);
    },

    dispose() {
      rig.update(false, 0);
      haloGroup.removeFromParent();
      poolGroup.removeFromParent();
      haloGeo.dispose();
      poolGeo.dispose();
      redHaloMat.dispose();
      blueHaloMat.dispose();
      redPoolMat.dispose();
      bluePoolMat.dispose();
    },
  };

  return rig;
}
