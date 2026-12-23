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
