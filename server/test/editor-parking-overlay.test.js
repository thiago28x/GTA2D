import { mock, test, expect } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);
const { EditorParkingOverlay } = await import("../../game3d/editor-parking-overlay.js");
const { makeParkingSpotMesh } = await import("../../game3d/parking-spot-gizmos.js");

function spot(ownerId, slot, x, z, active=false) {
  return {
    ownerId, slot, spot:{id:"bay-"+slot}, pose:{x,z,heading:x*.05}, y:1+x*.1,
    active, selected:true, style:{color:0x99adbc,width:2.4,length:5.3},
  };
}

test("marker drag retains exact mesh/material identities and updates transform and picking target", () => {
  const group = new THREE.Group(), overlay = new EditorParkingOverlay(group);
  const first = spot("lot",0,0,0,true), other = spot("other",0,5,5);
  overlay.sync([first,other]);
  const [marker, untouched] = group.children, pad = marker.children[0];
  const { geometry, material } = pad;
  let disposals=0;geometry.addEventListener("dispose",()=>disposals++);
  for(let x=1;x<=100;x++) overlay.sync([spot("lot",0,x,-x,true),other]);
  expect(group.children).toEqual([marker,untouched]);
  expect(marker.children[0].geometry).toBe(geometry);
  expect(marker.children[0].material).toBe(material);
  expect(disposals).toBe(0);
  expect(pad.userData.parkingTarget).toEqual({ ownerId:"lot",spotId:"bay-0",x:100,z:-100 });
  const last=spot("lot",0,100,-100,true);
  const baseline=makeParkingSpotMesh(last.pose,last.spot,last.active,last.selected,last.y,last.style);
  baseline.updateMatrixWorld(true);
  expect(pad.matrixWorld.elements).toEqual(baseline.children[0].matrixWorld.elements);
  overlay.clear();
  expect(disposals).toBe(1);
  expect(group.children).toHaveLength(0);
});

test("style/reorder changes only rebuild affected markers, including unique shared material disposal", () => {
  const group = new THREE.Group(), overlay = new EditorParkingOverlay(group);
  const a = spot("a",0,0,0,true), b = spot("b",0,0,0), c=spot("a",1,0,0);
  overlay.sync([a,b,c]);
  const [first, oldB, oldC] = group.children;
  let arrowDisposals=0;
  expect(first.children[2].material).toBe(first.children[3].material);
  first.children[2].material.addEventListener("dispose",()=>arrowDisposals++);
  overlay.sync([c,{...a,style:{...a.style,width:2}},b]);
  expect(group.children[0]).toBe(oldC);
  expect(group.children[1]).not.toBe(first);
  expect(group.children[2]).toBe(oldB);
  expect(arrowDisposals).toBe(1);
  overlay.sync([b,c]); // stale marker gets removed; other identities and order survive.
  expect(group.children).toEqual([oldB,oldC]);
});
