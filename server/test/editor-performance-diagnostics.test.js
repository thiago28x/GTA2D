import {test,expect} from "bun:test";
import {EditorPerformanceDiagnostics,editorDiagnosticsEnabled,createEditorPerformanceDiagnostics,formatEditorDiagnostics} from "../../game3d/editor-performance-diagnostics.js";

const state=(overrides={})=>({regionId:"vice-key-1",mode:"roads",preset:"fast",active:true,gesture:"road drag",options:{fast:true,moving:true,scale:3,shadows:false,roadDetail:false,traffic:false},...overrides});
function frame(c,raf,start,{draw=true,active=true,stateOverride={},update=2,submit=6,after=1,continuous=false,info={calls:100,triangles:1000,lines:20,points:5}}={}){
 c.beginFrame(raf,start);
 c.state(state({active,...stateOverride}));
 if(draw){c.beginDraw(start+update);c.endDraw(start+update+submit,info);}
 c.endFrame(start+update+(draw?submit+after:0),{continuous});
}
test("URL diagnostic mode is opt-in, disabled path returns null without accessing renderer or DOM",()=>{
 expect(editorDiagnosticsEnabled("")).toBe(false);
 expect(editorDiagnosticsEnabled("?editorPerf=0")).toBe(false);
 expect(editorDiagnosticsEnabled("?map=vice-key-1&editorPerf=1")).toBe(true);
 expect(createEditorPerformanceDiagnostics({enabled:false})).toBeNull();
});
test("actual raw frame intervals, CPU update/draw/after and copied Three counters produce exact percentile and rate summaries",()=>{
 const c=new EditorPerformanceDiagnostics();
 const info={calls:100,triangles:1000,lines:20,points:5};
 frame(c,100,101,{info});
 info.calls=200;info.triangles=2000;
 frame(c,116,118,{info,update:4,submit:10,after:2,continuous:true});
 info.calls=300;info.triangles=3000;
 frame(c,136,137,{info,update:1,submit:8,after:1});
 const r=c.report();
 expect(r.activeCallbacks).toBe(3);expect(r.renderedFrames).toBe(3);expect(r.continuousCallbacks).toBe(1);
 expect(r.rafIntervalMs).toEqual({count:2,mean:18,p50:16,p95:20,max:20,observedRate:1000/18});
 expect(r.drawIntervalMs).toEqual(r.rafIntervalMs);
 expect(r.cpuMs.update.p50).toBe(2);expect(r.cpuMs.update.p95).toBe(4);
 expect(r.cpuMs.draw.p50).toBe(8);expect(r.cpuMs.draw.p95).toBe(10);
 expect(r.cpuMs.total.p50).toBe(10);expect(r.cpuMs.total.p95).toBe(16);
 expect(r.cpuMs.after.p95).toBe(2);
 expect(r.rendererReported.calls.p50).toBe(200);expect(r.rendererReported.triangles.p95).toBe(3000);
 expect(r.lastActiveDraw.info.triangles).toBe(3000);
 expect(r.configurations).toEqual([{regionId:"vice-key-1",mode:"roads",preset:"fast",gesture:"road drag",scale:3,systems:{roadDetail:false,shadows:false,traffic:false},frames:3,draws:3}]);
});
test("idle/on-demand/hidden boundaries do not become misleading active rates, while overlay-only callbacks remain real samples",()=>{
 const c=new EditorPerformanceDiagnostics();
 frame(c,0,0);frame(c,16,16);
 // A genuine render-on-demand gap, not a 5-second animation frame.
 c.idle("idle",1000);
 frame(c,5000,5000,{active:false,info:{calls:999,triangles:9999}});
 expect(c.report().status).toBe("idle");expect(c.report().activeCallbacks).toBe(2);
 expect(c.report().lastDraw.info.calls).toBe(999);
 expect(c.report().lastActiveDraw.info.calls).toBe(100);
 frame(c,5016,5016,{draw:false});
 c.idle("idle",5030); // recent real overlay callback; do not falsely break it
 frame(c,5032,5032,{draw:false});
 frame(c,5048,5048,{draw:true});
 const r=c.report();
 expect(r.activeCallbacks).toBe(5);expect(r.renderedFrames).toBe(3);
 expect(r.rafIntervalMs.count).toBe(3);expect(r.rafIntervalMs.max).toBe(16);
 expect(r.drawIntervalMs.count).toBe(1);expect(r.drawIntervalMs.max).toBe(16);
 c.idle("hidden");frame(c,20000,20000);
 expect(c.report().rafIntervalMs.max).toBe(16);expect(c.report().drawIntervalMs.max).toBe(16);
});
test("captures are bounded, explicitly stop/freeze, track configuration changes and keep actual work counters",()=>{
 const c=new EditorPerformanceDiagnostics({rollingLimit:2,captureLimit:3});
 frame(c,0,0);frame(c,16,16);frame(c,32,32);
 expect(c.report().activeCallbacks).toBe(2);
 c.startCapture();c.note("road rebuild");c.note("road rebuild",2);
 frame(c,100,100);frame(c,116,116);
 frame(c,132,132,{stateOverride:{preset:"detail",options:{fast:false,scale:2,roadDetail:true}}});
 let r=c.report();
 expect(r.mode).toBe("frozen");expect(r.truncated).toBe(true);expect(r.activeCallbacks).toBe(3);
 expect(r.mixedConfiguration).toBe(true);expect(r.configurations.length).toBe(2);
 expect(r.rafIntervalMs.count).toBe(1);expect(r.notes["road rebuild"]).toBe(3);
 frame(c,148,148);c.note("road rebuild");expect(c.report()).toEqual(r);
 c.startCapture();frame(c,200,200);c.stopCapture();
 r=c.report();expect(r.truncated).toBe(false);expect(r.notes).toEqual({});expect(r.mixedConfiguration).toBe(false);
 c.reset();expect(c.report().mode).toBe("rolling");expect(c.report().activeCallbacks).toBe(0);
});
test("errors break sample continuity, state and info snapshots are immutable and localized formatting states actual limitations",()=>{
 const c=new EditorPerformanceDiagnostics(),s=state(),info={calls:1,triangles:2};
 c.beginFrame(100,100);c.state(s);s.options.shadows=true;s.preset="detail";
 c.beginDraw(101);c.endDraw(103,info);info.calls=999;c.endFrame(104);
 c.beginFrame(116,116);c.state(state());c.endFrame(120,{failed:true});
 frame(c,132,132);
 const r=c.report();expect(r.activeCallbacks).toBe(2);expect(r.rafIntervalMs.count).toBe(0);
 expect(r.configurations[0].preset).toBe("fast");expect(r.configurations[0].systems.shadows).toBe(false);
 expect(r.rendererReported.calls.p50).toBe(1);
 const en=formatEditorDiagnostics(r,"en"),pt=formatEditorDiagnostics(r,"pt"),es=formatEditorDiagnostics(r,"es"),it=formatEditorDiagnostics(r,"it");
 expect(en).toContain("not GPU presentation FPS");expect(pt).toContain("não é FPS da GPU");
 expect(es).toContain("no son FPS de GPU");expect(it).toContain("non FPS di presentazione GPU");
});

