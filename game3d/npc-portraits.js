import * as THREE from "three";

const SIZE = 80;

// Copy transforms only. The portrait shares the live character's actual meshes
// and materials (including their texture atlas), but never touches its pose.
function makeBust({ group, parts }) {
  if (!parts?.bodyPivot || !parts.headPivot) return null;
  const skip = new Set([parts.leftLegPivot, parts.rightLegPivot, parts.leftHandMount, parts.rightHandMount]);
  const neutral = new Set([parts.bodyPivot, parts.headPivot, parts.leftArmPivot, parts.rightArmPivot]);
  let head;
  function copy(node) {
    if (!node.visible || skip.has(node) || (!node.isMesh && !node.isGroup)) return null;
    const out = node.isMesh ? new THREE.Mesh(node.geometry, node.material) : new THREE.Group();
    out.position.copy(node.position);
    out.scale.copy(node.scale);
    if (!neutral.has(node)) out.quaternion.copy(node.quaternion);
    for (const child of node.children) {
      const piece = copy(child);
      if (piece) out.add(piece);
    }
    if (node === parts.headPivot) head = out;
    return out;
  }
  const body = copy(parts.bodyPivot);
  if (!body || !head) return null;
  const bust = new THREE.Group();
  bust.scale.copy(group.scale);
  bust.add(body);
  bust.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(head);
  return bounds.isEmpty() ? null : { bust, bounds };
}

export function createNpcPortraits(renderer) {
  const cache = new WeakMap();
  let studio;

  function render(built) {
    if (!built || renderer.getContext().isContextLost()) return null;
    if (cache.has(built)) return cache.get(built);

    const subject = makeBust(built);
    if (!subject) return null;
    if (!studio) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight("#fff0d9", "#aeb8e0", 1.52));
      const key = new THREE.DirectionalLight("#fff3df", 1.8);
      key.position.set(-2, 3, 5);
      scene.add(key);
      const fill = new THREE.DirectionalLight("#b8d9ff", .46);
      fill.position.set(3, 1, -4);
      scene.add(fill);
      const target = new THREE.WebGLRenderTarget(SIZE, SIZE);
      target.texture.colorSpace = THREE.SRGBColorSpace;
      studio = {
        canvas, ctx, scene, target, camera: new THREE.OrthographicCamera(-.5, .5, .5, -.5, .01, 10),
        pixels: new Uint8Array(SIZE * SIZE * 4), image: ctx.createImageData(SIZE, SIZE),
      };
    }

    const { bounds, bust } = subject;
    const { ctx, canvas, scene, target, camera, pixels, image } = studio;
    const w = bounds.max.x - bounds.min.x;
    const h = bounds.max.y - bounds.min.y;
    const half = Math.max(w * .65, h * .74, .30);
    const centerX = (bounds.max.x + bounds.min.x) * .5;
    // Leave a little room below the chin so the collar/outfit is recognizable.
    const centerY = bounds.max.y - half * .82;
    camera.left = camera.bottom = -half;
    camera.right = camera.top = half;
    camera.position.set(centerX, centerY + .09, 4);
    camera.lookAt(centerX, centerY, 0);
    camera.updateProjectionMatrix();

    const previousTarget = renderer.getRenderTarget();
    const previousFace = renderer.getActiveCubeFace();
    const previousLevel = renderer.getActiveMipmapLevel();
    const color = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    const autoClear = renderer.autoClear;
    const shadowUpdate = renderer.shadowMap.needsUpdate;
    scene.add(bust);
    try {
      renderer.setRenderTarget(target);
      renderer.autoClear = true;
      renderer.setClearColor(0x000000, 0);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
    } finally {
      scene.remove(bust);
      renderer.setClearColor(color, alpha);
      renderer.autoClear = autoClear;
      renderer.shadowMap.needsUpdate = shadowUpdate;
      renderer.setRenderTarget(previousTarget, previousFace, previousLevel);
    }

    const stride = SIZE * 4;
    let drawn = false;
    for (let y = 0; y < SIZE; y++) {
      const offset = (SIZE - y - 1) * stride;
      image.data.set(pixels.subarray(offset, offset + stride), y * stride);
    }
    for (let i = 3; i < pixels.length && !drawn; i += 4) drawn = pixels[i] > 0;
    if (!drawn) return null;
    ctx.putImageData(image, 0, 0);
    const url = canvas.toDataURL("image/png");
    cache.set(built, url);
    return url;
  }
  return render;
}
