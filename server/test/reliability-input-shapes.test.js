import { test, expect } from "bun:test";
import { createGameServer } from "../index.js";
import { cleanAttribution } from "../db/analytics-store.js";
import { verifyGoogleIdToken } from "../auth/providers/google-oidc.js";
import { PROTOCOL_VERSION } from "../../shared/protocol.js";

const toxic={toString:null,valueOf:null};
const jwtPart=value=>Buffer.from(JSON.stringify(value)).toString("base64url");

test("malformed attribution and JWT shapes are rejected without coercion or remote requests",async()=>{
  expect(cleanAttribution({utmCampaign:toxic,countryCode:toxic})).toMatchObject({utmCampaign:null,countryCode:null});
  expect(cleanAttribution({utmCampaign:" summer ",countryCode:" br "})).toMatchObject({utmCampaign:"summer",countryCode:"BR"});
  for(const [header,payload] of [[null,{}],[{alg:"RS256",kid:"fixture"},null],[{alg:"RS256",kid:toxic},{}]]){
    const r=await verifyGoogleIdToken(jwtPart(header)+"."+jwtPart(payload)+".AA","fixture");
    expect(r.error).toBe("invalid_google_token");
  }
});

function socketEvent(ws,type,predicate=()=>true){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{ws.removeEventListener(type,handle);reject(Error("Timed out "+type));},3000);
    function handle(event){if(!predicate(event))return;clearTimeout(timer);ws.removeEventListener(type,handle);resolve(event);}
    ws.addEventListener(type,handle);
  });
}
async function socket(srv,token){
  const ws=new WebSocket(srv.wsUrl+"?token="+token);
  await socketEvent(ws,"open");return ws;
}
const packet=e=>JSON.parse(e.data);

