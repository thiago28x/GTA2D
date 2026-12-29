import * as THREE from "three";
import {Batch, buildHomePropMesh, homeFurniturePalette} from "../game3d/home-interior.js";
import {buildServicePropMesh, serviceFurniturePalette} from "../game3d/service-interior.js";

const serviceCategories = new Set(["Architecture", "Casino", "Industrial", "Marine", "Office", "Retail", "Service"]);

export function buildFurniturePreview(item, variant) {
  const home = variant?.home ?? !serviceCategories.has(item.category);
  const spec = {
    ...item, ...variant?.spec, x: variant?.spec.x ?? 0, z: variant?.spec.z ?? 0,
    y: 0, heading: 0,
    palette: (home ? homeFurniturePalette : serviceFurniturePalette)(variant?.palette),
  };
  const group = new THREE.Group();
  group.name = item.label;
  const makeBatch = () => new Batch([], []);
  const batch = makeBatch();
  const api = batch.api(spec);
  if (home) buildHomePropMesh({p: spec, api, makeBatch, group});
  else buildServicePropMesh(api, spec);
  batch.addTo(group, item.type);
  if (!group.children.length) throw new Error(`No furniture mesh for ${item.type}`);
  // Keep authored x/z as recipe seeds, but centre the preview at the origin.
  const bounds = new THREE.Box3().setFromObject(group);
  const center = bounds.getCenter(new THREE.Vector3());
  group.position.set(-center.x, -bounds.min.y, -center.z);
  return {group, bounds: bounds.translate(group.position), dispose() {
    group.removeFromParent();
    group.traverse(node => {
      node.geometry?.dispose();
      node.material?.dispose();
    });
  }};
}
