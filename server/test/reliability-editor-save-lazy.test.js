import {test,expect} from "bun:test";
import {mkdtempSync,copyFileSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRegionMapLoader} from "../world/map-loader.js";
import {createGameServer} from "../index.js";

function joinGame(server,token,admitted){
  const params=new URLSearchParams({token,ticket:admitted.ticket,regionId:admitted.regionId,roomId:admitted.roomId});
  const ws=new WebSocket(server.wsUrl+"?"+params);
  const result=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error("JOIN timeout")),4000);
    ws.addEventListener("open",()=>ws.send(JSON.stringify({type:"join",protocol:2})),{once:true});
    ws.addEventListener("message",event=>{
      const message=JSON.parse(event.data);
      if(message.type==="welcome"||message.type==="error"){
        clearTimeout(timer);resolve(message);
      }
    });
    ws.addEventListener("error",()=>{clearTimeout(timer);reject(Error("Socket error"));},{once:true});
  });
  return {ws,result};
}

test("healthy local autosaves defer pinned room rebuild; next admission uses newest authored revision, not stale ticket",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"editor-lazy-save-")),regionId="vice-key-1";
  const file=join(dir,regionId+".json");
  copyFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url),file);
  const source=createRegionMapLoader({mapsDir:dir,warn:()=>{}});
  let server,staleWs,liveWs;
  try{
    server=await createGameServer({host:"127.0.0.1",port:0,databaseUrl:"",mapSource:source,
      liveViceKeyStory:false,devMode:true,trustProxy:false,trafficCount:0,googleClientId:"",adminEmails:[],
      localDev:{checkout:{branch:"editor-fixture"},reload:{inject:html=>html}}});
    server.systemMonitor.setOverrideMetrics({rssMb:100,cpuPct:0,eventLoopLagMs:0,maxTickMs:0});
    const raw=JSON.parse(readFileSync(file,"utf8")),entry=server.roomRegistry.getRoomEntry(regionId);
    const save=async name=>{
      raw.name=name;
      const response=await fetch(server.url+"/__save-map/"+regionId,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(raw)});
      expect(response.status,await response.clone().text()).toBe(200);
      expect(source.load(regionId,{strict:true}).name).toBe(name);
    };
    await save("Fixture first change");
    await save("Fixture second change");
    expect(server.roomRegistry.getRoomEntry(regionId)).toBe(entry);
    expect(server.roomRegistry.canJoinRoomMap(entry)).toBe(false);
    expect((await fetch(server.url+"/health")).status).toBe(200);
    const signup=await fetch(server.url+"/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({email:"editor-lazy@fixture.test",username:"EditorLazy",password:"fixturePassword123"})});
    const {token}=await signup.json();expect(signup.status).toBe(200);
    const reserve=async()=>{
      const response=await fetch(server.url+"/lobby/join",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({regionId})});
      expect(response.status).toBe(200);return response.json();
    };
    const first=await reserve(),rebuilt=server.roomRegistry.getRoomEntry(regionId);
    expect(first.status).toBe("admitted");expect(rebuilt).not.toBe(entry);
    expect(rebuilt.room.map.name).toBe("Fixture second change");
    // A ticket issued before the next edit must not admit into stale layout.
    await save("Fixture third change");
    expect(server.roomRegistry.getRoomEntry(regionId)).toBe(rebuilt);
    const stale=joinGame(server,token,first);staleWs=stale.ws;
    expect(await stale.result).toMatchObject({type:"error",code:"MAP_UNAVAILABLE"});
    expect(rebuilt.room.players.size).toBe(0);
    const fresh=await reserve(),latest=server.roomRegistry.getRoomEntry(regionId);
    expect(latest.room.map.name).toBe("Fixture third change");
    const live=joinGame(server,token,fresh);liveWs=live.ws;
    expect(await live.result).toMatchObject({type:"welcome",regionId});
    expect(latest.room.players.size).toBe(1);
  }finally{try{staleWs?.close();liveWs?.close();}catch{}await server?.stop();rmSync(dir,{recursive:true,force:true});}
},20000);
