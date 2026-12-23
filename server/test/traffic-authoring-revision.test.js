import {test,expect} from "bun:test";
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {createGameServer} from "../index.js";
import {handleVehicleAuthoringRequest} from "../http/vehicle-authoring-routes.js";
import {readTrafficOverrideState,saveTrafficOverrides,TRAFFIC_POPULATION_ROUTE} from "../traffic-population-store.js";
import {VEHICLE_SPECS} from "../../shared/vehicle-catalog.js";
import {isHolidayCar} from "../../shared/holiday-car-models.js";

const source=readFileSync(new URL("../../shared/vehicle-traffic-overrides-data.js",import.meta.url),"utf8");
const revision=file=>createHash("sha256").update(readFileSync(file)).digest("hex");
const base="http://localhost:5173"+TRAFFIC_POPULATION_ROUTE;
const request=(method,body,headers={},url=base)=>new Request(url,{method,headers:{"Content-Type":"application/json",...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});

test("exact traffic source revision, external edits, malformed values and corrupt source never overwrite",()=>{
 const root=mkdtempSync(join(tmpdir(),"traffic-revision-")),path=join(root,"fixture.js");
 writeFileSync(path,source);
 try{
  const initial=readTrafficOverrideState(path);
  expect(initial.revision).toBe(revision(path));
  const a=saveTrafficOverrides(path,{redHatchback:{weight:0}},initial.revision);
  expect(a.status).toBe(200);
  expect(a.body).toMatchObject({ok:true,overrides:{redHatchback:{weight:0}},revision:revision(path)});
  const first=readFileSync(path,"utf8");
  expect(saveTrafficOverrides(path,{kittTransAm:{weight:2,traffic:true}},initial.revision)).toMatchObject({status:409,body:{error:"revision_conflict",revision:a.body.revision}});
  expect(readFileSync(path,"utf8")).toBe(first);
  const holiday=Object.keys(VEHICLE_SPECS).find(isHolidayCar);
  for(const bad of [
   JSON.parse('{"constructor":{"weight":1}}'),JSON.parse('{"__proto__":{"weight":1}}'),
   {redHatchback:{weight:"1"}},{redHatchback:{weight:1,traffic:"false"}},
   {redHatchback:{weight:1,traffic:null}},{redHatchback:{weight:100001}},
   {speedboat:{weight:1}},{[holiday]:{weight:1}},
  ])expect(saveTrafficOverrides(path,bad,a.body.revision).status).toBe(400);
  expect(saveTrafficOverrides(path,{},null).status).toBe(400);
  expect(readFileSync(path,"utf8")).toBe(first);
  // An external whitespace-only edit changes the exact file revision too.
  writeFileSync(path,first+"\n");
  expect(saveTrafficOverrides(path,{},a.body.revision).status).toBe(409);
  const next=readTrafficOverrideState(path);
  expect(next.overrides).toEqual({redHatchback:{weight:0}});
  expect(next.revision).toBe(revision(path));
  // Legacy clients without revision may still write valid local data.
  expect(saveTrafficOverrides(path,{redHatchback:{weight:0},kittTransAm:{weight:2.5,traffic:true}}).status).toBe(200);
  expect(readdirSync(root)).toEqual(["fixture.js"]);
  const broken="not recognizable catalog\n";writeFileSync(path,broken);
  expect(()=>saveTrafficOverrides(path,{})).toThrow();
  expect(readFileSync(path,"utf8")).toBe(broken);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test("normal and legacy shared authoring route denies remote/disabled traffic read and write",async()=>{
 const root=mkdtempSync(join(tmpdir(),"traffic-guard-")),path=join(root,"fixture.js");
 writeFileSync(path,source);
 const run=(req,options={})=>handleVehicleAuthoringRequest(req,{enabled:true,remoteAddress:"127.0.0.1",trafficPath:path,...options});
 try{
  for(const method of ["GET","PUT"]){
   const body=method==="PUT"?{overrides:{redHatchback:{weight:1}}}:undefined;
   expect((await run(request(method,body),{enabled:false})).status).toBe(403);
   expect((await run(request(method,body),{remoteAddress:"203.0.113.4"})).status).toBe(403);
   expect((await run(request(method,body,{"x-forwarded-for":"203.0.113.4"}))).status).toBe(403);
   expect((await run(request(method,body,{},"http://rebind.example:5173"+TRAFFIC_POPULATION_ROUTE))).status).toBe(403);
  }
  const get=await run(request("GET"));
  expect(get.status).toBe(200);expect(get.headers.get("cache-control")).toBe("no-store");
  const current=await get.json();
  expect((await run(request("PUT",{overrides:{},expectedRevision:current.revision,pad:"x".repeat(66000)}))).status).toBe(400);
  expect(readFileSync(path,"utf8")).toBe(source);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test("actual normal dev server exposes traffic source and rejects stale second tab rather than losing edits",async()=>{
 const root=mkdtempSync(join(tmpdir(),"traffic-server-")),path=join(root,"fixture.js");
 writeFileSync(path,source);let game;
 try{
  game=await createGameServer({host:"127.0.0.1",port:0,databaseUrl:"",devMode:true,trustProxy:false,trafficCount:0,
    liveViceKeyStory:false,googleClientId:"",adminEmails:[],
    localDev:{checkout:{root,branch:"fixture"},trafficPopulationPath:path,reload:{inject:html=>html}}});
  const url=game.url+TRAFFIC_POPULATION_ROUTE;
  const initial=await (await fetch(url)).json();
  expect(initial.ok).toBe(true);
  const put=(overrides,expectedRevision)=>fetch(url,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({overrides,expectedRevision})});
  const [a,b]=await Promise.all([put({redHatchback:{weight:0}},initial.revision),put({kittTransAm:{weight:2,traffic:true}},initial.revision)]);
  expect([a.status,b.status].sort()).toEqual([200,409]);
  const ok=await (a.ok?a:b).json(),conflict=await (a.ok?b:a).json();
  expect(conflict).toMatchObject({ok:false,error:"revision_conflict",revision:ok.revision});
  const latest=await (await fetch(url)).json();expect(latest).toEqual(ok);
  expect(latest.revision).toBe(revision(path));
  const merged={...latest.overrides,redHatchback:{weight:0},kittTransAm:{weight:2,traffic:true}};
  const saved=await put(merged,latest.revision);
  expect(saved.status).toBe(200);
  expect((await saved.json()).overrides).toEqual(merged);
  expect((await fetch(url,{headers:{"x-forwarded-for":"203.0.113.5"}})).status).toBe(403);
  expect(readdirSync(root)).toEqual(["fixture.js"]);
 }finally{await game?.stop();rmSync(root,{recursive:true,force:true});}
},20000);
