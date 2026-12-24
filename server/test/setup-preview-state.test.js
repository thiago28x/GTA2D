import {test,expect} from "bun:test";
import {createSetupGesture,setupPreviewFrame} from "../../shared/setup-preview-state.js";
test("tap jitter, dragged-away-and-back, touch cancel and other pointers stay distinguishable",()=>{
  const gesture=createSetupGesture();
  expect(gesture.start(1,10,10)).toBe(true);expect(gesture.start(2,10,10)).toBe(false);
  expect(gesture.move(2,90,90)).toBeNull();
  expect(gesture.move(1,13,13)).toEqual({dragging:false,deltaX:0});
  expect(gesture.end(1,10,10).tap).toBe(true);expect(gesture.active).toBe(false);
  gesture.start(3,0,0);expect(gesture.move(3,9,0)).toEqual({dragging:true,deltaX:9});
  expect(gesture.move(3,2,0)).toEqual({dragging:true,deltaX:-7});expect(gesture.end(3,0,0).tap).toBe(false);
  gesture.start(4,0,0);expect(gesture.cancel(5)).toBe(false);expect(gesture.cancel(4)).toBe(true);
  expect(gesture.end(4,0,0)).toBeNull();
  gesture.start(5,0,0);expect(gesture.end(5,0,15).tap).toBe(false);
});
test("static and reduced-motion previews paint only changes; hidden previews do no work",()=>{
  const base={now:500,lastPaint:0,lastInteract:0,pointerActive:false,hasModel:true,dirty:false,visible:true,reducedMotion:false};
  expect(setupPreviewFrame(base)).toEqual({paint:false,spin:false,deltaSec:0,idleWait:2000});
  expect(setupPreviewFrame({...base,dirty:true})).toMatchObject({paint:true,spin:false});
  expect(setupPreviewFrame({...base,visible:false,dirty:true})).toEqual({paint:false,spin:false,deltaSec:0,idleWait:null});
  expect(setupPreviewFrame({...base,now:4000,reducedMotion:true})).toEqual({paint:false,spin:false,deltaSec:0,idleWait:null});
  expect(setupPreviewFrame({...base,now:4000,pointerActive:true,dirty:true})).toEqual({paint:true,spin:false,deltaSec:0,idleWait:null});
});
test("idle auto-spin paints approximately 30 fps on both 60 and 120 Hz displays",()=>{
  for(const hz of [60,120]){
    const dt=1000/hz;let lastPaint=0,count=0;
    for(let frame=1;frame<=hz*10;frame++){
      const now=frame*dt;
      const sample=setupPreviewFrame({now,lastPaint,lastInteract:-2500,pointerActive:false,hasModel:true,dirty:false,visible:true,reducedMotion:false});
      if(sample.paint){lastPaint=now;count++;}
    }
    expect(count).toBeGreaterThanOrEqual(299);expect(count).toBeLessThanOrEqual(301);
  }
});
