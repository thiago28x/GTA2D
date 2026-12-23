import { expect, test } from "bun:test";
import { RoomRegistry } from "../services/room-registry.js";
import { createStore } from "../db/store.js";

function fakeRegistry(maxPlayers = 1) {
  let healthy = true;
  const registry = new RoomRegistry({
    store:createStore(),
    config:{ maxPlayers, ticketTtlMs:150, emptyRoomTtlMs:10000 },
    systemMonitor:{
      canAdmitPlayer:() => ({ok:healthy,reason:"busy"}),
      canSpinRoom:() => ({ok:true}),
      getMetrics:() => ({canAdmitPlayer:{ok:healthy},canSpinRoom:{ok:true}}),
    },
    defaultRoomOptions:{trafficCount:0},
  });
  return {registry, healthy:value => {healthy=value;}};
}

test("queued players get admitted after capacity recovers without ticket expiry or disconnect", async () => {
  const {registry, healthy} = fakeRegistry();
  try {
    healthy(false);
    const request = registry.requestJoin({playerId:"waiting", regionId:"vice-key-1"});
    expect(request.status).toBe("queued");
    registry.start();
    healthy(true);
    const deadline=Date.now()+1500;
    while (!registry.getPlayerTicket("waiting") && Date.now()<deadline) await Bun.sleep(10);
    expect(registry.getPlayerTicket("waiting")).toBeTruthy();
    expect(registry.queue).toHaveLength(0);
  } finally { await registry.stop(); }
});

test("a full friend's room doesn't block ordinary joins; friend leaves/revocation retire stale queue and tickets", async () => {
  const {registry}=fakeRegistry();
  try {
    const full=registry.createRoom("vice-key-1").room;
    const free=registry.createRoom("vice-key-1").room;
    // Register through the room's normal player path so presence and saves
    // are real, but this isn't a live database.
    await full.addPlayer({id:"friend",username:"Friend"});
    const events=[];
    const strict=registry.requestJoin({playerId:"strict",regionId:"vice-key-1",preferredRoomId:full.roomId,
      spawnNearPlayerId:"friend",strictPreferredRoom:true,notifyFn:e=>events.push(e)});
    expect(strict.status).toBe("queued");
    expect(registry.requestJoin({playerId:"ordinary",regionId:"vice-key-1"}).status).toBe("queued");
    const admitted=registry.processQueue();
    expect(admitted.map(p=>p.playerId)).toEqual(["ordinary"]);
    expect(admitted[0].roomId).toBe(free.roomId);
    expect(registry.queue.map(p=>p.playerId)).toEqual(["strict"]);
    await full.removePlayer("friend");
    registry.processQueue();
    expect(registry.queue).toHaveLength(0);
    expect(registry.getPlayerTicket("strict")).toBeNull();
    expect(events.some(e=>e.code==="friend_offline")).toBe(true);

    full.maxPlayers=2;
    await full.addPlayer({id:"friend",username:"Friend"});
    // An ordinary ticket to the room shouldn't be reused for a friend join;
    // the latter carries a private spawn-near intent.
    const ordinary=registry.requestJoin({playerId:"ticket",regionId:"vice-key-1",preferredRoomId:full.roomId});
    const friend=registry.requestJoin({playerId:"ticket",regionId:"vice-key-1",preferredRoomId:full.roomId,
      spawnNearPlayerId:"friend",strictPreferredRoom:true});
    expect(friend.ticket).not.toBe(ordinary.ticket);
    expect(registry.getPlayerTicket("ticket").spawnNearPlayerId).toBe("friend");
    registry.revokeFriendAccess("ticket","friend");
    expect(registry.getPlayerTicket("ticket")).toBeNull();

    const final=registry.requestJoin({playerId:"ticket",regionId:"vice-key-1",preferredRoomId:full.roomId,
      spawnNearPlayerId:"friend",strictPreferredRoom:true});
    await full.removePlayer("friend");
    expect(registry.consumeTicket(final.ticket,"ticket").ok).toBe(false);
  } finally { await registry.stop(); }
});

