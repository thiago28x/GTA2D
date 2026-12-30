import * as THREE from "three";

const NEAREST = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
const LINEAR = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };

function createColorTarget(width, height) {
  const depthTexture = new THREE.DepthTexture(width, height);
  // Preserve the DEPTH_COMPONENT24 world/sign occlusion precision.
  depthTexture.type = THREE.UnsignedIntType;
  depthTexture.minFilter = THREE.NearestFilter;
  depthTexture.magFilter = THREE.NearestFilter;
  return new THREE.WebGLRenderTarget(width, height, { ...NEAREST, format: THREE.RGBAFormat, depthTexture });
}

const matches = (target, width, height) => target?.width === width && target?.height === height;

/** Binds passes to their exact pixel dimensions. A screen-size change and a
 * scene-target change are independent, e.g. in a pixelated mobile viewport. */
export class SceneRenderTargets {
  constructor() {
    this.screenWidth = this.screenHeight = 0;
    this.colorTarget = this.normalTarget = this.postTarget = null;
    this.bloomA = this.bloomB = null;
  }

  resize(width, height, pixelScale, normalOutlines, useBloom = false, bloomPixelScale = pixelScale) {
    const screenChanged = width !== this.screenWidth || height !== this.screenHeight;
    this.screenWidth = width;
    this.screenHeight = height;
    const lowWidth = Math.max(1, Math.floor(width / pixelScale));
    const lowHeight = Math.max(1, Math.floor(height / pixelScale));
    let passesChanged = false;
    if (!matches(this.colorTarget, lowWidth, lowHeight)) {
      this.colorTarget?.dispose();
      this.colorTarget = createColorTarget(lowWidth, lowHeight);
      passesChanged = true;
    }
    if (normalOutlines && !matches(this.normalTarget, lowWidth, lowHeight)) {
      this.normalTarget?.dispose();
      this.normalTarget = new THREE.WebGLRenderTarget(lowWidth, lowHeight, NEAREST);
      passesChanged = true;
    } else if (!normalOutlines && this.normalTarget) {
      this.normalTarget.dispose();
      this.normalTarget = null;
      passesChanged = true;
    }
    // At native resolution the shader writes straight to the display buffer.
    if (pixelScale > 1 && !matches(this.postTarget, lowWidth, lowHeight)) {
      this.postTarget?.dispose();
      this.postTarget = new THREE.WebGLRenderTarget(lowWidth, lowHeight, { ...NEAREST, depthBuffer: false });
      passesChanged = true;
    } else if (pixelScale <= 1 && this.postTarget) {
      this.postTarget.dispose();
      this.postTarget = null;
      passesChanged = true;
    }
    const bloomWidth = Math.max(1, Math.floor(width / (2 * bloomPixelScale)));
    const bloomHeight = Math.max(1, Math.floor(height / (2 * bloomPixelScale)));
    if (useBloom && !matches(this.bloomA, bloomWidth, bloomHeight)) {
      this.bloomA?.dispose();
      this.bloomB?.dispose();
      this.bloomA = new THREE.WebGLRenderTarget(bloomWidth, bloomHeight, { ...LINEAR, depthBuffer: false });
      this.bloomB = new THREE.WebGLRenderTarget(bloomWidth, bloomHeight, { ...LINEAR, depthBuffer: false });
      passesChanged = true;
    } else if (!useBloom && (this.bloomA || this.bloomB)) {
      this.bloomA?.dispose();
      this.bloomB?.dispose();
      this.bloomA = this.bloomB = null;
      passesChanged = true;
    }
    return { screenChanged, passesChanged, lowWidth, lowHeight, bloomWidth, bloomHeight };
  }
}
