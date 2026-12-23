// Pure confirmation and checkout receipt guards shared by the live workshop.
import { PAYMENT_ORDER_ID } from "./showroom-client-state.js";

export function customsOrderFingerprint(vehicleId,order){
  return JSON.stringify([vehicleId,order.setup,order.total,order.changes,order.unlocks]);
}
export function confirmedCustomsOrder(vehicleId,order,confirmed,cash){
  return confirmed===customsOrderFingerprint(vehicleId,order)&&!order.previewOnly&&!order.unlocks?.length&&order.changes.length>0&&order.total<=cash;
}
export function confirmedCosmeticUnlock(order,item,heat,balance){
  const fresh=order.unlocks?.[0];
  return fresh?.item===item&&fresh.heat===heat&&Number.isSafeInteger(heat)&&heat>0&&balance>=heat;
}
export function terminalPaymentReceipt(payments,orderId){
  return Array.isArray(payments)?payments.find(p=>p?.id===orderId&&["paid","expired","refunded","partial","disputed"].includes(p.status))??null:null;
}
const pendingName=id=>"tv-customs-pending:"+id;
export function readCustomsPending(accountId,storage){
  if(!accountId)return null;
  try{
    const value=JSON.parse(storage?.getItem(pendingName(accountId))??"null");
    if(!value||!PAYMENT_ORDER_ID.test(value.id)||!Number.isSafeInteger(value.heat)||value.heat<=0||
      !/^[\w-]{8,100}$/.test(value.key??"")||!Number.isFinite(value.since))return null;
    return value;
  }catch{return null;}
}
export function saveCustomsPending(accountId,storage,order){
  if(!accountId)return;
  try{if(order)storage?.setItem(pendingName(accountId),JSON.stringify(order));
    else storage?.removeItem(pendingName(accountId));}catch{}
}
