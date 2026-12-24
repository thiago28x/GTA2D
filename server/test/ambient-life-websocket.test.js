import {expect,test} from "bun:test";
import {createGameServer} from "../index.js";
import {roomAmbientHabitats} from "../../shared/ambient-life-habitats.js";
import {C2S,PROTOCOL_VERSION,S2C,decodeMessage,encodeMessage} from "../../shared/protocol.js";

const regionId="vice-key-1";

async function findPacket(messages,predicate){
  for(let i=0;i<240;i++){
    const match=messages.find(predicate);
    if(match)return match;
    const error=messages.find(m=>m.type===S2C.ERROR);
    if(error)throw Error(error.code+":"+(error.message??"WebSocket error"));
    await Bun.sleep(20);
  }
  throw Error("Timed out waiting for an isolated room packet");
}

async function signIn(server,name){
  const res=await fetch(server.url+"/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({username:name,email:name.toLowerCase()+"@scenery.test.dev",password:"LocalFixture123!"})});
  expect(res.status).toBe(200);
  return res.json();
}

function connect(server,token){
  const ws=new WebSocket(server.wsUrl+"?token="+encodeURIComponent(token)+"&regionId="+regionId),messages=[];
  ws.addEventListener("message",({data})=>{
    const message=decodeMessage(data);
    if(message)messages.push(message);
  });
  ws.addEventListener("open",()=>ws.send(encodeMessage({type:C2S.JOIN,protocol:PROTOCOL_VERSION,regionId})));
  return {ws,messages};
}

function put(room,player,x,z){
  Object.assign(player,{x,z,speed:0,inputCredit:0,elevY:0});
  room.grid.upsert(player.id,x,z);
}

function findOutdoorRoutine(room,a,b){
  const people=room.police.people;
  const geometry=roomAmbientHabitats({map:room.map,colliders:room.colliders,doors:room.doors,
    buildingAnchors:room.buildingAnchors,beaches:people.beachFindRoutes.filter(p=>p.at(-1).distance>=10),
    population:people.authoredPopulation,authoredPeople:people.authoredPlan.people},room.reuseAmbientGeometry);
  for(const site of geometry.sites.filter(s=>["towel","beach","cafe","market"].includes(s.kind))){
    const view=[site.heading,site.heading+.76,site.heading+1.57,site.heading-1.57,site.heading+Math.PI]
      .map(heading=>({x:site.x+Math.sin(heading)*5.2,z:site.z+Math.cos(heading)*5.2}))
      .find(p=>geometry.canWalk(p.x,p.z));
    if(!view)continue;
    put(room,a,view.x,view.z);put(room,b,view.x+.1,view.z+.1);
    for(let n=0;n<480;n++){
      room.step(.05);
      if(n%4)continue;
      const present=people.npcs.find(npc=>npc.pose.startsWith("life:")&&npc.animPhase>0&&
        Math.hypot(a.x-npc.x,a.z-npc.z)<18&&room.police.visible(a,npc));
      if(present)return present;
    }
  }
}

test("two clients see the same actual routine; going into a shop ends only that client's outdoor stream",async()=>{
  const server=await createGameServer({host:"127.0.0.1",port:0,databaseUrl:"",devMode:true,
    liveViceKeyStory:false,trafficCount:0,cpuSoftCapPct:101,cpuHardCapPct:101});
  const clients=[];
  try{
    server.systemMonitor.setOverrideMetrics({rssMb:100,cpuPct:0,eventLoopLagMs:0,maxTickMs:0});
    for(const name of ["SceneryFirst","ScenerySecond"]){
      const account=await signIn(server,name), client=connect(server,account.token);
      clients.push({...client,id:account.user.id});
      await findPacket(client.messages,m=>m.type===S2C.WELCOME);
    }
    const [first,second]=clients, room=server.room;
    const a=room.players.get(first.id),b=room.players.get(second.id);
    expect(a&&b).toBeTruthy();
    clearInterval(room._tickTimer);clearInterval(room._snapshotTimer);
    room.getWorldTime=()=>.51;
    const actor=findOutdoorRoutine(room,a,b);
    expect(actor).toBeTruthy();
    function validateWire(m){return m.type===S2C.SNAPSHOT&&m.police.people?.some(row=>row[0]===actor.id&&row[5]===actor.pose);}
    a.nextPoliceTick=null;b.nextPoliceTick=null;
    room.broadcastSnapshots();
    const aa=await findPacket(first.messages,validateWire), bb=await findPacket(second.messages,validateWire);
    expect(aa.police.people.find(row=>row[0]===actor.id)).toEqual(bb.police.people.find(row=>row[0]===actor.id));
    expect(aa.police.people.find(row=>row[0]===actor.id)[5]).toMatch(/^life:/);

    const door=room.doors.find(d=>d.type==="grocery");
    expect(door).toBeTruthy();
    put(room,b,door.x,door.z);
    second.messages.length=0;
    second.ws.send(encodeMessage({type:C2S.INTERIOR_ENTER,doorId:door.doorId}));
    const visit=await findPacket(second.messages,m=>m.type===S2C.INTERIOR_STATE&&m.inside);
    expect(visit.interiorType).toBe("grocery");
    expect(b.interior?.visitId).toBe(visit.visitId);
    first.messages.length=0;second.messages.length=0;
    a.nextPoliceTick=null;b.nextPoliceTick=null;
    room.broadcastSnapshots();
    await findPacket(first.messages,validateWire);
    await Bun.sleep(65);
    expect(second.messages.some(m=>m.type===S2C.SNAPSHOT)).toBe(false);
    expect(second.messages.some(m=>m.event==="ambient_life_line")).toBe(false);
    expect(actor.pose).toMatch(/^life:/);
  }finally{
    for(const {ws} of clients)ws.close();
    await server.stop();
  }
},25000);
