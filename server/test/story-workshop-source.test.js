import {test,expect} from "bun:test";
import {mkdtempSync,writeFileSync,readFileSync,readdirSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import seed from "../../data/missions/story-workshop.json" with {type:"json"};
import {validateWorkshop,materializeWorkshop,workshopMeta,addCourierOvertime} from "../../shared/story-workshop.js";
import {createStoryWorkshop} from "../services/story-workshop.js";
const copy=()=>structuredClone(seed);
const url="http://127.0.0.1/__story-workshop";
const get=()=>new Request(url);
const put=(revision,catalog,recover=false)=>new Request(url,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({revision,catalog,...(recover?{recover:true}:{})})});
const marta=c=>c.missions.find(m=>m.id==="martas_check_in");
function withCatalog(fn){
  const dir=mkdtempSync(join(tmpdir(),"workshop-source-")),path=join(dir,"story.json");
  writeFileSync(path,JSON.stringify(seed));
  return Promise.resolve().then(()=>fn(path,dir)).finally(()=>rmSync(dir,{recursive:true,force:true}));
}

test("catalog rejects reserved menu and generated overtime IDs, protects the debt milestone",()=>{
  expect(validateWorkshop(copy()).missions).toHaveLength(11);
  for(const id of ["taxi_hotel_run","taxi_surf_shop","taxi_diner_shift","redban_overtime_1","redban_overtime_2"]){
    expect(workshopMeta().reservedMissionIds).toContain(id);
    const bad=copy();bad.missions.push({...marta(bad),id});
    expect(()=>validateWorkshop(bad)).toThrow("reserved");
  }
  const bad=copy();bad.missions.find(m=>m.id==="pay_redban").requires=["wake_up_broke"];
  expect(()=>validateWorkshop(bad)).toThrow("must follow Parole Check");
  const runtime=addCourierOvertime(materializeWorkshop(copy()));
  expect(new Set(runtime.map(m=>m.id)).size).toBe(runtime.length);
});
test("choice labels validate and expand the same legal placeholders as mission text",()=>{
  const source=copy(),mission=source.missions.find(m=>m.id==="pay_redban"),choice=mission.steps.find(s=>s.type==="choice");
  choice.options[0].label="Take the job: ${cash}";
  expect(validateWorkshop(source)).toBe(source);
  const live=materializeWorkshop(source).find(m=>m.id===mission.id);
  expect(live.steps.find(s=>s.id===choice.id).options[0].label).toContain("$");
  expect(live.steps.find(s=>s.id===choice.id).options[0].label).not.toContain("${cash}");
  expect(choice.options[0].label).toContain("${cash}");
  choice.options[0].label="Unknown ${ghost}";
  expect(()=>validateWorkshop(source)).toThrow("unknown choice label placeholder");
});
test("all unavailable anchors reported even if not referenced in the saved catalog",()=>withCatalog(async(path)=>{
  const workshop=createStoryWorkshop(path);
  const meta=(await (await workshop.handle(get(),{MARINA:{x:0,z:0}})).json()).meta;
  expect(meta.unplacedAnchors).not.toContain("MARINA");
  expect(meta.unplacedAnchors).toEqual(Object.keys(meta.anchors).filter(a=>a!=="MARINA"));
  const unused=Object.keys(meta.anchors).find(a=>!copy().missions.some(m=>m.steps.some(s=>s.anchor===a)));
  expect(unused).toBeTruthy();expect(meta.unplacedAnchors).toContain(unused);
}));
test("external valid revision applies to new snapshots; malformed source never auto-overwrites",()=>withCatalog(async(path,dir)=>{
  const workshop=createStoryWorkshop(path);
  const initial=await (await workshop.handle(get())).json();
  const newer=copy();marta(newer).reward.cash=432;
  writeFileSync(path,JSON.stringify(newer));
  expect(marta(workshop.snapshot()).reward.cash).toBe(432);
  const current=await (await workshop.handle(get())).json();
  expect(current.revision).not.toBe(initial.revision);
  const broken='{"schema":1';
  writeFileSync(path,broken);
  expect(marta(workshop.snapshot()).reward.cash).toBe(432);
  const response=await workshop.handle(get());expect(response.status).toBe(200);
  const recovery=await response.json();
  expect(recovery.sourceError).toBeTruthy();expect(recovery.revision).not.toBe(current.revision);
  expect(recovery.catalog).toEqual(newer);
  expect((await workshop.handle(put(recovery.revision,newer))).status).toBe(409);
  expect(readFileSync(path,"utf8")).toBe(broken);
  expect((await workshop.handle(put(current.revision,newer,true))).status).toBe(409);
  expect(readFileSync(path,"utf8")).toBe(broken);
  const repaired=await workshop.handle(put(recovery.revision,newer,true));expect(repaired.status).toBe(200);
  const restored=await repaired.json();expect(restored.sourceError).toBeUndefined();
  expect(JSON.parse(readFileSync(path,"utf8"))).toEqual(newer);
  expect(restored.recoveryBackup).toContain("story-workshop-recovery");
  expect(readFileSync(join(dir,restored.recoveryBackup),"utf8")).toBe(broken);
  expect(readdirSync(dir).sort()).toEqual(["logs","story.json"]);
}));
test("chunked oversized catalog is rejected before disk mutation and startup corruption fails visibly",()=>withCatalog(async(path)=>{
  const workshop=createStoryWorkshop(path),before=readFileSync(path,"utf8");
  let pulls=0;
  const body=new ReadableStream({pull(controller){pulls++;controller.enqueue(new Uint8Array(65536));if(pulls>5)controller.close();}});
  const request=new Request(url,{method:"PUT",headers:{"Content-Type":"application/json"},body,duplex:"half"});
  const result=await workshop.handle(request);
  expect(result.status).toBe(400);expect(pulls).toBeLessThan(6);expect(readFileSync(path,"utf8")).toBe(before);
  writeFileSync(path,"broken");
  expect(()=>createStoryWorkshop(path)).toThrow("Mission catalog");
}));
test("recovery preserves byte-exact invalid UTF-8; a blocked backup cannot replace the source",()=>withCatalog(async(path,dir)=>{
  const workshop=createStoryWorkshop(path),broken=Buffer.from([0x7b,0xff,0x00]);
  writeFileSync(path,broken);
  const recovery=await (await workshop.handle(get())).json();
  writeFileSync(join(dir,"logs"),"blocked");
  const denied=await workshop.handle(put(recovery.revision,copy(),true));
  expect(denied.status).toBe(500);expect(readFileSync(path)).toEqual(broken);
  rmSync(join(dir,"logs"));
  const restored=await (await workshop.handle(put(recovery.revision,copy(),true))).json();
  expect(readFileSync(join(dir,restored.recoveryBackup))).toEqual(broken);
  expect(JSON.parse(readFileSync(path,"utf8"))).toEqual(seed);
}));
