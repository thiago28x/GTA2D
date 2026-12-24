import {expect,test} from "bun:test";
import {createStore} from "../db/store.js";
import {soloEconomy} from "../../game3d/solo-economy.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {COLLECTION_CASH_DAILY_CAP, COLLECTION_BEACH_DAILY_CAP, collectionProgressState, collectionCommissions, planCollectionDelivery} from "../../shared/collection-delivery.js";
import {getCollectionSinkOffer} from "../../shared/collecting-items.js";
import {categorizeCashReason,readEconomyFlow} from "../services/economy-flow.js";

const spawn={x:0,z:0,heading:0};
let idx=0;
const request=(playerId,sinkId,itemId,action,qty=1)=>({playerId,sinkId,itemId,action,qty,nonce:"delivery-"+(++idx)});
const acquire=(store,playerId,id,reason="pickup_collecting")=>store.applyEconomyTx({
  playerId,itemId:id,deltaQty:1,reason,idempotencyKey:"acquire:"+playerId+":"+ ++idx});
const offer=(item,sink)=>getCollectionSinkOffer(item,sink);

async function exercise(store,id){
  await store.loadOrCreatePlayer({id,username:id,spawn,vehicleModel:"redHatchback"});
  expect((await acquire(store,id,"doubloon")).ok).toBeTrue();
  let progress=await store.getCollectionProgress(id);
  expect(progress.discoveries).toContain("doubloon");
  expect(progress.collectorXP).toBe(0);
  const sale=request(id,"museum","doubloon","donation");
  // Wallet, destination, and quantity come from the server catalog, not the client.
  expect((await store.applyCollectionDelivery({...sale,sinkId:"beachCollector"})).code).toBe("UNKNOWN_COLLECTION_OFFER");
  expect((await store.applyCollectionDelivery({...sale,qty:2})).code).toBe("INSUFFICIENT_ITEMS");
  const pair=await Promise.all([store.applyCollectionDelivery(sale),store.applyCollectionDelivery(sale)]);
  const committed=pair.find(r=>!r.idempotentReplay), replay=pair.find(r=>r.idempotentReplay);
  expect(committed.ok&&replay.ok).toBeTrue();
  expect(committed.receipt.cash).toBe(offer("doubloon","museum").price);
  expect(committed.receipt.xp).toBe(offer("doubloon","museum").xp);
  expect(replay.receipt).toEqual(committed.receipt);
  expect(replay.money).toBe(committed.money);
  expect(replay.itemQuantity).toBe(0);
  expect(replay.collection.collectorXP).toBe(committed.receipt.xp);
  expect((await store.applyCollectionDelivery({...sale,qty:2})).code).toBe("IDEMPOTENCY_CONFLICT");
  expect((await store.getCollectionProgress(id)).discoveries).toContain("doubloon");

  expect((await acquire(store,id,"mango","pickup_fruit")).ok).toBeTrue();
  expect((await acquire(store,id,"mango","pickup_fruit")).ok).toBeTrue();
  expect((await store.applyCollectionDelivery(request(id,"juice","mango","recipe",1))).code).toBe("INVALID_RECIPE_QUANTITY");
  const juiceReq=request(id,"juice","mango","recipe",2);
  const juice=await store.applyCollectionDelivery(juiceReq);
  expect(juice.ok).toBeTrue();
  expect(juice.receipt.output).toBe("smoothie");
  expect(juice.receipt.heal).toBe(30);
  expect(juice.receipt.xp).toBe(0);
  expect(juice.money).toBe(committed.money);
  expect((await store.applyCollectionDelivery(juiceReq)).idempotentReplay).toBeTrue();
  expect(juice.itemQuantity).toBe(0);

  expect((await acquire(store,id,"catalyticConverter","pickup_storage")).ok).toBeTrue();
  const cat=await store.applyCollectionDelivery(request(id,"mechanic","catalyticConverter","donation"));
  expect(cat.ok).toBeTrue();
  expect(cat.collection.mechanicXP).toBe(offer("catalyticConverter","mechanic").xp);
  expect(cat.collection.collectorXP).toBe(committed.receipt.xp);

  // Photo records survive delivery. Rephotographing cannot reissue inventory,
  // regardless of caller-supplied nonce.
  const bird="birdPhoto-laughing-gull";
  expect((await acquire(store,id,bird,"pickup_wildlife_photo")).ok).toBeTrue();
  const photo=await store.applyCollectionDelivery(request(id,"researcher",bird,"donation"));
  expect(photo.ok).toBeTrue();
  expect((await acquire(store,id,bird,"pickup_wildlife_photo")).idempotentReplay).toBeTrue();
  expect((await store.getInventory(id)).find(row=>row.itemId===bird)?.quantity??0).toBe(0);
  expect((await store.getCollectionProgress(id)).discoveries).toContain(bird);
  expect((await acquire(store,id,"fish-snook","pickup_fishing")).ok).toBeTrue();

  // Shop-only wardrobe unlock, no street grant or double debit.
  expect((await acquire(store,id,"boardwalkTee")).ok).toBeFalse();
  expect((await acquire(store,id,"frog-green")).ok).toBeFalse();
  const clothesReq=request(id,"clothes","boardwalkTee","wardrobe");
  const clothes=await store.applyCollectionDelivery(clothesReq);
  expect(clothes.ok).toBeTrue();
  expect(clothes.receipt.cash).toBe(-offer("boardwalkTee","clothes").price);
  expect(clothes.collection.ownedClothes).toContain("boardwalkTee");
  expect((await store.applyCollectionDelivery(clothesReq)).idempotentReplay).toBeTrue();
  expect((await store.applyCollectionDelivery(request(id,"clothes","boardwalkTee","wardrobe"))).code).toBe("ALREADY_OWNED");
  return clothes;
}

