import {expect,test} from "bun:test";
import {createGameServer} from "../index.js";
import {PROTOCOL_VERSION} from "../../shared/protocol.js";

async function request(srv,path,token,body){
  const r=await fetch(srv.url+path,{
    method:body===undefined?"GET":"POST",
    headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),
  });
  return {status:r.status,body:await r.json()};
}
async function until(fn){
  const stop=Date.now()+4000;
  while(!fn()&&Date.now()<stop)await Bun.sleep(10);
  if(!fn())throw Error("Timed out waiting for queue/socket state");
}
function observe(url){
  const ws=new WebSocket(url),events=[];
  ws.addEventListener("message",e=>events.push(JSON.parse(String(e.data))));
  return {ws,events};
}
async function join(srv,token,ticket){
  const socket=observe(srv.wsUrl+"?"+new URLSearchParams({
    token,ticket:ticket.ticket,roomId:ticket.roomId,regionId:ticket.regionId,
  }));
  await until(()=>socket.ws.readyState===WebSocket.OPEN);
  socket.ws.send(JSON.stringify({type:"join",protocol:PROTOCOL_VERSION}));
  await until(()=>socket.events.some(msg=>msg.type==="welcome"));
  return socket;
}

test("HTTP and in-game friend queues lease detached intents, renew fallback polling and survive game to lobby transition",async()=>{
  const srv=await createGameServer({port:0,databaseUrl:"",trafficCount:0,liveViceKeyStory:false,
    maxPlayers:1,maxRooms:2,cpuSoftCapPct:101,cpuHardCapPct:101,ticketTtlMs:60000});
  const sockets=[];
  try{
    const a=(await request(srv,"/auth/signup",null,{email:"origin-a@fixture.test",password:"password123",username:"OriginAlpha"})).body;
    const b=(await request(srv,"/auth/signup",null,{email:"origin-b@fixture.test",password:"password123",username:"OriginBravo"})).body;
    expect((await request(srv,"/friends/request",a.token,{userId:b.user.id})).body.status).toBe("pending");
    // Invalid accept must not become a rejection and destroy the invite.
    for(const accept of [{toString:null},[true],1,"true",null]){
      expect((await request(srv,"/friends/respond",b.token,{userId:a.user.id,accept})).status).toBe(400);
    }
    expect((await request(srv,"/friends",b.token)).body.incoming.map(f=>f.userId)).toEqual([a.user.id]);
    expect((await request(srv,"/friends/respond",b.token,{userId:a.user.id,accept:true})).body.status).toBe("accepted");

    const aTicket=(await request(srv,"/lobby/join",a.token,{regionId:"vice-key-1"})).body;
    const activeA=await join(srv,a.token,aTicket);sockets.push(activeA.ws);
    const bTicket=(await request(srv,"/lobby/join",b.token,{regionId:"vice-key-1"})).body;
    const activeB=await join(srv,b.token,bTicket);sockets.push(activeB.ws);
    expect(aTicket.roomId).not.toBe(bTicket.roomId);
    const requested=await request(srv,"/friends/join",a.token,{userId:b.user.id});
    expect(requested.body).toMatchObject({status:"queued",position:1});
    const getEntry=()=>srv.roomRegistry.queue.find(e=>e.playerId===a.user.id);
    const first=getEntry(),at=first.enqueuedAt;
    expect(first.detachedUntil).toBeGreaterThan(Date.now());
    expect(first.preferredRoomId).toBe(bTicket.roomId);
    // Ordinary gameplay disconnect preserves strict target/position but
    // resets the grace so the lobby has time to launch.
    first.detachedUntil=Date.now()+1000;
    activeA.ws.close();
    await until(()=>!srv.roomRegistry.getRoom(aTicket.roomId).players.has(a.user.id));
    expect(getEntry()).toBe(first);
    expect(first.detachedUntil-Date.now()).toBeGreaterThan(20000);
    expect(first.enqueuedAt).toBe(at);
    // HTTP-only fallback polls before expiry renew the same intent.
    first.detachedUntil=Date.now()+1000;
    const status=(await request(srv,"/lobby/status",a.token)).body;
    expect(status.queue).toMatchObject({position:1,status:"queued"});
    expect(first.detachedUntil-Date.now()).toBeGreaterThan(20000);
    expect(first.enqueuedAt).toBe(at);
    const lobby=observe(srv.lobbyWsUrl+"?token="+encodeURIComponent(a.token));sockets.push(lobby.ws);
    await until(()=>lobby.events.some(e=>e.type==="lobby_queue_update"));
    expect(lobby.events.find(e=>e.type==="lobby_queue_update").position).toBe(1);
    expect(first.detachedUntil).toBeNull();
    expect(first.enqueuedAt).toBe(at);
    lobby.ws.close();
    await until(()=>first.detachedUntil>0);
    // At the deadline the abandoned intent must disappear, with no ticket
    // granted. No real 30s wait in this deterministic fixture.
    first.detachedUntil=Date.now()-1;
    srv.roomRegistry.processQueue();
    expect(getEntry()).toBeUndefined();
    expect(srv.roomRegistry.getPlayerTicket(a.user.id)).toBeNull();

    // Attach lobby before the active socket closes (navigation race):
    // the old game close must not put the live lobby back on a lease.
    const again=(await request(srv,"/lobby/join",a.token,{regionId:"vice-key-1"})).body;
    const activeAgain=await join(srv,a.token,again);sockets.push(activeAgain.ws);
    const liveLobby=observe(srv.lobbyWsUrl+"?token="+encodeURIComponent(a.token));sockets.push(liveLobby.ws);
    await until(()=>liveLobby.events.some(e=>e.type==="lobby_state"));
    const queuedWhileAttached=await request(srv,"/friends/join",a.token,{userId:b.user.id});
    expect(queuedWhileAttached.body.status).toBe("queued");
    const attached=getEntry();
    expect(attached.detachedUntil).toBeNull();
    activeAgain.ws.close();
    await until(()=>!srv.roomRegistry.getRoom(again.roomId).players.has(a.user.id));
    expect(getEntry()).toBe(attached);
    expect(attached.detachedUntil).toBeNull();
    expect((await request(srv,"/lobby/leave-queue",a.token,{})).body.removed).toBe(true);
    expect(getEntry()).toBeUndefined();

    expect((await request(srv,"/friends/remove",b.token,{userId:a.user.id})).body.removed).toBe(true);
    expect((await request(srv,"/friends/request",a.token,{userId:b.user.id})).body.status).toBe("pending");
    expect((await request(srv,"/friends/respond",b.token,{userId:a.user.id,accept:false})).status).toBe(200);
    expect((await request(srv,"/friends",b.token)).body.incoming).toEqual([]);
  }finally{for(const ws of sockets)try{ws.close();}catch{}await srv.stop();}
},20000);

