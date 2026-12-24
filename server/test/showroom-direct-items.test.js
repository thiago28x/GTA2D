import {expect,test} from "bun:test";
import {chooseDirectHeatPack,createDirectItemShop,directItemText,directPropertyKey,directPurchaseRequest} from "../../game3d/showroom-direct-items.js";
class Node{
 constructor(tagName,className="",textContent=""){this.tagName=tagName.toUpperCase();this.className=className;this.textContent=textContent;this.children=[];this.dataset={};this.listeners={};this.open=false;}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=children;}
 setAttribute(k,v){this[k]=v;}
 removeAttribute(k){delete this[k]}
 addEventListener(k,fn){this.listeners[k]=fn}
 showModal(){this.open=true;}
 close(){this.open=false;this.listeners.close?.();}
 querySelectorAll(query){return find(this,node=>query.split(",").map(x=>x.trim().toUpperCase()).includes(node.tagName));}
}
function find(node,predicate){return [...(predicate(node)?[node]:[]),...node.children.flatMap(n=>find(n,predicate))];}
const texts=node=>[node.textContent,...node.children.map(texts)].join(" ");
const home={id:"vice-key-1:starter",name:"Starter Home",cashPrice:2500,heatPrice:200,available:true,capacity:2,storageKind:"garage"};
const decal={id:"decal:limited",name:"Limited Decal",heatPrice:500};
function fixture({cash=8000,heat=1000,token="test-token",premiumEnabled=true,guest=false}={}){
 const originalDoc=globalThis.document,originalLocation=globalThis.location,originalStorage=globalThis.sessionStorage;
 const body=new Node("body");
 const calls=[],topups=[],navigations=[],memory=new Map();
 globalThis.document={body};globalThis.location={assign:url=>navigations.push(url)};globalThis.sessionStorage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)};
 const c={token:guest?"":token,walletToken:guest?"":token,account:guest?null:{id:"player-a",username:"Alice"},accountStatus:guest?"guest":"ready",walletVerified:!guest,wallet:{cash,balance:heat,owned:[],prices:{[decal.id]:500},checkoutEnabled:true,packs:[{heat:200,cents:199},{heat:500,cents:499},{heat:1200,cents:999}]},catalog:{homes:[home],cosmetics:[decal]}};
 const property={...home,regionId:"vice-key-1",quoteVersion:"quote-a",storyOnly:false,owned:false};const deeds=[];
 let purchaseDelay=null,failAfterCommit=false,disableHouse=false;
 const el=(...args)=>new Node(...args);
 const button=(text,cls,onclick)=>Object.assign(new Node("button",cls,text),{onclick,disabled:false});
 const link=(text,cls,href)=>Object.assign(new Node("a",cls,text),{href});
 const shop=createDirectItemShop({api:async(path,opts={})=>{
   const form=opts.body?JSON.parse(opts.body):null;calls.push([path,form]);
   if(path.startsWith("/api/properties?"))return {purchaseEnabled:!disableHouse,premiumEnabled,money:c.wallet.cash,heat:c.wallet.balance,properties:[{...property}],deeds:[...deeds]};
   if(path==="/api/shop/buy"){
    if(purchaseDelay)await purchaseDelay;
    if(!c.wallet.owned.includes(form.itemId)){c.wallet.balance-=form.expectedHeat;c.wallet.owned.push(form.itemId)}
    if(failAfterCommit)throw Error("response lost");
    return {itemId:form.itemId,balance:c.wallet.balance};
   }
   if(path==="/api/properties/buy"){c.wallet.cash-=property.cashPrice;c.wallet.balance-=property.heatPrice;property.owned=true;const deed={propertyId:property.id,cashPaid:property.cashPrice,heatPaid:property.heatPrice,capacity:2};deeds.push(deed);return {ok:true,deed};}
   throw Error(path);
 },lang:"en",getContext:()=>c,onRefresh:async()=>{},onTopup:(pack,item)=>topups.push([pack,item]),loginUrl:({kind,id})=>"/login/"+kind+"/"+id,playUrl:"/game",el,button,link});
 const dialog=body.children[0];
 const click=async label=>{const node=find(dialog,n=>n.tagName==="BUTTON"&&n.textContent===label)[0];if(!node)throw Error("No "+label+" in "+texts(dialog));return node.onclick();};
 return {shop,c,property,calls,topups,navigations,dialog,click,setDelay:v=>purchaseDelay=v,setLost:v=>failAfterCommit=v,setDisabled:v=>disableHouse=v,
 restore(){globalThis.document=originalDoc;globalThis.location=originalLocation;globalThis.sessionStorage=originalStorage;}};
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));

test("direct quote payloads use the authoritative cosmetic price and stable property key",()=>{
 expect(directPurchaseRequest("cosmetic",decal,{heatPrice:620})).toEqual({path:"/api/shop/buy",body:{itemId:decal.id,expectedHeat:620}});
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 const key=directPropertyKey("a",home.id,"q",storage);
 expect(directPropertyKey("a",home.id,"q",storage)).toBe(key);
 expect(directPropertyKey("b",home.id,"q",storage)).not.toBe(key);
 expect(directPropertyKey("a",home.id,"q2",storage)).not.toBe(key);
 expect(directPurchaseRequest("home",home,{accountId:"a",quoteVersion:"q",storage}).body).toEqual({regionId:"vice-key-1",propertyId:home.id,quoteVersion:"q",idempotencyKey:key});
 expect(chooseDirectHeatPack([{heat:200,cents:300},{heat:500,cents:200},{heat:1200,cents:600}],150).heat).toBe(500);
 expect(chooseDirectHeatPack([{heat:200,cents:100}],300)).toBeNull();
 for(const lang of ["en","pt","es","it"])expect(directItemText(lang,"topup",{heat:"200",price:"USD 1.99"})).toContain("200 HEAT");
});

