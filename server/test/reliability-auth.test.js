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
