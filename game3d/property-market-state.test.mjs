import { describe,expect,test } from "bun:test";
import { matchingPropertyQuote,indexPropertyMarket,PropertyPurchaseIntents,validPropertyMarketStatus,propertyWalletKnown } from "./property-market-state.js";
import { propertyClient,propertyPurchaseBlock } from "./property-market.js";
const home={id:"address-1",regionId:"vice-key-1",modelId:"middle-home",cashPrice:7000,heatPrice:0,capacity:2,quoteVersion:"v1"};
const status=properties=>({properties,deeds:[],money:10000,heat:1,totalCapacity:5,publicCapacity:3,purchaseEnabled:true});

describe("property market exact quote ownership",()=>{
 test("detached review cannot confirm changed ownership/address/model/price/capacity/quote",()=>{
  expect(matchingPropertyQuote({...home},status([home]))).toBe(home);
  for(const changed of [
    {id:"other"}, {owned:true}, {storyOnly:true}, {regionId:"other-island"}, {modelId:"other-model"},
    {cashPrice:7001}, {heatPrice:1}, {capacity:3}, {quoteVersion:"v2"}, {name:"changed address"}, {storageKind:"outdoor"}, {x:50},
  ])expect(matchingPropertyQuote(home,status([{...home,...changed}]))).toBeNull();
 });
 test("same address+quote retains idempotency key; multiple uncertain receipts recover only matching deed once",()=>{
  const intents=new PropertyPurchaseIntents();let seq=0;const makeKey=()=>String(++seq);
  const a=intents.begin(home,makeKey),b=intents.begin({...home,id:"b"},makeKey);
  expect(intents.begin({...home},makeKey)).toBe(a);
  intents.uncertain(a);intents.uncertain(b);
  const aNew=intents.begin({...home,quoteVersion:"v2"},makeKey);
  intents.uncertain(aNew);
  expect(aNew.key).not.toBe(a.key);
  expect(intents.recover([{propertyId:"other"}])).toEqual([]);
  expect(intents.recover([{propertyId:"address-1"}])).toEqual([{propertyId:"address-1"}]);
  expect(intents.recover([{propertyId:"address-1"}])).toEqual([]);
  expect(intents.recover([{propertyId:"b"}])).toEqual([{propertyId:"b"}]);
  expect(intents.entries.size).toBe(0);
 });
 test("build one address index for deeds and deterministic listing order; stale invalid wallet rejected",()=>{
  const props=[{...home,name:"S"},{...home,id:"b",name:"A",cashPrice:100},{...home,id:"c",name:"C",storyOnly:true,cashPrice:0}];
  const data=status(props),index=indexPropertyMarket(data);
  expect(index.byAddress.map(p=>p.id)).toEqual(["b","address-1","c"]);
  expect(index.byId.get("b")).toBe(props[1]);
  expect(validPropertyMarketStatus(data)).toBe(true);
  expect(validPropertyMarketStatus({...data,money:-1})).toBe(true);
  expect(validPropertyMarketStatus({...data,heat:NaN})).toBe(false);
  expect(validPropertyMarketStatus({...data,publicCapacity:10})).toBe(false);
 });
 test("server-authorized preview addresses remain browsable with intentionally unavailable wallet",()=>{
  const data={...status([home]),purchaseEnabled:false,money:null,heat:null};
  expect(validPropertyMarketStatus(data)).toBe(true);
  expect(propertyWalletKnown(data)).toBe(false);
  expect(propertyPurchaseBlock(home,data)).toBe("preview");
  expect(indexPropertyMarket(data).byAddress).toEqual([home]);
  expect(validPropertyMarketStatus({...data,purchaseEnabled:true})).toBe(false);
 });
 test("async old account purchase response cannot become new account receipt; exact body/authorization retained",async()=>{
  const oldFetch=globalThis.fetch;let token="A",resolve,requests=[];
  globalThis.fetch=(url,options)=>{requests.push({url,options});return new Promise(r=>resolve=r)};
  try{
    const client=propertyClient({apiUrl:"https://game.test",getToken:()=>token,regionId:"vice-key-1"});
    const owner=client.sessionScope(),old=client.buy(home,"receipt-1",owner);
    expect(requests[0].options.headers.Authorization).toBe("Bearer A");
    expect(JSON.parse(requests[0].options.body)).toEqual({regionId:"vice-key-1",propertyId:home.id,quoteVersion:"v1",idempotencyKey:"receipt-1"});
    token="B";const next=client.sessionScope();
    expect(client.isSessionCurrent(owner)).toBe(false);
    expect(client.isSessionCurrent(next)).toBe(true);
    resolve(Response.json({ok:true,deed:{propertyId:home.id}}));
    await expect(old).rejects.toThrow("UNAUTHORIZED");
    await expect(client.buy(home,"receipt-1",owner)).rejects.toThrow("UNAUTHORIZED");
    expect(requests).toHaveLength(1);
  }finally{globalThis.fetch=oldFetch;}
 });
});
