import assert from "node:assert/strict";
import { test } from "node:test";
import { customsOrderFingerprint, confirmedCustomsOrder, confirmedCosmeticUnlock, terminalPaymentReceipt, readCustomsPending, saveCustomsPending } from "../shared/customs-client-state.js";
const order={setup:{options:{paint:"red"}},total:100,changes:[{slot:"paint",price:100}],unlocks:[],previewOnly:false};
test("quoted installation is bound to vehicle, price, exact draft and owned state",()=>{
  const key=customsOrderFingerprint("A",order);
  assert(confirmedCustomsOrder("A",structuredClone(order),key,100));
  assert(!confirmedCustomsOrder("B",order,key,100));
  assert(!confirmedCustomsOrder("A",order,key,99));
  assert(!confirmedCustomsOrder("A",{...order,total:101},key,1000));
  assert(!confirmedCustomsOrder("A",{...order,setup:{options:{paint:"blue"}}},key,1000));
  assert(!confirmedCustomsOrder("A",{...order,unlocks:[{item:"paint:red",heat:10}]},key,1000));
  assert(!confirmedCustomsOrder("A",{...order,previewOnly:true},key,1000));
});
test("cosmetic confirmation rejects different item, price, missing unlock and insufficient wallet",()=>{
  const q={unlocks:[{item:"vinyl:red",heat:20}]};
  assert(confirmedCosmeticUnlock(q,"vinyl:red",20,20));
  assert(!confirmedCosmeticUnlock(q,"vinyl:blue",20,20));
  assert(!confirmedCosmeticUnlock(q,"vinyl:red",10,20));
  assert(!confirmedCosmeticUnlock(q,"vinyl:red",20,19));
  assert(!confirmedCosmeticUnlock({unlocks:[]},"vinyl:red",20,20));
});
test("exact order receipt and per-account pending checkout survive reload and denied storage",()=>{
  const id="12345678-1234-1234-1234-123456789abc",order={id,heat:100,key:"retry-key-123",since:10};
  const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  saveCustomsPending("A",storage,order);
  assert.deepEqual(readCustomsPending("A",storage),order);
  assert.equal(readCustomsPending("B",storage),null);
  assert.equal(terminalPaymentReceipt([{id:"different",status:"paid"},{id,status:"pending"}],id),null);
  assert.equal(terminalPaymentReceipt([{id:"different",status:"paid"},{id,status:"paid"}],id).id,id);
  assert.equal(terminalPaymentReceipt([{id,status:"unexpected"}],id),null);
  saveCustomsPending("A",storage,null);
  assert.equal(readCustomsPending("A",storage),null);
  assert.equal(readCustomsPending("A",{getItem(){throw Error("Denied")}}),null);
});
