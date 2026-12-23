import { describe, expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);

import { createRoadPath } from "../../shared/road-network.js";
const { RoadEditorController } = await import("../../game3d/editor-roads.js");

function makeController(initialRoads) {
  const roads = initialRoads;
  const commits = [];
  const statuses = [];
  const scene = new THREE.Scene();
  const ctrl = new RoadEditorController({
    scene,
    getCamera: () => null,
    getRoads: () => roads,
    setRoads: () => {},
    onRoadsLiveChange: () => {},
    onRoadsCommit: (msg) => commits.push(msg),
    onSelectionChange: () => {},
    onStatus: (msg) => statuses.push(msg),
  });
  ctrl.setActive(true);
  return { ctrl, roads, commits, statuses };
}

test("road hover switches safely between a node, a section, and empty space", () => {
  const road = createRoadPath({ id: "hover-road", type: "suburb", points: [[0, 0], [30, 0]] });
  const { ctrl } = makeController([road]);
  expect(() => ctrl.updatePickHover({ x: 0, z: 0 })).not.toThrow();
  expect(ctrl.nodeHover.visible).toBe(true);
  expect(() => ctrl.updatePickHover({ x: 15, z: 0 })).not.toThrow();
  expect(ctrl.nodeHover.visible).toBe(false);
  expect(ctrl.hoverSectionMesh.visible).toBe(true);
  expect(() => ctrl.updatePickHover(null)).not.toThrow();
  expect(ctrl.hoverSectionMesh.visible).toBe(false);
});

test("road overlay draws only closed stretches as grey dashed lines", () => {
  const road = createRoadPath({ id: "bridge", type: "suburb", smooth: false, points: [[0, 0], [100, 0]] });
  road.aiClosedStart = [20, 0];
  road.aiClosedEnd = [80, 0];
  const { ctrl } = makeController([road]);
  const lines = ctrl.overlayGroup.children.filter(child => child.isLine);
  const open = lines.filter(line => line.material === ctrl.matLineIdle);
  const endpoints = line => {
    const points = line.geometry.getAttribute("position");
    return [points.getX(0), points.getX(points.count - 1)];
  };
  expect(open.map(endpoints)).toEqual([[20, 80]]);
  expect(ctrl.closedPaths.map(path => [path[0][0], path.at(-1)[0]])).toEqual([[0, 20], [80, 100]]);
  road.allowVehicles = road.allowPedestrians = false;
  ctrl.rebuildOverlay();
  const whole = ctrl.overlayGroup.children.filter(child => child.isLine);
  expect(whole).toHaveLength(0);
  expect(ctrl.closedPaths).toHaveLength(1);
  expect(ctrl.closedPaths[0][0]).toEqual([0, 0]);
  expect(ctrl.closedPaths[0].at(-1)).toEqual([100, 0]);
});

test("blocking the opposite end cannot erase the open city stretch", () => {
  const road = createRoadPath({ id: "coast", points: [[0,0], [10,0], [70,0], [90,0], [100,0]] });
  road.aiClosedEnd = [70, 0];
  const { ctrl } = makeController([road]);
  ctrl.selectRoad(road.id, 2);
  expect(ctrl.canBlockTo("aiClosedStart")).toBe(false);
  ctrl.selectRoad(road.id, 3);
  expect(ctrl.canBlockTo("aiClosedStart")).toBe(false);
  ctrl.selectRoad(road.id, 1);
  expect(ctrl.canBlockTo("aiClosedStart")).toBe(true);
});