async function caps(store,id) {
  await store.loadOrCreatePlayer({id,username:id,spawn,vehicleModel:"redHatchback"});
  // The player's multi-venue allowance is shared and atomic, not per room.
  for(let i=0;i<COLLECTION_BEACH_DAILY_CAP+1;i++)expect((await acquire(store,id,"conch-blue")).ok).toBeTrue();
  const sold=await store.applyCollectionDelivery(request(id,"beachCollector","conch-blue","sale",COLLECTION_BEACH_DAILY_CAP));
  expect(sold.ok).toBeTrue();expect(sold.receipt.xp).toBe(0);
  expect((await store.applyCollectionDelivery(request(id,"beachCollector","conch-blue","sale"))).code).toBe("COLLECTION_SINK_DAILY_LIMIT");
  expect((await acquire(store,id,"goldIngotFragment")).ok).toBeTrue();
  expect((await acquire(store,id,"goldIngotFragment")).ok).toBeTrue();
  const one=await store.applyCollectionDelivery(request(id,"museum","goldIngotFragment","donation"));
  expect(one.ok).toBeTrue();
  expect((await store.applyCollectionDelivery(request(id,"museum","goldIngotFragment","donation"))).code).toBe("COLLECTION_CASH_DAILY_LIMIT");
  expect((await store.getCollectionProgress(id)).dailyCash).toBe(sold.receipt.cash+one.receipt.cash);
  expect(one.collection.dailyCap).toBe(COLLECTION_CASH_DAILY_CAP);
  expect((await store.getInventory(id)).find(row=>row.itemId==="goldIngotFragment").quantity).toBe(1);
}

test("memory and browser solo collection sales share permanent, replay-safe progression",async()=>{
  const memory=createStore();await memory.init();
  try{await exercise(memory,"memory-collector");await caps(memory,"memory-cap");}finally{await memory.close();}
  const solo=soloEconomy();await exercise(solo,"solo");
});

