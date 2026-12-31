// Session-only deed ledger. Never imports or writes the online wallet or SQL.
import { listProperties } from "./property-catalog.js";
import { extractGaragesFromMap } from "./vehicle-ownership.js";

export function propertyQuote(p) {
  return JSON.stringify([1,p.id,p.modelId,p.garageId,p.cashPrice,p.heatPrice,p.capacity,!!p.storyOnly]);
}
export function housingListing(definitions, account, publicCapacity, purchaseEnabled, premiumEnabled) {
  const {money,heat,deeds}=account;
  const byId=new Map(deeds.map(d=>[d.propertyId,d]));
  const properties=definitions.map(p=>{
    const deed=byId.get(p.id);
    return {id:p.id,regionId:p.regionId,placementId:p.placementId,modelId:p.modelId,name:p.name,
      cashPrice:p.cashPrice,heatPrice:p.heatPrice,capacity:deed?.capacity??p.capacity,storageKind:p.storageKind,garageId:p.garageId,
      x:p.garagePoint.x,z:p.garagePoint.z,storyOnly:!!p.storyOnly,owned:!!deed,used:deed?.used??0,quoteVersion:propertyQuote(p)};
  });
  return {purchaseEnabled,premiumEnabled,money,heat,publicCapacity,
    totalCapacity:publicCapacity===null?null:publicCapacity+deeds.reduce((sum,d)=>sum+d.capacity,0),properties,deeds};
}
export function sessionHousing({getMoney, debit, used=()=>0, onDeed=()=>{}}) {
  const accounts=new Map();
  const account=id=>{
    if(!accounts.has(id)) accounts.set(id,{deeds:new Map(),receipts:new Map()});
    return accounts.get(id);
  };
  const deeds=id=>[...account(id).deeds.values()].map(d=>({...d,used:used(id,d.garageId)}));
  const read=id=>({money:getMoney(id),heat:0,canPlaytestPremium:true,deeds:deeds(id)});
  function grant(id,p,source) {
    const a=account(id);
    let deed=a.deeds.get(p.id);
    if(!deed) {
      deed={id:globalThis.crypto?.randomUUID?.() ?? "session-house-"+Date.now()+"-"+Math.random().toString(36).slice(2),propertyId:p.id,regionId:p.regionId,name:p.name,modelId:p.modelId,
        capacity:p.capacity,garageId:p.garageId,source,used:0,cashPaid:source==="purchase"?p.cashPrice:0,
        heatPaid:0,acquiredAt:new Date().toISOString()};
      a.deeds.set(p.id,deed);onDeed(id,deed);
    }
    return {...deed};
  }
  function buy(id,p,{quoteVersion,idempotencyKey}) {
    const a=account(id);
    if(!p || p.storyOnly) return {error:"STORY_PROPERTY"};
    if(typeof idempotencyKey!=="string" || !/^[\w-]{8,100}$/.test(idempotencyKey))return {error:"IDEMPOTENCY_KEY_REQUIRED"};
    const prior=a.receipts.get(idempotencyKey);
    if(prior) {
      if(prior.propertyId!==p.id || prior.quoteVersion!==quoteVersion)return {error:"IDEMPOTENCY_CONFLICT"};
      return {ok:true,idempotentReplay:true,deed:{...a.deeds.get(p.id)},money:getMoney(id),heat:0};
    }
    if(quoteVersion!==propertyQuote(p))return {error:"PRICE_CHANGED"};
    if(a.deeds.has(p.id))return {error:"PROPERTY_ALREADY_OWNED"};
    if(!Number.isSafeInteger(getMoney(id))||getMoney(id)<p.cashPrice)return {error:"INSUFFICIENT_FUNDS"};
    if(p.heatPrice)return {error:"INSUFFICIENT_HEAT"};
    if(!debit(id,p.cashPrice,p.id,idempotencyKey))return {error:"INSUFFICIENT_FUNDS"};
    const deed=grant(id,p,"purchase");
    a.receipts.set(idempotencyKey,{propertyId:p.id,quoteVersion});
    return {ok:true,idempotentReplay:false,deed,money:getMoney(id),heat:0};
  }
  return {read,deeds,buy,grant,owns:(id,propertyId)=>account(id).deeds.has(propertyId)};
}
export function soloPropertyClient({map,regionId,getRoom,onPurchase,onWaypoint}) {
  const definitions=listProperties(map,regionId);
  const publicCapacity=extractGaragesFromMap(map,{includeProperties:false}).filter(g=>!g.garage.buyable).reduce((sum,g)=>sum+g.garage.capacity,0);
  function active() {
    const room=getRoom();
    if(!room?.store?.sessionHousing)throw Error("UNAVAILABLE");
    return room;
  }
  return {regionId, onPurchase,onWaypoint,
    async load() {return housingListing(definitions,active().store.sessionHousing.read("solo"),publicCapacity,true,true);},
    async buy(p,key) {
      const room=active(), definition=definitions.find(d=>d.id===p.id);
      if(!definition)throw Error("UNKNOWN_PROPERTY");
      const result=room.store.sessionHousing.buy("solo",definition,{quoteVersion:p.quoteVersion,idempotencyKey:key});
      if(!result.ok)throw Error(result.error);
      room.syncPlayerMoney("solo",result.money);
      const player=room.players?.get("solo"), visit=player?.interior;
      if(visit?.doorId===definition.doorId && visit.propertyAccess!=="owner"){
        room.configurePropertyVisit(player,definition,visit);
        room._sendInteriorState(player);
      }
      return result;
    }
  };
}
