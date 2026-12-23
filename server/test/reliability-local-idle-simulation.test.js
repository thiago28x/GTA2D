import {test,expect} from "bun:test";
import {createGameServer} from "../index.js";
import {createStore} from "../db/store.js";
import {GameRoom} from "../../shared/room.js";

function gate(){
  let enter,release;
  const entered=new Promise(r=>enter=r),wait=new Promise(r=>release=r);
  return {entered,release,wait:async()=>{enter();await wait;}};
}
async function until(predicate,timeout=3000){
  const end=Date.now()+timeout;
  while(!predicate()){
    if(Date.now()>=end)throw Error("Local simulation did not reach expected state");
    await Bun.sleep(15);
  }
}

test("normal local editor simulation idles only when truly quiescent, resumes for tickets, joins and accepted work",async()=>{
  const server=await createGameServer({host:"127.0.0.1",port:0,databaseUrl:"",trafficCount:0,
    liveViceKeyStory:false,devMode:true,trustProxy:false,googleClientId:"",adminEmails:[],
    localDev:{checkout:{branch:"idle-fixture"},reload:{inject:html=>html},pauseEmptySimulation:true}});
  const room=server.room,loading=gate(),work=gate();
  let ws;
  try{
    server.systemMonitor.setOverrideMetrics({rssMb:100,cpuPct:0,eventLoopLagMs:0,maxTickMs:0});
    await until(()=>room.emptySimulationPaused);
    const idle=room.tickCount,worldTime=room.getWorldTime();
    await Bun.sleep(180);
    expect(room.tickCount).toBe(idle);
    expect(room.getWorldTime()).not.toBe(worldTime);
    expect(room.lastTickMs).toBe(0);

    const signup=await fetch(server.url+"/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({email:"idle-fixture@test.local",username:"IdleFixture",password:"fixturePassword123"})});
    const {token,user}=await signup.json();expect(signup.status).toBe(200);
    const reservation=await (await fetch(server.url+"/lobby/join",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({regionId:"vice-key-1"})})).json();
    expect(reservation.status).toBe("admitted");
    await until(()=>room.tickCount>idle);
    expect(room.tickCount-idle).toBeLessThanOrEqual(4);
    expect(room.emptySimulationPaused).toBe(false);
    // Freeze account load after the ticket is consumed: pending reservation
    // still owns the world even before an actor exists.
    const original=server.store.loadOrCreatePlayer.bind(server.store);
    server.store.loadOrCreatePlayer=async(...args)=>{await loading.wait();return original(...args);};
    const params=new URLSearchParams({token,ticket:reservation.ticket,regionId:reservation.regionId,roomId:reservation.roomId});
    ws=new WebSocket(server.wsUrl+"?"+params);
    const welcome=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("JOIN timeout")),4000);
      ws.addEventListener("open",()=>ws.send(JSON.stringify({type:"join",protocol:2})),{once:true});
      ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.type==="welcome"){clearTimeout(timer);resolve(m);}});
      ws.addEventListener("error",()=>{clearTimeout(timer);reject(Error("Socket error"));},{once:true});
    });
    await loading.entered;
    const waiting=room.tickCount;expect(room.players.size).toBe(0);
    await until(()=>room.tickCount>waiting);
    expect(room.emptySimulationPaused).toBe(false);
    loading.release();await welcome;
    expect(room.players.size).toBe(1);
    const active=room.tickCount;await until(()=>room.tickCount>active);

    // A live actor's accepted async action can outlast the socket, and must
    // keep the room non-idle until its final departure persistence settles.
    room.companions.handle=async()=>{await work.wait();return {ok:true};};
    const pending=room.handleNpcAction(user.id,{action:"companion",sub:"fixture"});
    await work.entered;
    ws.close();await until(()=>room.players.size===0);
    expect(room.hasPendingWork()).toBe(true);
    const departing=room.tickCount;await until(()=>room.tickCount>departing);
    expect(room.emptySimulationPaused).toBe(false);
    work.release();await pending;
    await until(()=>!room.hasPendingWork() && room.emptySimulationPaused);
    const final=room.tickCount;await Bun.sleep(160);expect(room.tickCount).toBe(final);
  }finally{loading.release();work.release();try{ws?.close();}catch{}await server.stop();}
},15000);

test("default production/test simulation keeps ticking, and explicit manual steps are unchanged",async()=>{
  const store=createStore({databaseUrl:""}),normal=new GameRoom({store,trafficCount:0}),optIn=new GameRoom({store,trafficCount:0,canIdleWhenEmpty:()=>true});
  try{
    normal.start();optIn.start();
    await until(()=>optIn.emptySimulationPaused && normal.tickCount>0);
    const ticks=optIn.tickCount;
    optIn.step(1/optIn.tickRate);
    expect(optIn.tickCount).toBe(ticks+1);
    expect(normal.emptySimulationPaused).toBe(false);
  }finally{await normal.stop();await optIn.stop();await store.close();}
});
