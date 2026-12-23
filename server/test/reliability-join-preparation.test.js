import {test,expect} from "bun:test";
import {createStore} from "../db/store.js";
import {GameRoom} from "../world/room.js";

function gate(){
  let enter,release;
  const entered=new Promise(r=>enter=r),wait=new Promise(r=>release=r);
  return {entered,release,wait:async()=>{enter();await wait;}};
}
const deadline=promise=>Promise.race([promise,Bun.sleep(1500).then(()=>{throw Error("Preparation did not overlap");})]);
const create=store=>new GameRoom({store,trafficCount:0});

test("independent JOIN reads and attachments overlap; superseded preparation installs no actor",async()=>{
  const store=createStore({databaseUrl:""}),room=create(store);
  const inventory=gate(),flags=gate(),mission=gate(),npc=gate();
  const originalInventory=store.getInventory.bind(store),originalFlags=store.getPlayerFlags.bind(store);
  const originalMission=room.missions.attach.bind(room.missions),originalNpc=room.npcs.attach.bind(room.npcs);
  let prepared,active=true,departureCalls=0;
  const oldDetach=room.missions.detach.bind(room.missions);
  room.missions.detach=async p=>{departureCalls++;return oldDetach(p);};
  store.getInventory=async(...args)=>{await inventory.wait();return originalInventory(...args);};
  store.getPlayerFlags=async(...args)=>{await flags.wait();return originalFlags(...args);};
  room.missions.attach=async player=>{prepared=player;await mission.wait();return originalMission(player);};
  room.npcs.attach=async player=>{await npc.wait();return originalNpc(player);};
  const pending=room.addPlayer({id:"parallel-join",username:"ParallelJoin",stillJoining:()=>active});
  try{
    await deadline(Promise.all([inventory.entered,flags.entered]));
    expect(room.players.size).toBe(0);
    inventory.release();flags.release();
    await deadline(Promise.all([mission.entered,npc.entered]));
    expect(room.players.size).toBe(0);
    active=false;mission.release();npc.release();
    expect(await pending).toMatchObject({ok:false,cancelled:true});
    expect(prepared.missions.detached).toBe(true);
    expect(prepared.npcs.detached).toBe(true);
    expect(departureCalls).toBe(0); // no fake mission checkpoint for never-admitted actor
    expect(room.playersByNetId.size).toBe(0);expect(room.grid.size).toBe(0);
    active=true;
    const next=await room.addPlayer({id:"parallel-join",username:"ParallelJoin",stillJoining:()=>active});
    expect(next.ok).toBe(true);expect(room.players.size).toBe(1);
    await room.removePlayer("parallel-join");
  }finally{inventory.release();flags.release();mission.release();npc.release();await pending.catch(()=>{});await store.close();}
},8000);

test("rejected attachment waits for sibling and discards its loaded relationship state",async()=>{
  const store=createStore({databaseUrl:""}),room=create(store),npc=gate();
  const original=room.npcs.attach.bind(room.npcs);
  let completed=false,prepared;
  room.missions.attach=async()=>{throw Error("Fixture mission attach failure");};
  room.npcs.attach=async player=>{prepared=player;await npc.wait();await original(player);};
  const pending=room.addPlayer({id:"join-error",username:"JoinError"}).catch(error=>{completed=true;return error;});
  try{
    await deadline(npc.entered);
    await Bun.sleep(10);expect(completed).toBe(false);expect(room.players.size).toBe(0);
    npc.release();
    expect(await pending).toBeInstanceOf(AggregateError);
    expect(prepared.npcs.detached).toBe(true);
    expect(room.players.size).toBe(0);expect(room.grid.size).toBe(0);
  }finally{npc.release();await pending;await store.close();}
});

test("friend ticket revoked during late attachment cannot install an actor after the first privacy check",async()=>{
  const store=createStore({databaseUrl:""}),room=create(store),late=gate();
  let prepared;
  try{
    expect((await room.addPlayer({id:"friend-target",username:"FriendTarget"})).ok).toBe(true);
    await store.loadOrCreatePlayer({id:"friend-joiner",username:"FriendJoiner",spawn:{x:0,z:0,heading:0},vehicleModel:"redHatchback"});
    await store.sendFriendRequest("friend-target","friend-joiner");await store.respondFriendRequest("friend-joiner","friend-target",true);
    expect(await store.areFriends("friend-target","friend-joiner")).toBe(true);
    const original=room.npcs.attach.bind(room.npcs);
    room.npcs.attach=async player=>{if(player.id==="friend-joiner"){prepared=player;await late.wait();}return original(player);};
    const pending=room.addPlayer({id:"friend-joiner",username:"FriendJoiner",spawnNearPlayerId:"friend-target"});
    await deadline(late.entered);
    await store.removeFriend("friend-target","friend-joiner");
    late.release();
    expect(await pending).toMatchObject({ok:false,code:"INVALID_TICKET"});
    expect(prepared.npcs.detached).toBe(true);
    expect(prepared.missions.detached).toBe(true);
    expect(room.players.size).toBe(1);
    expect(room.players.has("friend-target")).toBe(true);
    expect(room.players.has("friend-joiner")).toBe(false);
    expect(room.playersByNetId.size).toBe(1);expect(room.grid.size).toBe(1);
  }finally{late.release();await room.removePlayer("friend-target");await store.close();}
});

test("concurrent direct room adds cannot overfill or create a duplicate player",async()=>{
  const store=createStore({databaseUrl:""}),room=new GameRoom({store,trafficCount:0,maxPlayers:1});
  try{
    const result=await Promise.all([
      room.addPlayer({id:"a",username:"Alpha"}),room.addPlayer({id:"b",username:"Beta"}),
    ]);
    expect(result.filter(r=>r.ok)).toHaveLength(1);
    expect(result.filter(r=>r.code==="ROOM_FULL")).toHaveLength(1);
    expect(room.players.size).toBe(1);expect(room.playersByNetId.size).toBe(1);expect(room.grid.size).toBe(1);
    for(const id of room.players.keys())await room.removePlayer(id);
    const same=await Promise.all([room.addPlayer({id:"same",username:"Same"}),room.addPlayer({id:"same",username:"Same"})]);
    expect(same.filter(r=>r.ok)).toHaveLength(1);expect(room.players.size).toBe(1);
  }finally{for(const id of room.players.keys())await room.removePlayer(id);await store.close();}
});
