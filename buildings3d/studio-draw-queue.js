// Standalone preview: event-driven exterior controls coalesce submissions.
// Interior simulation owns its RAF and flushes exactly once after its tick.
export function createStudioDrawQueue({ requestFrame, cancelFrame, draw, visible = true }) {
  let pending = null, continuous = false, dirty = false;
  function cancel() {
    if (pending !== null) cancelFrame(pending);
    pending = null;
  }
  function schedule() {
    if (!visible || continuous || pending !== null || !dirty) return;
    pending = requestFrame(() => {
      pending = null;
      flush();
    });
  }
  function request() {
    dirty = true;
    schedule();
  }
  function flush(force = false) {
    cancel();
    if (!visible) return false;
    if (!force && !dirty) return false;
    dirty = false;
    draw();
    return true;
  }
  function setVisible(next) {
    next = Boolean(next);
    if (visible === next) return;
    visible = next;
    if (!visible) cancel();
    else request();
  }
  function setContinuous(next) {
    next = Boolean(next);
    if (continuous === next) return;
    continuous = next;
    if (continuous) cancel();
    else request();
  }
  return { request, flush, setVisible, setContinuous };
}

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
