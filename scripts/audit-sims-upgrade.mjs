// Verify a prior game checkout can upgrade to the Sims branch without losing
// its existing deed, saved car, raised-trust contact, or bag items. Disposable
// PostgreSQL only: this script has no option to connect to a real database.
// Run: bun scripts/audit-sims-upgrade.mjs --baseline=/path/to/old/checkout
import assert from 'node:assert/strict';
import {realpath} from 'node:fs/promises';
import {resolve} from 'node:path';
import {startDisposablePostgres} from '../server/test/helpers/disposable-postgres.js';
import {createGameServer} from '../server/index.js';
import {C2S,S2C,PROTOCOL_VERSION} from '../shared/protocol.js';
import {extractDealershipsFromMap,DEALERSHIP_CATALOG} from '../shared/vehicle-ownership.js';
import {companionProfile} from '../shared/companions.js';
import {homeFurnitureSites} from '../shared/home-routines.js';
import {HOME_FRIDGE_ACTION} from '../shared/home-storage.js';

const arg=process.argv.find(x=>x.startsWith('--baseline='));
if(!arg)throw Error('Pass --baseline=/path/to/old/checkout (distinct, read-only source checkout)');
const baseline=await realpath(arg.slice(11));
const here=await realpath(new URL('..',import.meta.url).pathname);
if(baseline===here)throw Error('Baseline must be a distinct previous checkout');
const old=(await import(resolve(baseline,'server/index.js'))).createGameServer;
const oldRevision=Bun.spawnSync(['git','rev-parse','HEAD'],{cwd:baseline}).stdout.toString().trim();
const newRevision=Bun.spawnSync(['git','rev-parse','HEAD'],{cwd:here}).stdout.toString().trim();
const regionId='vice-key-1',npcId='companion:kandy';
const until=async(read,label)=>{for(let i=0;i<250;i++){const result=read();if(result)return result;await Bun.sleep(20)}throw Error('Timeout: '+label)};
const pg=await startDisposablePostgres();
let server,client,profile;
const boot=f=>f({databaseUrl:pg.databaseUrl,host:'127.0.0.1',port:0,trustProxy:false,devMode:true,trafficCount:0,liveViceKeyStory:false,cpuSoftCapPct:101,cpuHardCapPct:101});
async function http(path,body=null,token=profile?.token){
  const response=await fetch(server.url+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const value=await response.json();assert.equal(response.status,200,JSON.stringify(value));return value;
}
async function join(){
  const ws=new WebSocket(server.wsUrl+'?token='+encodeURIComponent(profile.token)),inbox=[];
  ws.onopen=()=>ws.send(JSON.stringify({type:C2S.JOIN,protocol:PROTOCOL_VERSION,regionId}));
  ws.onmessage=event=>inbox.push(JSON.parse(event.data));
  await until(()=>inbox.find(m=>m.type===S2C.WELCOME),'welcome');
  const player=await until(()=>{const p=server.room.players.get(profile.user.id);return p?.npcs?.ready&&p},'contact state');
  return {ws,player,inbox,send(m){ws.send(JSON.stringify(m))},since(){const start=inbox.length;return(match,label)=>until(()=>inbox.slice(start).find(match),label)}};
}
try{
  server=await boot(old);
  profile=await http('/auth/signup',{email:'sims_upgrade@test.dev',username:'sims_upgrade',password:'TestPassword123!'},null);
  const id=profile.user.id;
  await server.store.applyEconomyTx({playerId:id,idempotencyKey:'upgrade-cash-grant',deltaMoney:100000,reason:'test_grant'});
  await server.store.applyEconomyTx({playerId:id,idempotencyKey:'upgrade-mango-grant',itemId:'mango',deltaQty:2,reason:'test_grant'});
  client=await join();
  const properties=await http('/api/properties?regionId='+regionId);
  const listed=properties.properties.find(p=>!p.storyOnly && p.heatPrice===0 && p.modelId==='trailer_gulfstream');
  assert.ok(listed);
  const {deed}=await http('/api/properties/buy',{regionId,propertyId:listed.id,quoteVersion:listed.quoteVersion,idempotencyKey:'upgrade-deed'});
  const dealer=extractDealershipsFromMap(server.room.map)[0];assert.ok(dealer);
  Object.assign(client.player,{x:dealer.x,z:dealer.z,elevY:0});
  const {vehicle}=await http('/api/dealership/buy',{dealershipId:dealer.id,modelId:DEALERSHIP_CATALOG[0].modelId,garageId:listed.garageId,idempotencyKey:'upgrade-car',paint:'#d12a44'});
  assert.ok(vehicle.id);
  server.room.npcs.recordCompanion(client.player,companionProfile(npcId),'upgrade-trusted-ride','first_ride',8,16);
  await Promise.all(client.player.npcs.companionWrites.values());
  const contact=structuredClone(server.room.npcs.stateFor(client.player,npcId));
  const inventory=await server.store.getInventory(id);
  const afterPurchase=await http('/api/properties?regionId='+regionId);
  const oldCar=(await http('/api/vehicles?regionId='+regionId)).vehicles.find(v=>v.id===vehicle.id);
  assert.ok(oldCar?.status==='stored');
  client.ws.close();client=null;await server.stop();server=null;

  server=await boot(createGameServer);
  client=await join();
  const restoredProperties=await http('/api/properties?regionId='+regionId);
  assert.ok(restoredProperties.deeds.some(d=>d.id===deed.id));
  assert.equal(restoredProperties.money,afterPurchase.money);
  assert.equal(restoredProperties.totalCapacity,afterPurchase.totalCapacity);
  const restoredCar=(await http('/api/vehicles?regionId='+regionId)).vehicles.find(v=>v.id===vehicle.id);
  for(const key of ['id','modelId','garageId','status','paint'])assert.deepEqual(restoredCar[key],oldCar[key],key);
  assert.deepEqual(await server.store.getInventory(id),inventory);
  assert.deepEqual(server.room.npcs.stateFor(client.player,npcId),contact);
  const house=[...server.room.propertiesByDoor.values()].find(p=>p.id===listed.id);
  const point=server.room.doorsById.get(house.doorId);
  Object.assign(client.player,{x:point.x,z:point.z,elevY:point.elevY??0});
  let wait=client.since();client.send({type:C2S.INTERIOR_ENTER,doorId:point.doorId});
  await wait(m=>m.type===S2C.INTERIOR_STATE&&m.inside,'real owned-home entrance');
  assert.equal(client.player.interior.propertyAccess,'owner');
  const fridge=homeFurnitureSites(client.player.interior.type).find(s=>s.action.id==='fridge');assert.ok(fridge);
  Object.assign(client.player.interior.position,fridge.approach[0]);
  const txId='upgrade-fridge-put';wait=client.since();
  client.send({type:C2S.INTERIOR_TRANSACT,action:HOME_FRIDGE_ACTION,op:'put',itemId:'mango',txId,visitId:client.player.interior.visitId});
  const receipt=await wait(m=>m.type===S2C.INTERIOR_RESULT&&m.txId===txId,'fridge put');assert.equal(receipt.ok,true);
  assert.deepEqual(receipt.stored,[{itemId:'mango',quantity:1}]);
  assert.deepEqual(await server.store.getInventory(id),[{itemId:'mango',quantity:1}]);
  const requestId=crypto.randomUUID();wait=client.since();client.send({type:C2S.NPC_ACTION,action:'companion',sub:'invite_home',npcId,visitId:client.player.interior.visitId,requestId});
  const invite=await wait(m=>m.event==='home_invitation'&&m.requestId===requestId,'trusted contact accepted');assert.equal(invite.problem,null);
  server.room.companions.step(.05,Date.now()+4500);
  const guest=await until(()=>client.player.interior.cast.find(n=>n.companion),'guest actor');
  assert.equal(guest.npcId,npcId);
  assert.deepEqual(server.room.npcs.stateFor(client.player,npcId),contact);
  console.log(JSON.stringify({oldRevision,newRevision,disposablePostgres:true,results:['stable deed ID, balance and capacity','stable car ID, garage, status and paint','unchanged saved contact and bag','new refrigerator transfer via real WS','existing trusted contact successfully invited']},null,2));
}finally{client?.ws.close();if(server)await server.stop();await pg.stop()}
