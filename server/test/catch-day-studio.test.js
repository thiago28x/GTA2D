import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { createGameServer } from "../index.js";
import { createStore } from "../db/store.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import {
  CATCH_ID, CATCH_CARD, CATCH_ROUTE_KEY, isCatchApproach, newCatchRoute, normalizeCatchRoute, readCatchRoute,
} from "../../shared/catch-day-studio.js";
import { catchRun } from "../services/catch-day-studio.js";

test("the same draft round-trips and checks speed and passenger side",()=>{
  const route=newCatchRoute();
  route.drops[0].radius=6.25;
  route.plane.splice(2,0,{x:18,z:-79,altitude:13});
  const storage=new Map([[CATCH_ROUTE_KEY,JSON.stringify(route)]]);
  const saved=readCatchRoute({getItem:k=>storage.get(k)});
  expect(saved.drops[0].radius).toBe(6.25);
  expect(saved.plane[2]).toEqual({x:18,z:-79,altitude:13});
  saved.plane[2].drop=2;
  expect(normalizeCatchRoute(saved)).toBeNull();
  const boat={x:0,z:0,heading:0,speed:2};
  expect(isCatchApproach(boat,{x:-2,z:0,radius:4})).toBe(true);
  expect(isCatchApproach(boat,{x:2,z:0,radius:4})).toBe(false);
  expect(isCatchApproach({...boat,speed:12},{x:-2,z:0,radius:4})).toBe(false);
});

test("Studio-only boat run jumps, scoops all parcels and closes without story progress",async()=>{
  const server=await createGameServer({
    host:"127.0.0.1",port:0,store:createStore(),databaseUrl:"",maxPlayers:1,trafficCount:0,
    devMode:true,trustProxy:false,serveStatic:true,cpuSoftCapPct:101,cpuHardCapPct:101,
    enabledRegions:{"vice-key-1":true},localDev:{missionStudio:true,docksidePlaytest:true,wakeUpBroke:true,
      storyWorkshopPath:resolve(import.meta.dir,"../../data/missions/story-workshop.json"),
      checkout:{branch:"test"},reload:{inject:html=>html}},
  });
  let socket;
  try{
    const base=server.url+"/__mission-studio/";
    const catalog=await (await fetch(base+"catalog")).json();
    expect(catalog.missions.find(m=>m.id===CATCH_ID).steps).toHaveLength(5);
    expect(server.room.missions.makeRunner().runner.catalog.some(m=>m.id===CATCH_ID)).toBe(false);
    const {token,user}=await (await fetch(server.url+"/__dockside-playtest",{method:"POST"})).json();
    socket=new WebSocket(server.wsUrl+"?token="+token);
    await new Promise((res,rej)=>{
      const timer=setTimeout(()=>rej(Error("No Studio join")),5000);
      socket.addEventListener("open",()=>socket.send(JSON.stringify({type:C2S.JOIN,protocol:PROTOCOL_VERSION})));
      socket.addEventListener("error",rej,{once:true});
      socket.addEventListener("message",e=>{
        const msg=JSON.parse(e.data);
        if(msg.type!==S2C.WELCOME&&msg.type!==S2C.ERROR)return;
        clearTimeout(timer);
        if(msg.type===S2C.WELCOME)res();else rej(Error(JSON.stringify(msg)));
      });
    });
    const call=async body=>{
      const result=await fetch(base+"control",{method:"POST",body:JSON.stringify(body),
        headers:{"content-type":"application/json",authorization:"Bearer "+token}});
      return result.json();
    };
    const jump=stepId=>call({action:"jump",missionId:CATCH_ID,stepId,route:newCatchRoute()});
    const room=server.room,player=room.players.get(user.id);
    let oldId;
    for(const [i,step] of CATCH_CARD.steps.entries()){
      const result=await jump(step.id);
      if(!result.ok)throw Error(JSON.stringify(result));
      expect(result.state.player.mode).toBe("vehicle");
      expect(room.missions.offerFor(player)).toBeNull();
      expect(result.state.catchView.cargo).toBe(Math.max(0,i-1));
      if(oldId)expect(room.vehicles.get(oldId)).toBeFalsy();
      oldId=result.state.vehicle.id;
    }
    expect((await jump("launch")).ok).toBe(true);
    const draft=catchRun(player),boat=room.vehicles.get(draft.boatId);
    const advance=seconds=>{for(let i=0;i<Math.ceil(seconds*10);i++)room.docksidePlaytest.studioStep(room,.1);};
    boat.x+=8;advance(.1);
    expect(draft.stepIndex).toBe(1);
    for(const [i,p] of draft.route.drops.entries()){
      boat.x=p.x+2;boat.z=p.z;boat.heading=0;boat.speed=0;
      if(i===0){
        const id=player.vehicleId;
        player.vehicleId=null;
        advance(4);
        expect(draft.cargo).toBe(0);
        expect(draft.phase).toBe("Reboard the speedboat");
        player.vehicleId=id;
      }
      advance(10);
      expect(draft.cargo).toBe(i+1);
    }
    Object.assign(boat,{x:draft.route.finish.x,z:draft.route.finish.z,speed:0});
    advance(1);
    expect(draft.status).toBe("succeeded");
    expect(await server.store.getMissionProgress(user.id)).toEqual([]);
    expect((await jump("splash2")).state.catchView.cargo).toBe(1);
    expect((await call({action:"wreck"})).ok).toBe(true);
    advance(.1);
    expect(catchRun(player).status).toBe("failed");
    const land=newCatchRoute();land.drops[0]={x:0,z:0,radius:5};
    expect((await call({action:"jump",missionId:CATCH_ID,stepId:"splash1",route:land})).code).toBe("catch_route");
  }finally{socket?.close();await server.stop();}
},20000);
