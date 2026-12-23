import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import {installNpcPixelCanvas} from "../../scripts/test-fixtures/npc-pixel-canvas.mjs";

mock.module("three", () => THREE);
const { buildNpc } = await import("../../npcs3d/builders.js");
const { batchNpcBody } = await import("../../game3d/static-batches.js");

function triangles(group) {
  const vertices = [];
  const v = new THREE.Vector3();
  group.updateMatrixWorld(true);
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { index, attributes: { position } } = mesh.geometry;
    for (let i = 0; i < (index?.count ?? position.count); i++) {
      v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      vertices.push(v.toArray().map(n => n.toFixed(4)).join(","));
    }
  });
  return vertices.sort();
}

test("street NPC batches keep animated geometry, face textures and held-item mounts", () => {
  const fixture = installNpcPixelCanvas(THREE,{captureImages:true});
  try {
    const source = buildNpc("night_clubber");
    const actor = buildNpc("night_clubber");
    const face = actor.parts.headPivot.children[0].material[4].map.image;
    const release = batchNpcBody(actor);
    expect(fixture.stats.images).toContain(face);
    const meshes = [];
    actor.group.traverse(obj => { if (obj.isMesh) meshes.push(obj); });
    expect(meshes).toHaveLength(6);
    expect(meshes.every(m => m.material === meshes[0].material && m.castShadow && m.receiveShadow)).toBe(true);
    const map = meshes[0].material.map;
    expect(map.minFilter).toBe(THREE.NearestFilter);
    for (const pose of ["walk", "sit_speedboat"]) {
      for (const rig of [source, actor]) rig.setPose(pose, 1.2);
      expect(triangles(actor.group)).toEqual(triangles(source.group));
      expect(actor.parts.rightHandMount.matrixWorld).toEqual(source.parts.rightHandMount.matrixWorld);
    }
    const disposed = mock(() => {});
    map.addEventListener("dispose", disposed);
    release();
    expect(disposed).toHaveBeenCalledTimes(1);
    actor.dispose();
    source.dispose();
  } finally {
    fixture.restore();
  }
});
