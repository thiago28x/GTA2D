import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {createPlayerRoutes} from "../http/player-routes.js";
import {createAuthRoutes} from "../http/auth-routes.js";
import {createFeatureRequestRoutes} from "../http/feature-request-routes.js";
import {createGarageRoutes} from "../http/garage-routes.js";
import {createFriendRoutes} from "../http/friend-routes.js";
import {createLobbyRoutes} from "../http/lobby-routes.js";
import {createShopRoutes} from "../http/shop-routes.js";
import {privateHeaders} from "../http/util.js";
import {cleanStats} from "../../shared/player-stats.js";
import {titleForLevel} from "../../shared/crime-levels.js";
import {getRegion} from "../../shared/regions.js";

const cors={Vary:"Origin","Access-Control-Allow-Origin":"https://fixture.test"};
const auth={authenticate:async token=>token?{id:token,level:1}:null};
const req=(path,token="viewer",body)=>new Request("http://localhost"+path,{
  method:body===undefined?"GET":"POST",
  headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body===undefined?{}:{"Content-Type":"application/json"})},
  ...(body===undefined?{}:{body:JSON.stringify(body)}),
});
async function call(route,path,token,body){
  const request=req(path,token,body);return route(request,new URL(request.url),cors);
}
function privateResponse(response){
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("vary")).toBe("Origin, Authorization");
  expect(response.headers.get("access-control-allow-origin")).toBe("https://fixture.test");
}

for(const postgres of [false,true])test("public player projection preserves personalized response without account details "+(postgres?"PG":"Memory"),async()=>{
  const pg=postgres?await startDisposablePostgres():null,store=createStore({databaseUrl:pg?.databaseUrl??""});
  try{
    await store.init();
    for(const id of ["viewer","target","other"]){
      const result=await store.createAccount({id,username:"User_"+id,email:id+"@fixture.test",emailNorm:id+"@fixture.test",passwordHash:"dummy",playerMesh:"beach_surfer",attribution:{utmSource:"private-fixture"}});
      expect(result.ok).toBe(true);
    }
    await store.saveCrimeStats("target",{points:100,level:5,counters:{kills:3,missions:2,fares:1,arrests:4,escapes:5,carsStolen:6}});
    await store.bumpStats("target",{cashEarned:123,carsBought:2});
    await store.sendFriendRequest("viewer","target");await store.respondFriendRequest("target","viewer",true);
    const route=createPlayerRoutes({auth,store,getPresence:id=>id==="target"?{online:true,inGame:true,regionId:"vice-key-1"}:null});
    const target=await store.getUserById("target"),counters=await store.getCrimeCounters("target");
    const expected={
      userId:"target",username:target.username,level:target.level,title:titleForLevel(target.level),playerMesh:target.playerMesh,
      stats:{kills:counters.kills,carsStolen:counters.carsStolen,missions:counters.missions,fares:counters.fares,escapes:counters.escapes,arrests:counters.arrests,...cleanStats(await store.getStats("target"))},
      online:true,inGame:true,regionName:getRegion("vice-key-1").name,isFriend:true,isSelf:false,
    };
    const a=await call(route,"/players/target/profile","viewer");
    privateResponse(a);expect(await a.json()).toEqual(expected);
    const b=await call(route,"/players/target/profile","other");
    privateResponse(b);expect(await b.json()).toEqual({...expected,isFriend:false});
    expect(await (await call(route,"/players/target/profile","target")).json()).toEqual({...expected,isFriend:false,isSelf:true});
    expect((await call(route,"/players/%/profile")).status).toBe(404);
    expect((await call(route,"/players/%00/profile")).status).toBe(404);
    expect((await call(route,"/players/target/profile",null)).status).toBe(401);
    await store.setBan("target",true,"fixture");
    expect((await call(route,"/players/target/profile")).status).toBe(404);
  }finally{await store.close();await pg?.stop();}
},15000);

test("personal API and token/ticket responses are private no-store while public configuration/showcase stay public",async()=>{
  expect(privateHeaders({Vary:"Origin, Accept-Encoding","cache-control":"public, max-age=60"})).toEqual({
    Vary:"Origin, Accept-Encoding, Authorization","Cache-Control":"private, no-store",
  });
  const credentials=createAuthRoutes({auth:{...auth,googleClientId:"fixture-client",login:async()=>({ok:true,token:"fake-token",user:{id:"viewer"}})}});
  privateResponse(await call(credentials,"/auth/login",null,{email:"fixture@example.test",password:"fixturepassword"}));
  privateResponse(await call(credentials,"/me"));
  expect((await call(credentials,"/auth/config",null)).headers.get("cache-control")).toBeNull();

  const garages=createGarageRoutes({auth,store:{listGaragePropertyDeeds:async()=>[]},vehicleService:{getPlayerGarageState:async()=>({vehicles:[]})}});
  privateResponse(await call(garages,"/api/vehicles"));
  privateResponse(await call(garages,"/api/garages/home-access"));

  const registry={getPlayerQueueState:()=>null,getPlayerTicket:()=>({ticketId:"private-ticket",roomId:"room",regionId:"vice-key-1",expiresAt:Date.now()+1000}),
    getLobbyState:()=>({regions:[]}),requestJoin:()=>({ok:true,ticket:"private-ticket"}),cancelLobbyRequest:()=>({ok:true})};
  const lobby=createLobbyRoutes({auth,roomRegistry:registry});
  privateResponse(await call(lobby,"/lobby/status"));
  privateResponse(await call(lobby,"/lobby/join","viewer",{}));
  const friends=createFriendRoutes({auth,store:{listFriendProfiles:async()=>[]}});
  privateResponse(await call(friends,"/friends"));

  const features=createFeatureRequestRoutes({auth,store:{listFeatureRequests:async({viewerId})=>[{viewerId}]}});
  const anonymous=await call(features,"/features",null);
  expect(anonymous.headers.get("cache-control")).toBeNull();
  expect(anonymous.headers.get("vary")).toBe("Origin, Authorization");
  privateResponse(await call(features,"/features"));

  const shop=createShopRoutes({auth,store:{sql:{}},provider:null});
  const returned=await call(shop,"/api/shop/return");
  expect(returned.status).toBe(303);expect(returned.headers.get("location")).toBe("/payments.html");
  privateResponse(returned);
  const publicSeasonal=await call(shop,"/api/shop/seasonal",null);
  expect(publicSeasonal.headers.get("cache-control")).toBe("no-store");
  expect(publicSeasonal.headers.get("vary")).toBe("Origin");
});
