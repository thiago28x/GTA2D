import * as THREE from "three";

const CHUNK_SIZE = 72;
const COLORS = {
  building: 0xaea08b, pier: 0x9b8063, car: 0xa58f7c, foliage: 0x68864e,
  flat: 0x9c9789, fence: 0x797163, prop: 0x8e8271, beach: 0xc2aa82,
};

// This group is render-only: no scene picking, object IDs, map writes, or gameplay changes.
export class EditorMotionPreview {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = "Editor motion preview";
    this.group.matrixAutoUpdate = false;
    this.group.visible = false;
    scene.add(this.group);
    this.cache = new WeakMap();
    this.material = new THREE.MeshLambertMaterial();
    this.canopy = new THREE.IcosahedronGeometry(.5, 0);
    this.box = new THREE.BoxGeometry(1, 1, 1);
    this.color = new THREE.Color();
    this.matrix = new THREE.Matrix4();
    this.offset = new THREE.Matrix4();
    this.batches = new Map();
    this.previewed = [];
    this.previewRoots = [];
    this.boundsRevision = 0;
    this.lastSelected = new Set();
  }

  invalidateBounds(object) {
    this.cache.delete(object);
    this.boundsRevision++;
  }

  bounds(object, { cache = true } = {}) {
    // A visual layer may temporarily hide a nested child during a Fast
    // draw. Such reduced bounds must never populate the authoritative
    // reusable footprint cache used by placement/foliage/selection.
    const cached = cache ? this.cache.get(object) : null;
    if (cached) return cached;
    const box = new THREE.Box3();
    const part = new THREE.Box3();
    let paint = null, best = 0;
    const scan = (node, parent) => {
      if (!node.visible || (node !== object && node.userData.groundPad)) return;
      let local = parent;
      if (node !== object) {
        if (node.matrixAutoUpdate) node.updateMatrix();
        local = new THREE.Matrix4().multiplyMatrices(parent, node.matrix);
      }
      if (node.isMesh && node.geometry?.attributes.position) {
        node.geometry.computeBoundingBox && !node.geometry.boundingBox && node.geometry.computeBoundingBox();
        const bounds = node.geometry.boundingBox;
        if (bounds && !bounds.isEmpty()) {
          part.copy(bounds).applyMatrix4(local);
          box.union(part);
          const volume = (part.max.x - part.min.x) * (part.max.y - part.min.y) * (part.max.z - part.min.z);
          const material = Array.isArray(node.material) ? node.material[0] : node.material;
          if (volume > best && material?.color && !material.transparent) {
            best = volume;
            paint = material.color.clone();
          }
        }
      }
      for (const child of node.children) scan(child, local);
    };
    scan(object, new THREE.Matrix4());
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const result = box.isEmpty() || !Number.isFinite(size.lengthSq()) ? { empty: true } : { size, center, paint };
    if (cache) this.cache.set(object, result);
    return result;
  }

  batch(key, geometry, capacity) {
    let entry = this.batches.get(key);
    if (entry && entry.instanceMatrix.count >= capacity) return entry;
    if (entry) {
      this.group.remove(entry);
      entry.dispose();
    }
    entry = new THREE.InstancedMesh(geometry, this.material, Math.max(1, 2 ** Math.ceil(Math.log2(Math.max(1, capacity)))));
    entry.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    entry.raycast = () => {}; // Never target a render-only proxy.
    this.group.add(entry);
    this.batches.set(key, entry);
    return entry;
  }

  // Keep actual editable pads visible even when the owner is represented
  // by a box. Hide maximal non-pad subtrees, never author/pick/transform them.
  maskTargets(object, selected) {
    const padAncestors = new Set();
    let nestedSelection = false;
    object.traverse(node => {
      if (node !== object && selected?.has(node.userData.editorId)) nestedSelection = true;
      if (!node.userData.groundPad) return;
      for (let current = node; current; current = current.parent) {
        padAncestors.add(current);
        if (current === object) break;
      }
    });
    if (nestedSelection) return null;
    if (!padAncestors.size) return [object];
    if (object.isMesh) return null; // Its own geometry/pad children can't be hidden independently.
    const targets = [];
    const visit = node => {
      if (node.userData.groundPad) return; // Preserve the complete pad subtree.
      if (node !== object && !padAncestors.has(node)) { targets.push(node); return; }
      // A mesh ancestor of a pad can't be hidden without also hiding the pad.
      // Keep that rare complex original rather than double-drawing its shape.
      if (node.isMesh) { targets.length = 0; return false; }
      for (const child of node.children) if (visit(child) === false) return false;
      return true;
    };
    return visit(object) ? targets : null;
  }

  update(root, records, selected, spatial, proxyMode = "foliage", cacheBounds = true) {
    if (root.matrixAutoUpdate) root.updateMatrix();
    this.group.matrix.copy(root.matrix);
    this.group.matrixWorldNeedsUpdate = true;
    const buckets = new Map();
    this.previewed.length = 0;
    this.previewRoots.length = 0;
    for (const { id, obj, category, deleted } of records.values()) {
      const suitable = proxyMode === "all" ? category !== "flat" && !obj.userData.groundPad
        : proxyMode === "foliage" && category === "foliage";
      if (!suitable || selected?.has(id) || deleted || !obj.visible || obj.parent !== root) continue;
      const bounds = this.bounds(obj,{cache:cacheBounds});
      if (bounds.empty) continue;
      const geometry = category === "foliage" ? this.canopy : this.box;
      const targets = proxyMode === "all" ? this.maskTargets(obj,selected) : [obj];
      if (!targets?.length) continue;
      this.previewed.push(...targets);
      this.previewRoots.push({id,obj});
      const key = spatial ? geometry.id + ":" + Math.floor(obj.position.x / CHUNK_SIZE) + ":" + Math.floor(obj.position.z / CHUNK_SIZE) : geometry;
      let bucket = buckets.get(key);
      if (!bucket) buckets.set(key, bucket = { geometry, entries: [] });
      bucket.entries.push({ obj, category, bounds });
    }
    for (const [key, mesh] of this.batches) {
      if (buckets.has(key)) continue;
      mesh.removeFromParent();
      mesh.dispose();
      this.batches.delete(key);
    }
    for (const [key, { geometry, entries }] of buckets) {
      const mesh = this.batch(key, geometry, entries.length);
      mesh.count = 0;
      mesh.frustumCulled = spatial;
      for (const { obj, category, bounds: { size, center, paint } } of entries) {
        if (obj.matrixAutoUpdate) obj.updateMatrix();
        this.offset.makeScale(Math.max(.05, size.x), Math.max(.035, size.y), Math.max(.05, size.z));
        this.offset.setPosition(center);
        this.matrix.multiplyMatrices(obj.matrix, this.offset);
        this.color.setHex(COLORS[category] ?? COLORS.prop);
        if (paint && category !== "foliage") this.color.lerp(paint, .54);
        mesh.setMatrixAt(mesh.count, this.matrix);
        mesh.setColorAt(mesh.count++, this.color);
      }
      // Bounds change only with preview data, not as the camera pans.
      if (spatial) mesh.computeBoundingSphere();
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  render(root, records, draw, { selected, reuse = false, spatial = false, proxyMode = "foliage", cacheBounds = true } = {}) {
    if (!root.visible || proxyMode === "none") return draw();
    const selectionChanged = (selected?.size ?? 0) !== this.lastSelected.size ||
      [...(selected ?? [])].some(id => !this.lastSelected.has(id));
    const rootsChanged = reuse && this.previewRoots.some(({id,obj})=>!obj.visible||records.get(id)?.obj!==obj);
    if (!reuse || this.lastRoot !== root || this.lastSpatial !== spatial || this.lastMode !== proxyMode ||
        this.lastRecords !== records || this.lastRecordCount !== records.size || this.lastCacheBounds !== cacheBounds ||
        this.lastBoundsRevision !== this.boundsRevision || selectionChanged || rootsChanged) {
      this.update(root, records, selected, spatial, proxyMode, cacheBounds);
      this.lastRoot = root;
      this.lastSpatial = spatial;
      this.lastMode = proxyMode;
      this.lastCacheBounds = cacheBounds;
      this.lastRecords = records;
      this.lastRecordCount = records.size;
      this.lastBoundsRevision = this.boundsRevision;
      this.lastSelected = new Set(selected ?? []);
    }
    // Graphics-layer masks and selection modes can already hide an object.
    // Restore only targets that this synchronous proxy draw actually changed.
    const hidden=[];
    for (const obj of this.previewed) if(obj.visible){obj.visible=false;hidden.push(obj);}
    this.group.visible = true;
    try {
      return draw();
    } finally {
      for (const obj of hidden) obj.visible = true;
      this.group.visible = false;
    }
  }

  reset() {
    for (const mesh of this.batches.values()) { mesh.removeFromParent(); mesh.dispose(); }
    this.batches.clear();
    this.previewed.length=0;this.previewRoots.length=0;
    this.lastRoot=this.lastRecords=null;
    this.lastSelected.clear();this.cache=new WeakMap();
    this.boundsRevision++;this.group.visible=false;
  }
  dispose() {
    this.reset();this.group.removeFromParent();
    this.canopy.dispose();this.box.dispose();this.material.dispose();
  }
}
