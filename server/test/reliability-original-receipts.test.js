import {expect,test} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {soloEconomy} from "../../game3d/solo-economy.js";
import {createVisit,interactInside,MAKE_IT_RAIN_ACTION} from "../../shared/interior-service.js";

for(const mode of ["memory","solo","postgres"])test(`rain replay returns the original receipt and restores only a lost same-visit combo (${mode})`,async()=>{
  const pg=mode==="postgres"?await startDisposablePostgres():null;
  const store=mode==="solo"?soloEconomy(500):createStore({databaseUrl:pg?.databaseUrl??""});
  const id=mode==="solo"?"solo":"fixture-rain";
  try{
    await store.init?.();
    const account=await store.loadOrCreatePlayer({id,username:"Fixture",spawn:{x:0,z:0,heading:0},vehicleModel:"redHatchback"});
    const visit=createVisit("bar","fixture-bar");
    const player={id,money:account.money,interior:visit,law:{hp:100},armor:0,lastTransactAt:0};
    const initial=player.money;
    const rain=async txId=>{
      player.lastTransactAt=0;
      return interactInside(store,player,{visitId:visit.visitId,action:MAKE_IT_RAIN_ACTION,txId});
    };
    expect(await rain("one")).toMatchObject({ok:true,cost:5,combo:1,multiplier:1,idempotentReplay:false});
    expect(await rain("two")).toMatchObject({ok:true,cost:5,combo:2,multiplier:1,idempotentReplay:false});
    expect(await rain("three")).toMatchObject({ok:true,cost:10,combo:3,multiplier:2,idempotentReplay:false});
    const latest={...visit.rainCombo};
    expect(await rain("one")).toMatchObject({ok:true,cost:5,combo:1,multiplier:1,tierLabel:"WARMING UP",idempotentReplay:true});
    expect(visit.rainCombo).toEqual(latest);
    expect(player.money).toBe(initial-20);
    // One durable checkout succeeds, but its response/room state update is lost.
    const apply=store.applyEconomyTx.bind(store);
    let lost=true;
    store.applyEconomyTx=async tx=>{
      const result=await apply(tx);
      if(lost&&tx.reason==="interior_bar_make_it_rain"){lost=false;throw Error("fixture lost reply");}
      return result;
    };
    await Bun.sleep(3); // strictly later server receipt timestamp
    expect(await rain("four")).toMatchObject({ok:false,code:"TX_FAILED"});
    expect(visit.rainCombo).toEqual(latest);
    expect(await rain("four")).toMatchObject({ok:true,cost:10,combo:4,multiplier:2,idempotentReplay:true});
    expect(visit.rainCombo.count).toBe(4);
    expect(player.money).toBe(initial-30);
    const recovered={...visit.rainCombo};
    expect(await rain("four")).toMatchObject({cost:10,combo:4,idempotentReplay:true});
    expect(visit.rainCombo).toEqual(recovered);
    expect(player.money).toBe(initial-30);

    // Old receipt metadata predates explicit visit/time/color fields;
    // still return the original quote without advancing the current streak.
    const legacy=await apply({playerId:id,idempotencyKey:"interior:"+id+":legacy",reason:"interior_bar_make_it_rain",
      deltaMoney:-25,meta:{doorId:visit.doorId,combo:6,multiplier:5,tier:"VIP"}});
    expect(legacy.ok).toBe(true);
    expect(await rain("legacy")).toMatchObject({ok:true,cost:25,combo:6,multiplier:5,tierLabel:"VIP",tierColor:"#ff52a8",idempotentReplay:true});
    expect(visit.rainCombo).toEqual(recovered);
    expect(player.money).toBe(initial-55);
    const first=await apply({playerId:id,idempotencyKey:"receipt-details",reason:"fixture",deltaMoney:0,meta:{itemId:"paid"},includeReceipt:true});
    first.details.meta.itemId="client-mutated";
    const second=await apply({playerId:id,idempotencyKey:"receipt-details",reason:"fixture",deltaMoney:0,meta:{itemId:"different"},includeReceipt:true});
    expect(second.details.meta.itemId).toBe("paid");
  }finally{await store.close?.();await pg?.stop();}
},20000);
