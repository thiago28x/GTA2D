import { expect, mock, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";
import { interiorCast, interactionAt, residentColliders } from "../shared/interior-life.js";
mock.module("three",()=>THREE);
const { InteriorPeople } = await import("./interior-people.js");
const { installNpcPixelCanvas } = await import("../scripts/test-fixtures/npc-pixel-canvas.mjs");

test("public shoppers inspect samples without moving their real talk/collision points",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  try {
    for(const type of ["grocery","surf","ammuNation"]){
      const cast=interiorCast(type), parent=new THREE.Group();
      const before=JSON.stringify(cast), colliders=residentColliders(cast);
      const rendered=new InteriorPeople(parent,cast,type);
      const shoppers=rendered.actors.filter(a=>a.actor.routine==="browse");
      const e=shoppers[0];
      expect(e).toBeTruthy();
      if(type==="grocery"){
        expect(shoppers.map(a=>a.browseProfile.id)).toEqual(["bakery","label"]);
        expect(shoppers.map(a=>a.browseSample.name)).toEqual([
          "Non-interactive shopper sample: bakery","Non-interactive shopper sample: label"]);
      }
      let sampleFrames=0;
      const viewer={x:e.actor.x+.4,z:e.actor.z};
      expect(interactionAt(type,cast,viewer)?.actor).toBe(e.actor);
      for(let frame=0;frame<280;frame++){
        rendered.tick(frame/20,viewer);
        expect(e.built.group.position.x).toBe(e.actor.x);
        expect(e.built.group.position.z).toBe(e.actor.z);
        if(!e.browseSample?.visible)continue;
        sampleFrames++;
        expect(e.browseSample.parent).toBe(e.built.parts.rightHandMount);
        e.built.group.updateMatrixWorld(true);
        const box=new THREE.Box3().setFromObject(e.browseSample);
        expect(box.min.y).toBeGreaterThan(.50);
        expect(box.max.y).toBeLessThan(1.65);
      }
      expect(JSON.stringify(cast)).toBe(before);
      expect(residentColliders(cast)).toEqual(colliders);
      if(type==="ammuNation") expect(sampleFrames).toBe(0);
      else {
        expect(sampleFrames).toBeGreaterThan(10);
        expect(sampleFrames).toBeLessThan(140);
        rendered.respond(e.actor.id,viewer);rendered.tick(14.1,viewer);
        expect(e.browseSample.visible).toBe(false);
        rendered.celebrateRain(viewer);rendered.tick(14.4,viewer);
        expect(e.browseSample.visible).toBe(false);
      }
      rendered.dispose();
      if(e.browseSample)expect(e.browseSample.parent).toBeNull();
      expect(parent.children).toHaveLength(0);
    }
  } finally { fixture.restore(); }
});
