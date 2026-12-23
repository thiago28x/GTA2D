import {test,expect} from "bun:test";
import {createGameServer} from "../index.js";
async function request(srv,path,token,body){
 const response=await fetch(srv.url+path,{method:body===undefined?"GET":"POST",headers:{...(token?{authorization:"Bearer "+token}:{}),"content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:response.status,body:await response.json(),cache:response.headers.get("cache-control")};
}
function observeLobby(srv,token){
 const ws=new WebSocket(srv.lobbyWsUrl+"?token="+encodeURIComponent(token));
 const events=[];
 ws.addEventListener("message",e=>events.push(JSON.parse(e.data)));
 return {ws,events};
}
async function until(pred){
 const stop=Date.now()+3500;
 while(!pred()&&Date.now()<stop)await Bun.sleep(10);
 if(!pred())throw Error("Timed out waiting for lobby event");
}
test("queue status, socket reconnect and explicit cancel preserve account intent",async()=>{
 const srv=await createGameServer({port:0,databaseUrl:"",trafficCount:0,maxPlayers:1,maxRooms:1,
   cpuSoftCapPct:101,cpuHardCapPct:101,ticketTtlMs:20000});
 let first,second;
 try{
  const a=(await request(srv,"/auth/signup",null,{email:"queue-a@fixture.test",password:"password123"})).body;
  const b=(await request(srv,"/auth/signup",null,{email:"queue-b@fixture.test",password:"password123"})).body;
  const reserve=await request(srv,"/lobby/join",a.token,{regionId:"vice-key-1"});
  expect(reserve.body.status).toBe("admitted");
  const queued=await request(srv,"/lobby/join",b.token,{regionId:"vice-key-1"});
  expect(queued.body.status).toBe("queued");
  const status=await request(srv,"/lobby/status",b.token);
  expect(status.body.queue).toMatchObject({regionId:"vice-key-1",position:1,status:"queued"});
  expect(status.body.activeTicket).toBeNull();
  expect(status.cache).toContain("no-store");
  first=observeLobby(srv,b.token);
  await until(()=>first.events.some(e=>e.type==="lobby_queue_update"));
  first.ws.close();
  await until(()=>srv.roomRegistry.queue[0]?.detachedUntil>0);
  expect(srv.roomRegistry.getPlayerQueueState(b.user.id)?.position).toBe(1);
  second=observeLobby(srv,b.token);
  await until(()=>second.events.some(e=>e.type==="lobby_queue_update"));
  expect(second.events.find(e=>e.type==="lobby_queue_update").position).toBe(1);
  const canceled=await request(srv,"/lobby/leave-queue",a.token,{});
  expect(canceled.body.canceledTicket).toBe(true);
  await until(()=>second.events.some(e=>e.type==="lobby_admitted"));
  const ticket=second.events.find(e=>e.type==="lobby_admitted").ticket;
  expect((await request(srv,"/lobby/status",b.token)).body.activeTicket.ticket).toBe(ticket);
  second.ws.send(JSON.stringify({type:"lobby_leave_queue"}));
  await until(()=>second.events.some(e=>e.type==="lobby_queue_left"));
  expect(second.events.find(e=>e.type==="lobby_queue_left").canceledTicket).toBe(true);
  expect((await request(srv,"/lobby/status",b.token)).body).toMatchObject({queue:null,activeTicket:null});
  expect(srv.roomRegistry.consumeTicket(ticket,b.user.id).ok).toBe(false);
  const malformed=await request(srv,"/lobby/join",b.token,{regionId:{toString:null}});
  expect(malformed.status).toBe(400);
 }finally{try{first?.ws.close();second?.ws.close();}catch{}await srv.stop();}
},10000);
