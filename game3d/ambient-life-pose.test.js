import { mock, expect, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";
import { AMBIENT_ACTIVITIES } from "../shared/ambient-life-activities.js";
mock.module("three",()=>THREE);
const { buildNpc } = await import("../npcs3d/builders.js");
const { installNpcPixelCanvas } = await import("../scripts/test-fixtures/npc-pixel-canvas.mjs");
const { applyAmbientLifePose, clearAmbientLifePose } = await import("./ambient-life-pose.js");

test("outdoor activities use current NPC rigs, finite silhouettes and disposable cosmetic props",()=>{
  const fixture=installNpcPixelCanvas(THREE);
  function rod(built){
    const g=new THREE.Group();built.parts.rightHandMount.add(g);return g;
  }
  try {
    for(const preset of ["bikini_coral","jogger_woman","dock_worker","grandma_hat"]){
      const built=buildNpc(preset);
      const entry={built};
      for(const activity of Object.values(AMBIENT_ACTIVITIES)){
        for(const phase of [0,.38,1.05,3.72,6.38,-.38]){
          expect(applyAmbientLifePose(entry,{pose:activity.pose,animPhase:phase},rod)).toBe(true);
          const b=new THREE.Box3().setFromObject(built.group);
          expect([...b.min.toArray(),...b.max.toArray()].every(Number.isFinite)).toBe(true);
          expect(b.min.y).toBeGreaterThan(-.45);
          expect(b.max.y).toBeLessThan(3);
        }
        const storedProp=entry.ambient.prop;
        expect(applyAmbientLifePose(entry,{pose:"walk",animPhase:0},rod)).toBe(false);
        if(storedProp)expect(storedProp.parent).toBeNull();
        expect(entry.ambient).toBeNull();
      }
      clearAmbientLifePose(entry);built.dispose();
    }
  } finally {fixture.restore();}
});
