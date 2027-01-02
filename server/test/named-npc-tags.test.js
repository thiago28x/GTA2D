import { expect,mock,test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);
const { syncNamedNpcNameTags,isNameTagVisible,nameTagTransform } = await import("../../game3d/nametag.js");

test("named NPC tag disposes removed mission passenger and follows replacement root", () => {
  const scene = new THREE.Scene();
  const entries = new Map(), tags = new Map(), body={id:"named_marta",name:"Marta",tier:2};
  const created=[];
  const makeTag=(name,options)=>{
    const anchor=new THREE.Object3D();
    anchor.userData.dispose=mock(()=>{});
    created.push({anchor,name,options});
    return anchor;
  };
  const first=new THREE.Group();scene.add(first);
  entries.set(body.id,{built:{group:first}});
  syncNamedNpcNameTags(tags,[body],entries,makeTag);
  const a=tags.get(body.id);
  expect(a.parent).toBe(first);
  expect(isNameTagVisible(a)).toBe(true);
  for(let i=0;i<30;i++) syncNamedNpcNameTags(tags,[body],entries,makeTag);
  expect(created).toHaveLength(1);
  first.removeFromParent();entries.delete(body.id);
  expect(isNameTagVisible(a)).toBe(false);
  syncNamedNpcNameTags(tags,[],entries,makeTag);
  expect(a.userData.dispose).toHaveBeenCalledTimes(1);
  expect(a.parent).toBeNull();
  expect(tags.size).toBe(0);
  const next=new THREE.Group();scene.add(next);entries.set(body.id,{built:{group:next}});
  syncNamedNpcNameTags(tags,[body],entries,makeTag);
  const b=tags.get(body.id);
  expect(b).not.toBe(a);
  expect(b.parent).toBe(next);
  expect(created[1].options.color).toBe("#ffd166");
  const rebuilt=new THREE.Group();scene.add(rebuilt);next.removeFromParent();entries.set(body.id,{built:{group:rebuilt}});
  syncNamedNpcNameTags(tags,[body],entries,makeTag);
  expect(b.userData.dispose).toHaveBeenCalledTimes(1);
  expect(tags.get(body.id).parent).toBe(rebuilt);
  expect(tags.size).toBe(1);
  rebuilt.visible=false;
  expect(isNameTagVisible(tags.get(body.id))).toBe(false);
});

test("companion riding a vehicle offsets nametags to opposite sides", () => {
  const scene = new THREE.Scene();
  const entries = new Map(), tags = new Map();
  const body = { id: "named_luana", name: "Luana", tier: 2, storyPassenger: true, inVehicle: false };
  const group = new THREE.Group();
  scene.add(group);
  entries.set(body.id, { built: { group } });
  const makeTag = () => new THREE.Object3D();

  syncNamedNpcNameTags(tags, [body], entries, makeTag);
  expect(tags.get(body.id).userData.side).toBe(0);

  body.inVehicle = true;
  syncNamedNpcNameTags(tags, [body], entries, makeTag);
  expect(tags.get(body.id).userData.side).toBe(1);
  expect(nameTagTransform(500, 300, -1)).toBe("translate3d(484px, 300px, 0) translate(-100%, -50%)");
  expect(nameTagTransform(500, 300, 1)).toBe("translate3d(516px, 300px, 0) translate(0%, -50%)");
  expect(nameTagTransform(500, 300, 0)).toBe("translate3d(500px, 300px, 0) translate(-50%, -50%)");

  body.inVehicle = false;
  syncNamedNpcNameTags(tags, [body], entries, makeTag);
  expect(tags.get(body.id).userData.side).toBe(0);
});
