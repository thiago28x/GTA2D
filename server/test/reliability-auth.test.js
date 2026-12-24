import { test, expect } from "bun:test";
import { createStore } from "../db/store.js";
import { createAuthService } from "../auth/auth-service.js";
import { createGameServer } from "../index.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";

for (const postgres of [false,true]) test("Google-only account appears once in admin search and password login is safe "+(postgres?"Postgres":"Memory"), async()=>{
  const pg=postgres?await startDisposablePostgres():null;
  const store=createStore({databaseUrl:pg?.databaseUrl ?? ""});
  try {
    await store.init();
    expect(store.mode).toBe(postgres?"postgres":"memory");
    const auth=createAuthService({store,googleClientId:"test",devMode:false,
      verifyGoogleToken:async()=>({ok:true,sub:"verified-sub",email:"google-only@gmail.com",emailVerified:true})});
    const result=await auth.loginWithGoogle({credential:"fixture",username:"GoogleOnly"});
    expect(result.ok).toBe(true);
    expect(result.user.email).toBe("google-only@gmail.com");
    const duplicate=await auth.loginWithGoogle({credential:"fixture"});
    expect(duplicate.user.id).toBe(result.user.id);
    const password=await auth.login({email:"google-only@gmail.com",password:"password123"});
    expect(password.status).toBe(401);
    expect((await auth.authenticate(result.token)).email).toBe("google-only@gmail.com");
    const listed=await store.listUsers({q:"google-only@gmail.com"});
    expect(listed.total).toBe(1);
    expect(listed.users).toHaveLength(1);
    expect(listed.users[0].id).toBe(result.user.id);
    expect((await store.listUsers({q:"GoogleOnly",limit:1,offset:1})).users).toHaveLength(0);
    expect((await store.listUsers({q:"GoogleOnly",limit:1,offset:1})).total).toBe(1);
  } finally { await store.close(); await pg?.stop(); }
},15000);

for (const postgres of [false,true]) test("admin user list sorts by last online and signup, default most recent online "+(postgres?"Postgres":"Memory"), async()=>{
  const pg=postgres?await startDisposablePostgres():null;
  const store=createStore({databaseUrl:pg?.databaseUrl ?? ""});
  try {
    await store.init();
    const auth=createAuthService({store,googleClientId:"test",devMode:false,
      verifyGoogleToken:async()=>({ok:true,sub:"unused",email:"unused@example.test",emailVerified:true})});
    const stamps={
      Aaa:{created:"2026-01-01T00:00:00.000Z",seen:"2026-03-01T00:00:00.000Z"},
      Bbb:{created:"2026-02-01T00:00:00.000Z",seen:null},
      Ccc:{created:"2026-03-01T00:00:00.000Z",seen:"2026-02-01T00:00:00.000Z"},
    };
    const labels=new Map();
    for(const [name,stamp] of Object.entries(stamps)){
      const res=await auth.signup({email:`sort${name.toLowerCase()}@example.test`,password:"password123",username:`Sort${name}`});
      expect(res.ok).toBe(true);
      labels.set(res.user.id,name);
      if(postgres) await store.sql.unsafe("UPDATE players SET created_at=$1,last_login_at=$2 WHERE id=$3",[stamp.created,stamp.seen,res.user.id]);
      else { const p=store.players.get(res.user.id); p.createdAt=stamp.created; p.lastLoginAt=stamp.seen; }
    }
    const order=async(sort,extra={})=>{ const r=await store.listUsers({q:"Sort",...extra,sort}); return {names:r.users.map(u=>labels.get(u.id)),total:r.total}; };
    expect((await order("online-desc")).names).toEqual(["Aaa","Ccc","Bbb"]);
    expect((await order()).names).toEqual(["Aaa","Ccc","Bbb"]);
    expect((await order("bogus")).names).toEqual(["Aaa","Ccc","Bbb"]);
    expect((await order("online-asc")).names).toEqual(["Ccc","Aaa","Bbb"]);
    expect((await order("signup-desc")).names).toEqual(["Ccc","Bbb","Aaa"]);
    expect((await order("signup-asc")).names).toEqual(["Aaa","Bbb","Ccc"]);
    expect(await order("online-desc",{limit:1,offset:1})).toEqual({names:["Ccc"],total:3});
  } finally { await store.close(); await pg?.stop(); }
},15000);

