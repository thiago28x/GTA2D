import {expect,test} from "bun:test";
import {createStore} from "../db/store.js";
import {startDisposablePostgres} from "./helpers/disposable-postgres.js";
import {soloEconomy} from "../../game3d/solo-economy.js";
import {buyAtShop} from "../../shared/shop-service.js";
import {resolveMenu} from "../../shared/items-catalog.js";

const toxic={toString:null,valueOf:null};
const spawn={x:0,z:0,heading:0};
const balance=(store,id)=>store.loadOrCreatePlayer({id,username:"WalletFixture",spawn,vehicleModel:"redHatchback"});
async function counts(store,id,postgres){
  const ledger=postgres?Number((await store.sql`SELECT COUNT(*) AS n FROM economy_ledger WHERE player_id=${id}`)[0].n):store.ledger.size;
  const {money}=await balance(store,id);
  return {money,ledger,inventory:await store.getInventory(id),stats:await (store.getStats?.(id)??store.players.get(id).stats)};
}

for(const mode of ["memory","solo","postgres"])test(`malformed economy scalars and inherited shop item cannot poison balances (${mode})`,async()=>{
  const pg=mode==="postgres"?await startDisposablePostgres():null;
  const store=mode==="solo"?soloEconomy(500):createStore({databaseUrl:pg?.databaseUrl??""});
  const id=mode==="solo"?"solo":"wallet-fixture";
  try{
    await store.init?.();
    const original=await counts(store,id,!!pg);
    const circular={};circular.self=circular;
    const malformed=[
      {deltaMoney:NaN},{deltaMoney:Infinity},{deltaMoney:-Infinity},{deltaMoney:1.5},{deltaMoney:"10"},{deltaMoney:toxic},
      {deltaMoney:Number.MAX_SAFE_INTEGER},{deltaMoney:Number.MAX_SAFE_INTEGER+1},
      {itemId:"fixture",deltaQty:NaN},{itemId:"fixture",deltaQty:1.5},{itemId:"fixture",deltaQty:2147483648},
      {itemId:"fixture",deltaQty:"1"},{itemId:"fixture",deltaQty:toxic},{itemId:"fixture",maxQty:NaN},
      {itemId:"fixture",maxQty:-1},{itemId:"fixture",maxQty:1.5},
      {itemId:toxic},{itemId:["fixture"]},{itemId:""},{deltaQty:1},
      {idempotencyKey:toxic},{idempotencyKey:[]},{idempotencyKey:null},{idempotencyKey:" "},
      {playerId:toxic},{reason:toxic},{playerMesh:toxic},{meta:circular},
    ];
    for(const [i,bad] of malformed.entries()){
      const result=await store.applyEconomyTx({playerId:id,idempotencyKey:"invalid-"+i,reason:"fixture",deltaMoney:1,...bad});
      expect(result).toMatchObject({ok:false,error:"INVALID_TRANSACTION"});
    }
    expect(await counts(store,id,!!pg)).toEqual(original);

    const player={id,money:original.money,x:0,z:0,mode:"foot",law:{hp:60},armor:0,lastTransactAt:0};
    const anchor={id:"fixture-shop",presetKey:"three_sips",x:0,z:0};
    for(const [i,itemId] of ["constructor","__proto__","toString","hasOwnProperty",["coffee"],toxic,null,23].entries()){
      expect(await buyAtShop(store,player,anchor,{itemId,txId:"bad-shop-"+i})).toMatchObject({ok:false,code:"UNKNOWN_ITEM"});
    }
    expect(player.money).toBe(original.money);
    expect(player.lastTransactAt).toBe(0);
    expect(player.loadout).toBeUndefined();
    expect(await counts(store,id,!!pg)).toEqual(original);

    // Current real catalog price and valid signed integer/zero-price
    // inventory operations keep their original behavior and exact replay.
    const coffee=resolveMenu("threeSips").coffee;
    expect(await buyAtShop(store,player,anchor,{itemId:"coffee",txId:"valid-shop"})).toMatchObject({ok:true,price:coffee.price});
    expect(player.money).toBe(original.money-coffee.price);
    const credit={playerId:id,idempotencyKey:"credit",reason:"fixture_grant",deltaMoney:25,meta:{label:"original"},includeReceipt:true};
    expect(await store.applyEconomyTx(credit)).toMatchObject({ok:true,idempotentReplay:false,money:original.money-coffee.price+25});
    expect(await store.applyEconomyTx({...credit,meta:{label:"different"}})).toMatchObject({ok:true,idempotentReplay:true,details:{deltaMoney:25,meta:{label:"original"}}});
    const inventory={playerId:id,idempotencyKey:"free-item",reason:"fixture_item",deltaMoney:0,itemId:"fixture-item",deltaQty:1};
    expect((await store.applyEconomyTx(inventory)).ok).toBe(true);
    expect((await store.applyEconomyTx({...inventory,idempotencyKey:"item-overflow",deltaQty:2147483647})).error).toBe("INVALID_TRANSACTION");
    expect((await store.applyEconomyTx(inventory)).idempotentReplay).toBe(true);
    expect((await store.getInventory(id)).find(item=>item.itemId==="fixture-item").quantity).toBe(1);
    expect((await store.applyEconomyTx({...inventory,idempotencyKey:"consume-item",deltaQty:-1})).ok).toBe(true);
    expect((await store.applyEconomyTx({playerId:id,idempotencyKey:"debit",reason:"fixture_spend",deltaMoney:-15})).ok).toBe(true);
    const final=await counts(store,id,!!pg);
    expect(final.money).toBe(original.money-coffee.price+10);
    expect(final.stats).toMatchObject({cashEarned:25,cashSpent:coffee.price+15});
    expect(final.ledger-original.ledger).toBe(5);
  }finally{await store.close?.();await pg?.stop();}
},30000);
