import {test,expect} from "bun:test";
import {mkdtempSync,readFileSync,writeFileSync,symlinkSync,readdirSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createGameServer} from "../index.js";
import {handleVehicleAuthoringRequest,isVehicleAuthoringRequest} from "../http/vehicle-authoring-routes.js";
import {saveVehiclePerformance,saveVehiclePrice,validateVehiclePerformancePayload,validateVehiclePricePayload,patchVehicleCatalogSource} from "../vehicle-performance-store.js";

const raw=readFileSync(new URL("../../shared/vehicle-catalog.js",import.meta.url),"utf8");
const payload={id:"redHatchback",maxSpeed:35.14};
const request=(path,body=payload,headers={},host="localhost:5173")=>new Request("http://"+host+path,{
 method:"PUT",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(body)
});
const perf="/__save-vehicle-performance",price="/__save-vehicle-price";

test("strict numeric authoring payloads reject coercion, preserve explicit zero and valid clamps/rounding",()=>{
 for(const invalid of [null,"35",true,[],{},Infinity,NaN]){
  expect(validateVehiclePerformancePayload({id:payload.id,maxSpeed:invalid}).ok).toBe(false);
  expect(validateVehiclePricePayload({id:payload.id,price:invalid}).ok).toBe(false);
 }
 expect(validateVehiclePerformancePayload({id:payload.id,maxSpeed:0,accel:-1}).values).toEqual({maxSpeed:0,accel:0});
 expect(validateVehiclePerformancePayload(payload).values).toEqual({maxSpeed:35.1});
 expect(validateVehiclePricePayload({id:payload.id,price:1234.6}).values).toEqual({price:1235});
});

test("shared normal/legacy authoring handler gates host, peer, proxy, origin, body size and atomically writes fixture",async()=>{
 const root=mkdtempSync(join(tmpdir(),"vehicle-authoring-fixture-")),file=join(root,"vehicle-catalog.js");
 writeFileSync(file,raw);
 const run=(req,opts={})=>handleVehicleAuthoringRequest(req,{enabled:true,remoteAddress:"127.0.0.1",catalogPath:file,...opts});
 try{
  for(const path of [perf,price]){
   const value=path===perf?payload:{id:payload.id,price:5555};
   for(const [req,opts] of [
     [request(path,value),{enabled:false}],
     [request(path,value),{remoteAddress:"192.0.2.4"}],
     [request(path,value,{},"rebind.example:5173"),{}],
     [request(path,value,{"X-Forwarded-For":"203.0.113.4"}),{}],
     [request(path,value,{Origin:"https://outside.example"}),{}],
     [request(path,value,{"Sec-Fetch-Site":"cross-site"}),{}],
   ])expect((await run(req,opts)).status).toBe(403);
   expect((await run(request(path,{...value,overflow:"x".repeat(17000)}))).status).toBe(400);
   expect((await run(new Request("http://localhost:5173"+path,{method:"PUT",body:"{"}))).status).toBe(400);
  }
  expect(readFileSync(file,"utf8")).toBe(raw);
  expect(isVehicleAuthoringRequest(request(perf))).toBe(true);
  expect(await run(new Request("http://localhost:5173/unrelated"))).toBeNull();
  const [p,v]=await Promise.all([run(request(price,{id:payload.id,price:5555.6},{Origin:"http://localhost:5173"})),run(request(perf,payload))]);
  expect(p.status).toBe(200);expect(v.status).toBe(200);
  expect(readFileSync(file,"utf8")).toBe(patchVehicleCatalogSource(raw,payload.id,{price:5556,maxSpeed:35.1}));
  expect(readdirSync(root)).toEqual(["vehicle-catalog.js"]);
  // Failed writer must leave the target intact and unlock subsequent saves.
  let blocked=root;
  if (process.platform !== "win32") { blocked=join(root,"link.js");symlinkSync(file,blocked); }
  const before=readFileSync(file,"utf8");
  await expect(saveVehiclePerformance(blocked,{id:payload.id,accel:20})).rejects.toThrow();
  expect(readFileSync(file,"utf8")).toBe(before);
  expect((await saveVehiclePrice(file,{id:payload.id,price:4444})).ok).toBe(true);
  expect(readFileSync(file,"utf8")).toBe(patchVehicleCatalogSource(before,payload.id,{price:4444}));
 }finally{rmSync(root,{recursive:true,force:true});}
});

test("actual normal dev server permits guarded fixture writes, production or proxy mode denies even loopback",async()=>{
 const root=mkdtempSync(join(tmpdir(),"vehicle-authoring-route-")),file=join(root,"vehicle-catalog.js");
 writeFileSync(file,raw);let game;
 const config={host:"127.0.0.1",port:0,databaseUrl:"",trafficCount:0,liveViceKeyStory:false,googleClientId:"",adminEmails:[]};
 const send=(path,body=payload,headers={})=>fetch(game.url+path,{method:"PUT",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(body)});
 try{
  for (const [devMode,trustProxy] of [[false,false],[true,true],[true,false]]){
   game=await createGameServer({...config,devMode,trustProxy,localDev:{checkout:{root,branch:"fixture"},vehicleCatalogPath:file,reload:{inject:html=>html}}});
   if(!devMode||trustProxy){
    expect((await send(perf)).status).toBe(403);
    expect((await send(price,{id:payload.id,price:4444})).status).toBe(403);
    expect(readFileSync(file,"utf8")).toBe(raw);
   }else{
    expect((await send(perf,{id:payload.id,maxSpeed:null})).status).toBe(400);
    expect((await send(perf,payload,{Origin:"https://outside.example"})).status).toBe(403);
    expect((await send(perf)).status).toBe(200);
    expect(readFileSync(file,"utf8")).toBe(patchVehicleCatalogSource(raw,payload.id,{maxSpeed:35.1}));
   }
   await game.stop();game=null;
  }
  game=await createGameServer({...config,devMode:true,trustProxy:false});
  // Invalid vehicle payload additionally ensures a regression cannot write
  // a real catalog when testing absence of a local authoring capability.
  expect((await send(perf,{id:"fixture-no-such-car",maxSpeed:35})).status).toBe(403);
  expect((await send(price,{id:"fixture-no-such-car",price:5555})).status).toBe(403);
 }finally{await game?.stop();rmSync(root,{recursive:true,force:true});}
},20000);
