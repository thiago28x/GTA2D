import * as THREE from "three";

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
    this.box = new THREE.BoxGeometry();
    this.canopy = new THREE.IcosahedronGeometry(.5, 0);
    this.color = new THREE.Color();
    this.matrix = new THREE.Matrix4();
    this.offset = new THREE.Matrix4();
    this.batches = new Map();
  }

  invalidateBounds(object) {
    this.cache.delete(object);
  }

  bounds(object) {
    const cached = this.cache.get(object);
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
    this.cache.set(object, result);
    return result;
  }

  batch(geometry, capacity) {
    let entry = this.batches.get(geometry);
    if (entry && entry.instanceMatrix.count >= capacity) return entry;
    if (entry) {
      this.group.remove(entry);
      entry.dispose();
    }
    entry = new THREE.InstancedMesh(geometry, this.material, Math.max(1, 2 ** Math.ceil(Math.log2(Math.max(1, capacity)))));
    entry.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    entry.frustumCulled = false;
    this.group.add(entry);
    this.batches.set(geometry, entry);
    return entry;
  }

  update(root, records) {
    if (root.matrixAutoUpdate) root.updateMatrix();
    this.group.matrix.copy(root.matrix);
    this.group.matrixWorldNeedsUpdate = true;
    const boxes = this.batch(this.box, records.size);
    const trees = this.batch(this.canopy, records.size);
    boxes.count = trees.count = 0;
    for (const { obj, category, deleted } of records.values()) {
      if (deleted || !obj.visible || obj.parent !== root) continue;
      const { size, center, paint, empty } = this.bounds(obj);
      if (empty) continue;
      if (obj.matrixAutoUpdate) obj.updateMatrix();
      const leafy = category === "foliage";
      const mesh = leafy ? trees : boxes;
      this.offset.makeScale(Math.max(.05, size.x), Math.max(.035, size.y), Math.max(.05, size.z));
      this.offset.setPosition(center);
      this.matrix.multiplyMatrices(obj.matrix, this.offset);
      this.color.setHex(COLORS[category] ?? COLORS.prop);
      if (paint && !leafy) this.color.lerp(paint, .54);
      mesh.setMatrixAt(mesh.count, this.matrix);
      mesh.setColorAt(mesh.count++, this.color);
    }
    for (const mesh of [boxes, trees]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  render(root, records, draw, { reuse = false } = {}) {
    if (!reuse || this.lastRoot !== root) {
      this.update(root, records);
      this.lastRoot = root;
    }
    const wasVisible = root.visible;
    root.visible = false;
    this.group.visible = wasVisible;
    try {
      draw();
    } finally {
      root.visible = wasVisible;
      this.group.visible = false;
    }
  }
}