test("remote feature moderation requires verified operator even for legacy admin roles", async()=>{
  const srv=await createGameServer({port:0,databaseUrl:"",devMode:false,adminEmails:["boss@gmail.com"],trafficCount:0,colliders:[],parkedVehicles:[]});
  const post=(path,body,token,headers={})=>fetch(srv.url+path,{method:"POST",
    headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...headers},body:JSON.stringify(body)});
  try {
    const admin=await (await post("/auth/signup",{email:"boss@gmail.com",password:"password123",username:"FakeBoss"})).json();
    expect(admin.user.role).toBe("player"); // raw email cannot auto-promote on live server
    const login=await(await post("/auth/login",{email:"boss@gmail.com",password:"password123"})).json();
    expect(login.user.role).toBe("player");
    const player=await(await post("/auth/signup",{email:"fixture@example.test",password:"password123",username:"Fixture"})).json();
    const feature=await(await post("/features",{title:"Test report",textContent:"Test report",category:"bug"},player.token)).json();
    await srv.store.setRole(admin.user.id,"admin"); // legacy/manual role alone must not authorize remote moderation
    const req=await fetch(srv.url+"/features/"+feature.id,{method:"DELETE",headers:{
      Authorization:"Bearer "+admin.token,"X-Forwarded-For":"203.0.113.17",
    }});
    expect(req.status).toBe(403);
    const listing=await(await fetch(srv.url+"/features")).json();
    expect(listing).toHaveLength(1);
  } finally {await srv.stop();}
},10000);

import { createSessionTransports } from "../realtime/session-transports.js";
import { C2S,S2C,decodeMessage,encodeMessage,PROTOCOL_VERSION } from "../../shared/protocol.js";

test("recent session and account revocations fence upgrades already in flight",()=>{
  const registry=createSessionTransports(),now=Date.now();
  const socket=(sessionHash,id,authStartedAt)=>({data:{sessionHash,user:{id},authStartedAt}});
  const a=socket("hash-a","player",now-100);
  const b=socket("hash-b","player",now-100);
  expect(registry.register(a)).toBe(true);
  expect(registry.register(b)).toBe(true);
  expect(registry.revokeSession("hash-a")).toEqual([a]);
  expect(registry.register(socket("hash-a","player",now-100))).toBe(false);
  expect(registry.register(socket("hash-c","other",now-100))).toBe(true);
  expect(registry.revokePlayer("player")).toContain(b);
  expect(registry.register(socket("hash-d","player",now-100))).toBe(false);
  expect(registry.register(socket("hash-new","player",now+1000))).toBe(true);
});