describe("RoadEditorController multi-vertex selection & fast deletion", () => {
  test("selects multiple vertices across multiple roads and deletes them in one commit", () => {
    const roadA = createRoadPath({
      id: "road-a",
      name: "Road A",
      type: "suburb",
      points: [[0, 0], [10, 0], [20, 0], [30, 0], [40, 0]],
    });
    const roadB = createRoadPath({
      id: "road-b",
      name: "Road B",
      type: "suburb",
      points: [[0, 20], [10, 20], [20, 20]],
    });
    const { ctrl, roads, commits } = makeController([roadA, roadB]);

    ctrl.selectNodes([
      { roadId: "road-a", nodeIndex: 1 },
      { roadId: "road-a", nodeIndex: 2 },
      { roadId: "road-b", nodeIndex: 0 },
      { roadId: "road-b", nodeIndex: 1 },
    ]);

    expect(ctrl.getSelectedNodeCount()).toBe(4);
    expect(ctrl.getSelectedRoadCount()).toBe(2);
    expect(ctrl.isNodeSelected("road-a", 1)).toBe(true);
    expect(ctrl.isNodeSelected("road-b", 1)).toBe(true);

    // Overlay should highlight all 4 selected vertices with matNodeActive.
    const activeMeshes = ctrl.nodeHandles.filter((h) => h.mesh.material === ctrl.matNodeActive);
    expect(activeMeshes.length).toBe(4);

    // Delete via deleteSelectedPart (Delete key) removes both middle vertices on A
    // and deletes B completely because only 1 vertex remains on B.
    expect(ctrl.deleteSelectedPart()).toBe(true);
    expect(roads.length).toBe(1);
    expect(roads[0].id).toBe("road-a");
    expect(roads[0].points).toEqual([[0, 0], [30, 0], [40, 0]]);
    expect(ctrl.getSelectedNodeCount()).toBe(0);
    expect(commits.length).toBe(1);
  });

  test("deletes tiny 2-vertex stub roads immediately without minimum length blocking", () => {
    const stub = createRoadPath({
      id: "road-stub",
      name: "Stub",
      type: "suburb",
      points: [[5, 5], [5.4, 5.2]],
    });
    const { ctrl, roads } = makeController([stub]);

    // Selecting just 1 vertex of a 2-vertex stub and pressing delete removes the road.
    ctrl.selectRoad("road-stub", 0);
    expect(ctrl.deleteSelectedNode()).toBe(true);
    expect(roads.length).toBe(0);
    expect(ctrl.selectedRoadId).toBeNull();
  });

  test("nibbling vertices one by one deletes the road once fewer than 2 vertices remain", () => {
    const road = createRoadPath({
      id: "road-nibble",
      name: "Nibble",
      type: "suburb",
      points: [[0, 0], [10, 0], [20, 0], [30, 0]],
    });
    const { ctrl, roads } = makeController([road]);

    ctrl.selectRoad("road-nibble", 3);
    expect(ctrl.deleteSelectedNode()).toBe(true); // 4 -> 3, node 2 selected
    expect(roads[0].points.length).toBe(3);
    expect(ctrl.selectedNodeIndex).toBe(2);

    expect(ctrl.deleteSelectedNode()).toBe(true); // 3 -> 2, node 1 selected
    expect(roads[0].points.length).toBe(2);
    expect(ctrl.selectedNodeIndex).toBe(1);

    expect(ctrl.deleteSelectedNode()).toBe(true); // 2 -> road deleted!
    expect(roads.length).toBe(0);
  });

  test("additive selectNodes and toggleNodeSelection work cleanly", () => {
    const roadA = createRoadPath({
      id: "road-a",
      name: "Road A",
      type: "suburb",
      points: [[0, 0], [10, 0], [20, 0]],
    });
    const { ctrl } = makeController([roadA]);

    ctrl.selectNodes([{ roadId: "road-a", nodeIndex: 0 }], { additive: true });
    ctrl.selectNodes([{ roadId: "road-a", nodeIndex: 2 }], { additive: true });
    expect(ctrl.getSelectedNodeCount()).toBe(2);

    ctrl.toggleNodeSelection("road-a", 0);
    expect(ctrl.getSelectedNodeCount()).toBe(1);
    expect(ctrl.isNodeSelected("road-a", 2)).toBe(true);
    expect(ctrl.selectedNodeIndex).toBe(2);
  });

  test("deleting a road with only coincident remaining vertices removes the road", () => {
    const road = createRoadPath({
      id: "road-collapsed",
      name: "Collapsed",
      type: "suburb",
      points: [[10, 10], [10.01, 10.01], [30, 10]],
    });
    const { ctrl, roads } = makeController([road]);

    ctrl.selectRoad("road-collapsed", 2);
    expect(ctrl.deleteSelectedNode()).toBe(true);
    expect(roads.length).toBe(0);
  });
});

test("draw hover does not rebuild static lines, and in-place road mutation refreshes only the edited overlay",()=>{
 const a=createRoadPath({id:"a",points:[[0,0],[30,0],[50,10]]});
 const b=createRoadPath({id:"b",points:[[0,20],[30,20],[50,30]]});
 const {ctrl}=makeController([a,b]);
 ctrl.setTool("draw");ctrl.drawingPoints=[[1,2],[8,9]];
 ctrl.rebuildOverlay();
 const first=ctrl.roadOverlayEntries.get("a"),second=ctrl.roadOverlayEntries.get("b");
 let oldDisposed=0;first.children.find(o=>o.isLine).geometry.addEventListener("dispose",()=>oldDisposed++);
 ctrl.handlePointerMove({}, {x:20,z:15});
 expect(ctrl.roadOverlayEntries.get("a")).toBe(first);
 expect(ctrl.roadOverlayEntries.get("b")).toBe(second);
 expect(oldDisposed).toBe(0);
 expect(ctrl.drawingOverlay.children.some(o=>o.isLine)).toBe(true);
 const line=ctrl.drawingOverlay.children.find(o=>o.isLine);
 ctrl.handlePointerMove({}, {x:20,z:15});
 expect(ctrl.drawingOverlay.children.find(o=>o.isLine)).toBe(line);
 a.points[1][1]=10;ctrl.rebuildOverlay();
 expect(ctrl.roadOverlayEntries.get("a")).not.toBe(first);
 expect(ctrl.roadOverlayEntries.get("b")).toBe(second);
 expect(oldDisposed).toBe(1);
 ctrl.setActive(false);
 expect(ctrl.roadOverlayEntries.size).toBe(0);
 expect(ctrl.drawingOverlay.children).toHaveLength(0);
});
