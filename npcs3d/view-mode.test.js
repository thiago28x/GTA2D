import assert from "node:assert/strict";
import { mock, test } from "bun:test";
import * as THREE from "../game3d/vendor/three.module.min.js";

mock.module("three", () => THREE);

const { PixelNpcRenderer } = await import("./renderer.js");

// Renderer without WebGL: prototype instance + real Scene graph.
function fakeRenderer() {
  const r = Object.create(PixelNpcRenderer.prototype);
  r.scene = new THREE.Scene();
  r.viewMode = "solid";
  r._viewOverlays = [];
  r._edgeMaterial = new THREE.LineBasicMaterial({ color: 0xffd23f });
  r._vertexMaterial = new THREE.PointsMaterial({ color: 0xff3860, size: 3, sizeAttenuation: false });
  const mesh = (geo) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  r.box = mesh(new THREE.BoxGeometry(1, 1, 1));
  r.sphere = mesh(new THREE.SphereGeometry(0.5, 6, 4));
  const group = new THREE.Group();
  group.add(r.box);
  r.scene.add(group, r.sphere);
  return r;
}

const overlaysOf = (mesh, ctor) =>
  mesh.children.filter((c) => c.userData.isViewOverlay && c instanceof ctor);

test("edges mode overlays feature edges per mesh; vertices mode swaps to points sharing geometry", () => {
  const r = fakeRenderer();

  r.setViewMode("edges");
  assert.equal(r.viewMode, "edges");
  for (const m of [r.box, r.sphere]) {
    const [lines] = overlaysOf(m, THREE.LineSegments);
    assert.ok(lines, "expected an edge overlay");
    assert.ok(lines.geometry.attributes.position.count > 0);
  }
  // Box feature edges only: 12 edges x 2 endpoints, no face diagonals.
  assert.equal(overlaysOf(r.box, THREE.LineSegments)[0].geometry.attributes.position.count, 24);

  r.setViewMode("vertices");
  for (const m of [r.box, r.sphere]) {
    assert.equal(overlaysOf(m, THREE.LineSegments).length, 0);
    const [points] = overlaysOf(m, THREE.Points);
    assert.ok(points, "expected a vertex overlay");
    assert.equal(points.geometry, m.geometry);
  }

  r.setViewMode("faces");
  assert.equal(r._viewOverlays.length, 0);
  assert.equal(r.box.children.length, 0);
});

test("meshes added while edges mode is active pick up the overlay on the next sync", () => {
  const r = fakeRenderer();
  r.setViewMode("edges");
  const added = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1, 5), new THREE.MeshBasicMaterial());
  r.scene.add(added);
  assert.equal(overlaysOf(added, THREE.LineSegments).length, 0);

  r._syncViewOverlays();
  assert.equal(overlaysOf(added, THREE.LineSegments).length, 1);

  r.setViewMode("bogus");
  assert.equal(r.viewMode, "edges");
  r.setViewMode("solid");
  assert.equal(r._viewOverlays.length, 0);
  assert.equal(added.children.length, 0);
});