function wsEvent(ws,type,predicate=()=>true) {
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{ws.removeEventListener(type,on);reject(Error("No "+type));},4000);
    function on(e){if(!predicate(e))return;clearTimeout(timer);ws.removeEventListener(type,on);resolve(e);}
    ws.addEventListener(type,on);
  });
}
async function connectWs(url) {
  const ws=new WebSocket(url);
  await wsEvent(ws,"open");
  return ws;
}
test("single-token logout closes matching lobby only; game session survives until own logout; ban revokes queue/ticket",async()=>{
  const srv=await createGameServer({port:0,databaseUrl:"",trafficCount:0,colliders:[],parkedVehicles:[]});
  const post=(path,body,token)=>fetch(srv.url+path,{method:"POST",
    headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
  let lobby,game,banLobby;
  try{
    const a=await(await post("/auth/signup",{email:"multi@example.test",password:"password123",username:"MultiSession"})).json();
    const b=await(await post("/auth/login",{email:"multi@example.test",password:"password123"})).json();
    game=await connectWs(srv.wsUrl+"?token="+b.token);
    const wel=wsEvent(game,"message",e=>decodeMessage(e.data)?.type===S2C.WELCOME);
    game.send(encodeMessage({type:C2S.JOIN,protocol:PROTOCOL_VERSION}));
    await wel;
    lobby=await connectWs(srv.lobbyWsUrl+"?token="+a.token);
    const lobbyClosed=wsEvent(lobby,"close");
    expect((await post("/auth/logout",{},a.token)).status).toBe(200);
    expect((await lobbyClosed).code).toBe(4001);
    const pong=wsEvent(game,"message",e=>decodeMessage(e.data)?.type===S2C.PONG);
    game.send(encodeMessage({type:C2S.PING,t:77}));
    expect(decodeMessage((await pong).data).t).toBe(77);
    expect(srv.room.players.size).toBe(1);
    const gameClosed=wsEvent(game,"close");
    expect((await post("/auth/logout",{},b.token)).status).toBe(200);
    expect((await gameClosed).code).toBe(4001);
    expect((await fetch(srv.url+"/me",{headers:{Authorization:"Bearer "+b.token}})).status).toBe(401);

    const c=await(await post("/auth/signup",{email:"ban-lobby@example.test",password:"password123",username:"BanLobby"})).json();
    banLobby=await connectWs(srv.lobbyWsUrl+"?token="+c.token);
    const ticket=await(await post("/lobby/join",{regionId:"vice-key-1"},c.token)).json();
    expect(ticket.status).toBe("admitted");
    const banClosed=wsEvent(banLobby,"close");
    expect((await post("/admin/users/"+c.user.id+"/ban",{})).status).toBe(200);
    expect((await banClosed).code).toBe(4001);
    expect(srv.roomRegistry.getPlayerTicket(c.user.id)).toBeNull();
  }finally{
    try{lobby?.close();game?.close();banLobby?.close();}catch{}
    await srv.stop();
  }
},15000);

import {sweepSessionTransports} from "../realtime/session-transports.js";

test("session sweep deduplicates tokens, fences a cross-process revocation, and never disconnects on DB failure",async()=>{
 const registry=createSessionTransports(),now=Date.now();
 const socket=(hash,id)=>({data:{sessionHash:hash,user:{id},authStartedAt:now-1}});
 const a=socket("active","p1"),b=socket("expired","p2"),c=socket("expired","p2"),d=socket("active","p1");
 for(const ws of [a,b,c,d])expect(registry.register(ws)).toBe(true);
 registry.remove(d);
 const closed=[],queries=[];
 await sweepSessionTransports({registry,close:ws=>{registry.remove(ws);closed.push(ws);},store:{
   getActiveSessionHashes:async hashes=>{queries.push(hashes);return new Set(["active"]);},
 }});
 expect(queries).toEqual([["active","expired"]]);
 expect(closed).toEqual([b,c]);
 expect(registry.register(socket("expired","p2"))).toBe(false);
 expect(registry.all()).toEqual([a]);
 await sweepSessionTransports({registry,close:ws=>closed.push(ws),store:{
   getActiveSessionHashes:async()=>{throw Error("temporary failure");},
 }});
 expect(registry.all()).toEqual([a]);
 expect(closed).toEqual([b,c]);
 expect(registry.revokePlayer("p1")).toEqual([a]);
});

for(const postgres of [false,true])test("batch session query rejects revoked, expired, banned and unknown tokens "+(postgres?"Postgres":"Memory"),async()=>{
 const pg=postgres?await startDisposablePostgres():null;
 const store=createStore({databaseUrl:pg?.databaseUrl??""});
 try{
  await store.init();expect(store.mode).toBe(postgres?"postgres":"memory");
  for(const id of ["active-player","banned-player"])
    await store.loadOrCreatePlayer({id,username:id,spawn:{x:0,z:0,heading:0},vehicleModel:"redHatchback"});
  const future=new Date(Date.now()+60000),past=new Date(Date.now()-60000);
  for(const [tokenHash,playerId,expiresAt] of [["active","active-player",future],["revoked","active-player",future],
    ["expired","active-player",past],["banned","banned-player",future]])
    await store.createSession({tokenHash,playerId,expiresAt:postgres&&tokenHash==="expired"?future:expiresAt});
  if(postgres)await store.sql`UPDATE auth_sessions SET created_at=now()-INTERVAL '2 minutes',
    expires_at=now()-INTERVAL '1 minute' WHERE token_hash='expired'`;
  await store.revokeSession("revoked");await store.setBan("banned-player",true);
  const active=await store.getActiveSessionHashes(["active","revoked","expired","banned","unknown","active"]);
  expect([...active]).toEqual(["active"]);
  expect(await store.getActiveSessionHashes([])).toEqual(new Set());
 }finally{await store.close();await pg?.stop();}
},15000);