test("guest control resumes intended item via sign-in without a debit",async()=>{
 const f=fixture({guest:true});try{
  f.shop.control("cosmetic",decal).onclick();
  expect(f.navigations).toEqual(["/login/cosmetic/"+decal.id]);expect(f.calls).toEqual([]);
 }finally{f.restore()}
});

test("existing cosmetics use direct confirmation and authoritative receipt after POST",async()=>{
 const f=fixture();try{
  f.shop.open("cosmetic",decal);await tick();
  expect(texts(f.dialog)).toContain("Balance after purchase: 500 HEAT");
  expect(f.calls.some(([path])=>path==="/api/shop/buy")).toBe(false);
  await f.click("Get Limited Decal");
  expect(f.calls.find(([path])=>path==="/api/shop/buy")[1]).toEqual({itemId:decal.id,expectedHeat:500});
  expect(f.c.wallet.balance).toBe(500);expect(texts(f.dialog)).toContain("Purchased successfully");expect(texts(f.dialog)).toContain("Afterhours Customs");
  expect(f.shop.isOwned("cosmetic",decal.id)).toBe(true);
 }finally{f.restore()}
});

test("cash and HEAT gaps cannot accidentally initiate a home debit or a useless cash pack",async()=>{
 const f=fixture({cash:1000,heat:0});try{
  f.shop.open("home",home);await tick();
  expect(texts(f.dialog)).toContain("You need $1,500 more cash.");expect(texts(f.dialog)).toContain("You need 200 more HEAT.");
  expect(find(f.dialog,n=>n.tagName==="BUTTON"&&n.textContent.startsWith("Get "))).toHaveLength(0);
  expect(f.calls.every(([path])=>path!=="/api/properties/buy")).toBe(true);expect(f.topups).toHaveLength(0);
  f.c.wallet.cash=3000;f.shop.open("home",home);await tick();
  await f.click("Get 200 HEAT · USD 1.99".replace("USD ","USD ")).catch(async()=>{
   const b=find(f.dialog,n=>n.tagName==="BUTTON"&&n.textContent.startsWith("Get 200 HEAT"))[0];if(!b)throw Error(texts(f.dialog));await b.onclick();
  });
  expect(f.topups[0]).toMatchObject([{heat:200,cents:199},{kind:"home",id:home.id,name:home.name}]);
  expect(f.calls.every(([path])=>path!=="/api/properties/buy")).toBe(true);
 }finally{f.restore()}
});

test("property purchase consumes fresh quote and verifies private deed state",async()=>{
 const f=fixture();try{
  f.shop.open("home",home);await tick();
  expect(texts(f.dialog)).toContain("2 garage spaces");expect(texts(f.dialog)).toContain("2,500");
  await f.click("Get Starter Home");
  const [_,post]=f.calls.find(([path])=>path==="/api/properties/buy");
  expect(post).toMatchObject({regionId:"vice-key-1",propertyId:home.id,quoteVersion:"quote-a"});
  expect(post.idempotencyKey).toMatch(/^[a-f0-9-]{36}$/);
  expect(f.c.wallet.cash).toBe(5500);expect(f.c.wallet.balance).toBe(800);expect(f.shop.isOwned("home",home.id)).toBe(true);
  expect(texts(f.dialog)).toContain("Phone → Homes → My homes");
 }finally{f.restore()}
});

test("failed HTTP response reconciles ownership, and account change hides another player's receipt",async()=>{
 const f=fixture();try{
  f.shop.open("cosmetic",decal);await tick();f.setLost(true);
  await f.click("Get Limited Decal");
  expect(f.shop.isOwned("cosmetic",decal.id)).toBe(true);
  expect(texts(f.dialog)).toContain("Purchased successfully");
  expect(f.c.wallet.balance).toBe(500);
  f.c.wallet.owned=[];f.c.wallet.balance=1000;f.shop.open("cosmetic",decal);await tick();
  let release;f.setDelay(new Promise(ok=>release=ok));const result=f.click("Get Limited Decal");
  f.c.token=f.c.walletToken="other";f.c.account={id:"player-b",username:"Bob"};release();await result;
  expect(f.dialog.open).toBe(false);
 }finally{f.restore()}
});

test("immediate account invalidation clears private direct-item content even during a pending operation",async()=>{
 const f=fixture();try{
  f.shop.open("cosmetic",decal);await tick();
  let release;f.setDelay(new Promise(ok=>release=ok));const pending=f.click("Get Limited Decal");
  f.c.token=f.c.walletToken="other";f.c.account={id:"player-b",username:"Bob"};
  f.shop.invalidateAccount();
  expect(f.dialog.open).toBe(false);expect(texts(f.dialog)).not.toContain("Alice");
  release();await pending;
  expect(f.dialog.open).toBe(false);expect(texts(f.dialog)).not.toContain("Purchased successfully");
 }finally{f.restore()}
});

test("stale public catalog keeps owned receipts but blocks an earlier confirmation before any debit",async()=>{
 const f=fixture();try{
  f.c.catalogFresh=true;
  f.shop.open("cosmetic",decal);await tick();
  const confirm=find(f.dialog,n=>n.tagName==="BUTTON"&&n.textContent==="Get Limited Decal")[0];
  expect(confirm).toBeTruthy();
  f.c.catalogFresh=false;
  await confirm.onclick();
  expect(f.calls.some(([path])=>path==="/api/shop/buy")).toBe(false);
  expect(f.shop.controlState("cosmetic",decal.id).disabled).toBe(true);
  f.c.wallet.owned=[decal.id];expect(f.shop.controlState("cosmetic",decal.id).disabled).toBe(false);
 }finally{f.restore()}
});