test("lobby snapshot uses cheap occupancy metrics and queue positions retain exact format", async () => {
  const {registry,healthy}=fakeRegistry();
  try {
    const {room}=registry.createRoom("vice-key-1");
    room.getStats=()=>{throw Error("Full telemetry should not be used by lobby");};
    expect(registry.getLobbyState(1).rooms[0].roomId).toBe(room.roomId);
    healthy(false);
    const notices=[];
    for(const [playerId,regionId] of [["first","vice-key-1"],["second","mangrove-bay-2"],["third","vice-key-1"]]) {
      registry.requestJoin({playerId,regionId,level:5,notifyFn:payload=>notices.push({playerId,...payload})});
    }
    registry._notifyQueuePositions();
    expect(notices.map(n=>[n.playerId,n.position,n.queueLength,n.regionPosition,n.regionQueueLength]))
      .toEqual([["first",1,3,1,2],["second",2,3,1,1],["third",3,3,2,2]]);
  } finally { await registry.stop(); }
});

test("explicit cancellation revokes an unconsumed admission and never a consumed ticket",async()=>{
 const {registry,healthy}=fakeRegistry();
 try{
  healthy(false);
  const notices=[];
  expect(registry.requestJoin({playerId:"waiting",regionId:"vice-key-1"}).status).toBe("queued");
  registry.detachQueueNotifier("waiting");
  expect(registry.getPlayerQueueState("waiting")).toMatchObject({status:"queued",position:1,queueLength:1});
  registry.attachQueueNotifier("waiting",payload=>notices.push(payload));
  expect(notices[0]).toMatchObject({type:"lobby_queue_update",position:1,regionId:"vice-key-1"});
  healthy(true);registry.processQueue();
  const ticket=registry.getPlayerTicket("waiting");
  expect(ticket).toBeTruthy();
  expect(registry.cancelLobbyRequest("waiting")).toEqual({ok:true,removed:false,canceledTicket:true});
  expect(registry.getPlayerTicket("waiting")).toBeNull();
  expect(registry.consumeTicket(ticket.ticketId,"waiting").ok).toBe(false);
  const another=registry.requestJoin({playerId:"waiting",regionId:"vice-key-1"});
  expect(registry.consumeTicket(another.ticket,"waiting").ok).toBe(true);
  expect(registry.cancelLobbyRequest("waiting")).toEqual({ok:true,removed:false,canceledTicket:false});
  healthy(false);
  registry.requestJoin({playerId:"gone",regionId:"vice-key-1"});
  registry.detachQueueNotifier("gone");
  registry.queue[0].detachedUntil=Date.now()-1;
  registry.processQueue();
  expect(registry.getPlayerQueueState("gone")).toBeNull();
 }finally{await registry.stop();}
});

test("shared lobby overview counts active reservations once and preserves individualized story gates",async()=>{
 const {registry}=fakeRegistry(4);
 try{
  const r=registry.createRoom("vice-key-1").room;
  registry.getPendingCountsForLobby=()=>new Map([[r.roomId,2]]);
  registry.issueTicket({playerId:"ticket-a",roomId:r.roomId,regionId:r.regionId});
  const expired=registry.issueTicket({playerId:"ticket-old",roomId:r.roomId,regionId:r.regionId});
  expired.expiresAt=Date.now()-1;
  const overview=registry.createLobbyOverview();
  expect(overview.rooms[0].occupied).toBe(3);
  const a=registry.getLobbyState(1,false,overview),b=registry.getLobbyState(50,true,overview);
  expect(a.rooms).toEqual(b.rooms);
  expect(a.server).toEqual(b.server);
  expect(a.regions.find(r=>r.id==="mangrove-bay-2")).toMatchObject({unlocked:false,storyGate:true});
  expect(b.regions.find(r=>r.id==="mangrove-bay-2")).toMatchObject({unlocked:true,storyGate:true});
 }finally{await registry.stop();}
});
