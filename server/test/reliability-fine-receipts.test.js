import {expect,test} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {GameRoom} from "../../shared/room.js";
import {soloEconomy} from "../../game3d/solo-economy.js";

const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};

for(const postgres of [false,true])test(
 `fines count actual committed debits only and earlier fine drains before disconnect (${postgres?"PG":"Memory"})`,
 async()=>{
  const pg=postgres?await startDisposablePostgres():null;
  const store=createStore({databaseUrl:pg?.databaseUrl??""});
  let peer;
  try{
    await store.init();
    const room=new GameRoom({store,trafficCount:0,colliders:[],parkedVehicles:[]});
    const {player}=await room.addPlayer({id:"fine-fixture",username:"FineFixture",sendFn:()=>{}});
    const start=player.money,original=store.applyEconomyTx.bind(store);
    let failBefore=true,loseReply=false,calls=0,committedKey;
    store.applyEconomyTx=async tx=>{
      if(tx.reason!=="police_fine")return original(tx);
      calls++;
      if(failBefore)throw Error("fixture debit unavailable");
      const result=await original(tx);
      if(loseReply){loseReply=false;committedKey=tx.idempotencyKey;throw Error("fixture lost debit reply");}
      return result;
    };
    room.issueFine(player,75,"BUSTED");await player.finePending;
    expect(calls).toBe(3);
    expect(player.money).toBe(start);
    expect(player.law.fine??0).toBe(0);
    const failed=await store.getStats(player.id);
    expect(failed.finesPaid??0).toBe(0);
    expect(failed.cashSpent??0).toBe(0);
    failBefore=false;loseReply=true;
    room.issueFine(player,75,"BUSTED");await player.finePending;
    expect(player.money).toBe(start-75);
    expect(player.law.fine).toBe(75);
    expect(await store.getStats(player.id)).toMatchObject({finesPaid:75,cashSpent:75});
    if(postgres){
      peer=createStore({databaseUrl:pg.databaseUrl});await peer.init();
      expect((await peer.applyEconomyTx({playerId:player.id,idempotencyKey:committedKey,reason:"police_fine",deltaMoney:-75})).idempotentReplay).toBe(true);
      expect(await peer.getStats(player.id)).toMatchObject({finesPaid:75,cashSpent:75});
    }
    // Two rapid fines cannot overwrite the promise that detach must await.
    const gate=defer(),entered=defer();let started=0;
    store.applyEconomyTx=async tx=>{
      if(tx.reason==="police_fine" && ++started===1){entered.resolve();await gate.promise;}
      return original(tx);
    };
    room.issueFine(player,20,"BUSTED");
    await entered.promise;
    room.issueFine(player,25,"WASTED");
    let left=false;
    const departure=room.removePlayer(player.id).then(()=>left=true);
    await Bun.sleep(5);
    expect(started).toBe(1);
    expect(left).toBe(false);
    gate.resolve();await departure;
    expect(started).toBe(2);
    const {player:returned}=await room.addPlayer({id:player.id,username:"FineFixture"});
    expect(returned.money).toBe(start-120);
    expect(await store.getStats(player.id)).toMatchObject({finesPaid:120,cashSpent:120});
    expect((await original({playerId:player.id,idempotencyKey:"fine-too-expensive",reason:"police_fine",deltaMoney:-1000000})).error).toBe("INSUFFICIENT_FUNDS");
    expect(await store.getStats(player.id)).toMatchObject({finesPaid:120,cashSpent:120});
    await room.removePlayer(returned.id);
  }finally{await peer?.close();await store.close();await pg?.stop();}
 },30000
);

test("solo fine stats follow the same actual debit and replay rules",async()=>{
  const store=soloEconomy(100);
  const tx={playerId:"solo",idempotencyKey:"fine-solo",reason:"police_fine",deltaMoney:-60};
  expect(await store.applyEconomyTx(tx)).toMatchObject({ok:true,statsCommitted:true,money:40});
  expect(await store.applyEconomyTx(tx)).toMatchObject({ok:true,idempotentReplay:true,money:40});
  expect(await store.applyEconomyTx({...tx,idempotencyKey:"too-large",deltaMoney:-60})).toMatchObject({ok:false,error:"INSUFFICIENT_FUNDS"});
  expect(store.players.get("solo").stats).toMatchObject({finesPaid:60,cashSpent:60});
});