test("HTTP-only lobby queue begins with grace and status renews; expired queue never becomes a ticket",async()=>{
  const srv=await createGameServer({port:0,databaseUrl:"",trafficCount:0,liveViceKeyStory:false,
    maxPlayers:1,maxRooms:1,cpuSoftCapPct:101,cpuHardCapPct:101,ticketTtlMs:60000});
  try{
    const a=(await request(srv,"/auth/signup",null,{email:"http-a@fixture.test",password:"password123",username:"HttpAlpha"})).body;
    const b=(await request(srv,"/auth/signup",null,{email:"http-b@fixture.test",password:"password123",username:"HttpBravo"})).body;
    expect((await request(srv,"/lobby/join",a.token,{regionId:"vice-key-1"})).body.status).toBe("admitted");
    expect((await request(srv,"/lobby/join",b.token,{regionId:"vice-key-1"})).body.status).toBe("queued");
    const q=srv.roomRegistry.queue[0],enqueuedAt=q.enqueuedAt;
    expect(q.detachedUntil-Date.now()).toBeGreaterThan(20000);
    q.detachedUntil=Date.now()+1000;
    expect((await request(srv,"/lobby/status",b.token)).body.queue.position).toBe(1);
    expect(q.detachedUntil-Date.now()).toBeGreaterThan(20000);
    q.detachedUntil=Date.now()+1000;
    expect((await request(srv,"/lobby/join",b.token,{regionId:"vice-key-1"})).body.position).toBe(1);
    expect(q.enqueuedAt).toBe(enqueuedAt);
    expect(q.detachedUntil-Date.now()).toBeGreaterThan(20000);
    q.detachedUntil=Date.now()-1;
    await request(srv,"/lobby/leave-queue",a.token,{});
    expect(srv.roomRegistry.queue.length).toBe(0);
    expect(srv.roomRegistry.getPlayerTicket(b.user.id)).toBeNull();
  }finally{await srv.stop();}
},15000);
