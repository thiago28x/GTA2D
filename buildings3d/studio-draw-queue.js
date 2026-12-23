export { createStudioDrawQueue } from "../shared/preview-draw-queue.js";

// Only studio-created stage resources are owned here. The model can contain
// cached shared geometries, materials and textures; never dispose them by
// traversing indiscriminately. Instance buffers themselves are preview-owned.
export function addOwnedPreviewStage(root, mesh) {
  (root.userData.ownedPreviewStage ||= []).push(mesh);
  root.add(mesh);
}
export function releasePreviewStage(root) {
  const geometries = new Set(), materials = new Set();
  for (const mesh of root.userData.ownedPreviewStage || []) {
    if (mesh.geometry) geometries.add(mesh.geometry);
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (mat) materials.add(mat);
    }
  }
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  root.userData.ownedPreviewStage = [];
  root.traverse((object) => { if (object.isInstancedMesh) object.dispose?.(); });
}

// Recipe inputs already update the draft synchronously. Coalesce the costly
// mesh rebuild/bounds/parking preview refresh to the latest draft per frame.
// A queued edit may never apply to a later recipe object.
export function createStudioRecipeUpdateQueue({ requestFrame, cancelFrame, isCurrent, apply }) {
  let scheduled = null, pending = null;
  function cancel() {
    if (scheduled !== null) cancelFrame(scheduled);
    scheduled = null;
    pending = null;
  }
  function flush() {
    if (scheduled !== null) cancelFrame(scheduled);
    scheduled = null;
    const update = pending;
    pending = null;
    if (!update || !isCurrent(update.recipe)) return false;
    apply(update);
    return true;
  }
  function request(recipe, { rebuild = false, fit = false } = {}) {
    if (pending?.recipe !== recipe) {
      cancel();
      pending = { recipe, rebuild: false, fit: false };
    }
    pending.rebuild ||= rebuild;
    pending.fit ||= fit;
    if (scheduled === null) scheduled = requestFrame(() => {
      scheduled = null;
      flush();
    });
  }
  return { request, flush, cancel };
}