test("optional per-pass observations use real cumulative renderer deltas and never fabricate counts after a reset",()=>{
 const c=new EditorPerformanceDiagnostics();
 c.beginFrame(0,0);c.state(state());c.beginDraw(1);
 const info={calls:100,triangles:500,lines:20,points:2};
 c.pass("color",info);info.calls+=30;info.triangles+=100;
 c.pass("normal",info);info.calls+=1;info.triangles+=2;
 c.pass("post",info);c.endDraw(7,info);c.endFrame(9);
 const r=c.report();
 expect(r.lastActiveDraw.passes.map(p=>[p.name,p.info.calls,p.info.triangles])).toEqual([["color",100,500],["normal",30,100],["post",1,2]]);
 expect(r.rendererPasses.normal.calls.p50).toBe(30);
 expect(r.rendererReported.calls.p50).toBe(131);
 // A misconfigured auto-reset or omitted field must not give a guessed delta.
 c.beginFrame(16,16);c.state(state());c.beginDraw(17);
 c.pass("color",{calls:30,triangles:150});c.pass("normal",{calls:2,triangles:12});
 c.endDraw(22,{calls:2,triangles:12});c.endFrame(24);
 expect(c.report().lastActiveDraw.passes[1].info.calls).toBeNull();
 expect(c.report().lastActiveDraw.passes[0].info.lines).toBeNull();
 // A consumer's JSON/report edits cannot mutate retained sample data.
 const report=c.report();report.lastActiveDraw.info.calls=999;report.configurations[0].systems.shadows=true;
 expect(c.report().lastActiveDraw.info.calls).toBe(2);expect(c.report().configurations[0].systems.shadows).toBe(false);
});

test("continuous callback stalls remain measured, while on-demand idle breaks and overlay inactivity resets the anchor",()=>{
 const c=new EditorPerformanceDiagnostics();
 frame(c,100,100,{continuous:true});
 expect(c.idle("idle",400)).toBe(false); // still waiting for the requested continuous frame
 frame(c,600,600,{continuous:true});
 expect(c.report().rafIntervalMs.max).toBe(500);
 frame(c,616,616,{draw:false,continuous:false});
 expect(c.idle("idle",1000)).toBe(true); // long on-demand gap, no scene draw required
 frame(c,5000,5000,{draw:false});
 expect(c.report().rafIntervalMs.max).toBe(500);
 expect(c.report().status).toBe("active");
 expect(c.idle("hidden",5010)).toBe(true);
 expect(c.report().status).toBe("hidden");
});