test("PG collection cash+items+XP ledger survives restart and rolls back on failure",async()=>{
  const pg=await startDisposablePostgres();let store;
  try{
    store=createStore({databaseUrl:pg.databaseUrl});await store.init();
    const result=await exercise(store,"pg-collector");await caps(store,"pg-cap");
    const gain=await readEconomyFlow(store.sql);expect(gain.created).toBeGreaterThan(0);expect(gain.spent).toBeGreaterThan(0);
    await store.close();store=createStore({databaseUrl:pg.databaseUrl});await store.init();
    const after=await store.getCollectionProgress("pg-collector");
    expect(after.collectorXP).toBe(result.collection.collectorXP);
    expect(after.mechanicXP).toBe(result.collection.mechanicXP);
    expect(after.ownedClothes).toContain("boardwalkTee");
    expect(after.discoveries).toContain("doubloon");
    expect((await acquire(store,"pg-cap","queenConch")).ok).toBeTrue();
    await store.sql`CREATE FUNCTION fail_collection_delivery() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.reason='collection_donation' THEN RAISE EXCEPTION 'test rollback'; END IF; RETURN NEW; END $$`;
    await store.sql`CREATE TRIGGER fail_collection_delivery BEFORE INSERT ON economy_ledger FOR EACH ROW EXECUTE FUNCTION fail_collection_delivery()`;
    const before=await store.getCollectionProgress("pg-cap");
    // Remaining cap is close; choose the smallest price rare delivery under it.
    const r=request("pg-cap","museum","queenConch","donation");
    expect(before.dailyCash+offer("queenConch","museum").price).toBeLessThanOrEqual(COLLECTION_CASH_DAILY_CAP);
    await expect(store.applyCollectionDelivery(r)).rejects.toThrow();
    expect(await store.getCollectionProgress("pg-cap")).toEqual(before);
    expect((await store.getInventory("pg-cap")).find(row=>row.itemId==="queenConch").quantity).toBe(1);
    await store.sql`DROP TRIGGER fail_collection_delivery ON economy_ledger`;
    expect((await store.applyCollectionDelivery(r)).ok).toBeTrue();
  }finally{await store?.close();await pg.stop();}
},30000);

test("collection cash telemetry classifies actual gameplay faucets and sinks",()=>{
  for(const reason of ["collection_sale","collection_donation","collection_wardrobe"])expect(categorizeCashReason(reason)).toBe("gameplay");
});


test("rare daily commissions add XP only at delivery, once per sink/day, never multiply by quantity",()=>{
  const fixed=Date.parse("2026-12-24T12:00:00Z"), state=collectionProgressState({},fixed);
  const commission=collectionCommissions(state).find(c=>c.sinkId==="mechanic");
  expect(commission).toBeDefined();
  const chosen=offer(commission.itemId,commission.sinkId);
  const params=request("commission-player",commission.sinkId,commission.itemId,chosen.kind);
  const first=planCollectionDelivery(params,state,500,1);
  expect(first.ok).toBeTrue();
  expect(first.receipt.xp).toBe(chosen.xp);
  expect(collectionCommissions(first.state).find(c=>c.sinkId==="mechanic").complete).toBeTrue();
  // Simulate the same prior discovery and another day's eligible commission.
  const repeatState=collectionProgressState(first.state,fixed);
  repeatState.daily.completed={}; repeatState.daily.cash=0; repeatState.daily.units={};
  const repeat=planCollectionDelivery({...params,nonce:"second-test"},repeatState,500,1);
  expect(repeat.receipt.xp).toBe(commission.bonusXP);
  const third=planCollectionDelivery({...params,nonce:"third-test"},repeat.state,500,1);
  expect(third.receipt.xp).toBe(0);
  expect(collectionProgressState(repeat.state,fixed+24*60*60*1000).daily.cash).toBe(0);
  expect(state.daily.units).toEqual({});expect(state.daily.completed).toEqual({});
});