test("malformed account and gameplay payloads cannot crash or consume a JOIN",async()=>{
  const srv=await createGameServer({port:0,databaseUrl:"",liveViceKeyStory:false,trafficCount:0,colliders:[],parkedVehicles:[]});
  const post=(path,body,token)=>fetch(srv.url+path,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
  let ws;
  try{
    expect((await post("/auth/signup",{email:toxic,password:"password123"})).status).toBe(400);
    expect((await post("/auth/login",{email:toxic,password:"password123"})).status).toBe(401);
    for(const username of [12345,["arrayName"],toxic]){
      const r=await post("/auth/signup",{email:"input@fixture.test",password:"password123",username});
      expect(r.status).toBe(400);expect((await r.json()).error).toBe("invalid_username");
    }
    const r=await post("/auth/signup",{email:"input@fixture.test",password:"password123",username:"InputFixture",attribution:{utmSource:toxic}});
    expect(r.status).toBe(200);
    const {token,user}=await r.json();
    for(const username of [12345,["ChangeName"],toxic]){
      const setup=await post("/me/setup",{playerMesh:user.playerMesh,username},token);
      expect(setup.status).toBe(400);expect((await setup.json()).error).toBe("invalid_username");
    }
    for(const [field,value,code] of [["protocol",toxic,"PROTOCOL_MISMATCH"],["roomId",toxic,"bad_request"],["regionId",[], "bad_request"]]){
      ws=await socket(srv,token);
      const error=socketEvent(ws,"message",e=>packet(e).type==="error");
      const close=socketEvent(ws,"close");
      ws.send(JSON.stringify({type:"join",protocol:PROTOCOL_VERSION,[field]:value}));
      expect(packet(await error).code).toBe(code);
      expect((await close).code).toBe(1008);
      expect(srv.room.players.size).toBe(0);
    }
    ws=await socket(srv,token);
    const welcome=socketEvent(ws,"message",e=>packet(e).type==="welcome");
    ws.send(JSON.stringify({type:"join",protocol:String(PROTOCOL_VERSION)}));
    await welcome;
    const pong=socketEvent(ws,"message",e=>packet(e).type==="pong");
    ws.send(JSON.stringify({type:"chat",text:toxic}));
    ws.send(JSON.stringify({type:"chat",text:["not chat"]}));
    ws.send(JSON.stringify({type:"ping",t:42}));
    expect(packet(await pong).t).toBe(42);
    const chat=socketEvent(ws,"message",e=>packet(e).type==="chat");
    ws.send(JSON.stringify({type:"chat",text:"Valid chat"}));
    expect(packet(await chat).text).toBe("Valid chat");
    expect((await srv.store.listChatMessages(10)).map(row=>row.text)).toEqual(["Valid chat"]);
  }finally{ws?.close();await srv.stop();}
},15000);

test("active gameplay rejects structured scalars without consuming movement, changing vehicles, pickup or challenge state", async () => {
  const { sanitizeInput, C2S, VEHICLE_STATE } = await import("../../shared/protocol.js");
  const { dispatchActiveRoomAction } = await import("../realtime/active-room-actions.js");
  expect(sanitizeInput({seq:toxic,dt:toxic,azimuth:toxic,up:toxic})).toMatchObject({seq:0,up:false});
  expect(sanitizeInput({seq:"21",dt:"0.05",azimuth:"2.5"})).toMatchObject({seq:21,dt:.05,azimuth:2.5});
  const srv = await createGameServer({port:0,databaseUrl:"",liveViceKeyStory:false,trafficCount:0,colliders:[],parkedVehicles:[]});
  const clients = [];
  try {
    for (const n of [1,2]) {
      const r = await fetch(srv.url+"/auth/signup",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({email:"active"+n+"@fixture.test",username:"ActiveFixture"+n,password:"password123"})
      });
      expect(r.status).toBe(200);
      const {token,user}=await r.json();
      const ws=await socket(srv,token);
      clients.push({ws,user});
      const welcome=socketEvent(ws,"message",e=>packet(e).type==="welcome");
      ws.send(JSON.stringify({type:"join",protocol:PROTOCOL_VERSION}));
      await welcome;
    }
    const [{ws,user},{ws:otherWs,user:otherUser}]=clients;
    const p=srv.room.players.get(user.id), other=srv.room.players.get(otherUser.id);
    const car=srv.room.vehicles.spawnVehicle({modelId:"redHatchback",x:p.x,z:p.z,heading:p.heading,state:VEHICLE_STATE.PARKED});
    other.x=p.x+1;other.z=p.z;
    const initialMoney=p.money, initialSeq=p.lastReceivedSeq;
    const send=(payload)=>ws.send(JSON.stringify(payload));
    const bad = [
      {type:C2S.INPUT,seq:toxic,dt:.05,up:true},
      {type:C2S.INPUT,seq:Number.MAX_VALUE,dt:.05,up:true},
      {type:C2S.INPUT,seq:99,dt:toxic,up:true},
      {type:C2S.INPUT,seq:99,dt:.05,azimuth:[]},
      {type:C2S.INPUT,seq:99,dt:.05,up:[true]},
      {type:C2S.VEHICLE_ENTER,vehicleId:toxic},
      {type:C2S.VEHICLE_ENTER,vehicleId:[car.netId]},
      {type:C2S.INTERIOR_ENTER,doorId:toxic},
      {type:C2S.PICKUP_CLAIM,pickupId:toxic},
      {type:C2S.PLAYER_ACTION,action:toxic},
      {type:C2S.PLAYER_ACTION,action:"challenge",targetId:[other.id],kind:"race",stake:0},
      {type:C2S.PLAYER_ACTION,action:"challenge",targetId:other.id,kind:toxic,stake:0},
      {type:C2S.PLAYER_ACTION,action:"challenge",targetId:other.id,kind:"race",stake:toxic},
    ];
    for(const msg of bad)send(msg);
    const pong=socketEvent(ws,"message",e=>packet(e).type==="pong");
    send({type:"ping",t:17});expect(packet(await pong).t).toBe(17);
    expect(p.lastReceivedSeq).toBe(initialSeq);
    expect(p.vehicleId).toBeNull();
    expect(p.interior).toBeFalsy();
    expect(p.money).toBe(initialMoney);
    expect(srv.room.interactions.challenges.size).toBe(0);
    expect(srv.room.handleVehicleEnter(p.id,toxic).code).toBe("VEHICLE_NOT_FOUND");
    expect(srv.room.handleInteriorEnter(p.id,toxic).code).toBe("UNKNOWN_DOOR");
    expect((await srv.room.handlePickupClaim(p.id,toxic)).code).toBe("UNKNOWN_PICKUP");
    expect((await srv.room.interactions.handleAction(p.id,{action:"challenge",targetId:other.id,kind:"race",stake:toxic})).ok).toBe(false);
    // Valid legacy scalar still works, and rejects don't consume sequence.
    send({type:C2S.INPUT,seq:String(initialSeq+1),dt:"0.05",azimuth:"0",up:false});
    const validPong=socketEvent(ws,"message",e=>packet(e).type==="pong");
    send({type:"ping",t:18});await validPong;
    expect(p.lastReceivedSeq).toBe(initialSeq+1);
    expect(srv.room.handleVehicleEnter(p.id,String(car.netId)).ok).toBe(true);
    srv.room.handleVehicleExit(p.id);
    other.x=p.x+1;other.z=p.z;
    // A structured accept flag must not become a silent decline.
    const race=await srv.room.interactions.handleAction(p.id,{action:"challenge",targetId:other.id,kind:"race",stake:"0"});
    expect(race.ok).toBe(true);
    const c=[...srv.room.interactions.challenges.values()][0];
    expect(c.state).toBe("pending");
    otherWs.send(JSON.stringify({type:C2S.PLAYER_ACTION,action:"respond",challengeId:c.id,accept:toxic}));
    const otherPong=socketEvent(otherWs,"message",e=>packet(e).type==="pong");
    otherWs.send(JSON.stringify({type:"ping",t:19}));await otherPong;
    expect(c.state).toBe("pending");
    expect(await srv.room.interactions.handleAction(other.id,{action:"respond",challengeId:c.id,accept:false})).toMatchObject({ok:true});
    expect(srv.room.interactions.challenges.size).toBe(0);
    // Dispatcher catches both a synchronous exception and an asynchronous
    // rejection without waiting on or changing ordinary input order.
    const failures=[];
    const fixture={enqueueInput:()=>{throw TypeError("fixture");},handlePickupClaim:async()=>{throw Error("fixture");}};
    const capture=(type,error)=>failures.push([type,error.name]);
    expect(dispatchActiveRoomAction(fixture,"fixture",{type:C2S.INPUT},false,capture)).toBe(true);
    expect(dispatchActiveRoomAction(fixture,"fixture",{type:C2S.PICKUP_CLAIM},false,capture)).toBe(true);
    expect(dispatchActiveRoomAction(fixture,"fixture",{type:C2S.PING},false,capture)).toBe(false);
    await Promise.resolve();await Promise.resolve();
    expect(failures).toEqual([[C2S.INPUT,"TypeError"],[C2S.PICKUP_CLAIM,"Error"]]);
  } finally {
    for (const c of clients)c.ws.close();
    await srv.stop();
  }
},15000);
