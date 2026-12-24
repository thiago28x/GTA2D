import {test,expect} from "bun:test";
import {accountStillMatches,currentHeatPack,checkoutRetryKey,clearCheckoutRetry,rememberCheckoutOrder,finishCheckoutOrder,checkoutDestination,createPaymentReads,paymentPollDelay} from "../../shared/showroom-client-state.js";
const storageFixture=()=>{const map=new Map();return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const order="f817fb8f-1d43-46b4-adac-919d2f7928e2",same={token:"old-token",accountId:"player-a",walletToken:"old-token"};
test("checkout continuation requires the original account, verified pack and Stripe destination",()=>{
  const selection={token:"old-token",accountId:"player-a"};
  expect(accountStillMatches(selection,same)).toBe(true);
  expect(accountStillMatches(selection,{...same,token:"new-token"})).toBe(false);
  expect(accountStillMatches(selection,{...same,accountId:"player-b"})).toBe(false);
  expect(accountStillMatches(selection,{...same,walletToken:""})).toBe(false);
  const pack={heat:200,cents:199};
  expect(currentHeatPack(pack,[pack])).toBe(pack);
  expect(currentHeatPack(pack,[{heat:200,cents:299}])).toBeNull();
  expect(currentHeatPack({heat:"200",cents:199},[pack])).toBeNull();
  expect(checkoutDestination({orderId:order,url:"https://checkout.stripe.com/c/pay/example"}).hostname).toBe("checkout.stripe.com");
  for(const url of ["http://checkout.stripe.com/pay","https://checkout.stripe.com.evil.example/pay","https://user@checkout.stripe.com/pay","https://checkout.stripe.com:444/pay"]){
    expect(()=>checkoutDestination({orderId:order,url})).toThrow();
  }
  expect(()=>checkoutDestination({orderId:"unknown",url:"https://checkout.stripe.com"})).toThrow();
});
test("same ambiguous checkout uses same key with blocked storage, isolated account and pack",()=>{
  const blocked={getItem(){throw Error("blocked")},setItem(){throw Error("blocked")},removeItem(){throw Error("blocked")}},cache=new Map();
  let next=0;const random=()=>`key-000000-${++next}`;
  const first=checkoutRetryKey("a",200,cache,blocked,random);
  expect(checkoutRetryKey("a",200,cache,blocked,random)).toBe(first);
  expect(checkoutRetryKey("b",200,cache,blocked,random)).not.toBe(first);
  expect(checkoutRetryKey("a",500,cache,blocked,random)).not.toBe(first);
  clearCheckoutRetry("a",200,first,cache,blocked);
  expect(checkoutRetryKey("a",200,cache,blocked,random)).not.toBe(first);
});
test("pending order keeps key; terminal exact receipt clears only its key, including restored page memory",()=>{
  const storage=storageFixture(),cache=new Map();let n=0;const random=()=>`key-000000-${++n}`;
  const key=checkoutRetryKey("a",200,cache,storage,random);
  expect(rememberCheckoutOrder(order,{accountId:"a",heat:200,key},storage)).toBe(true);
  expect(finishCheckoutOrder(order,"pending",storage)).toBe(false);
  expect(checkoutRetryKey("a",200,cache,storage,random)).toBe(key);
  expect(finishCheckoutOrder(order,"paid",storage)).toBe(true);
  const newer=checkoutRetryKey("a",200,cache,storage,random);expect(newer).not.toBe(key);
  // Old receipt may be displayed again, but must not clear a newer attempt.
  rememberCheckoutOrder(order,{accountId:"a",heat:200,key},storage);
  finishCheckoutOrder(order,"expired",storage);
  expect(checkoutRetryKey("a",200,cache,storage,random)).toBe(newer);
});
test("payment pagination commits the successful target only, and old-account responses cannot commit",()=>{
  const reads=createPaymentReads(),one=reads.begin("a",1);
  expect(reads.begin("a",2)).toBeNull();expect(reads.page).toBe(0);
  expect(reads.commit(one,"a")).toBe(true);expect(reads.page).toBe(1);reads.end(one);
  const two=reads.begin("a",2);reads.invalidate({resetPage:true});expect(two.signal.aborted).toBe(true);
  const fresh=reads.begin("b",0);
  expect(reads.commit(two,"b")).toBe(false);reads.end(two);expect(reads.current(fresh,"b")).toBe(true);
  expect(reads.commit(fresh,"a")).toBe(false);expect(reads.commit(fresh,"b")).toBe(true);
  expect(reads.page).toBe(0);
  expect(paymentPollDelay(119999,0)).toBe(5000);expect(paymentPollDelay(120000,0)).toBe(15000);
});

import {createShowroomRenderCache} from "../../shared/showroom-client-state.js";
test("unchanged view snapshots eliminate repeat image/card rebuilds, while changed quote/ownership still redraw",()=>{
 const cache=createShowroomRenderCache(),parts=[true,"account-ready",["car",500,"quote-a",false]];
 let draws=0;
 for(let i=0;i<100;i++)if(cache.changed("cars",structuredClone(parts)))draws++;
 expect(draws).toBe(1);
 expect(cache.changed("cars",[true,"account-ready",["car",500,"quote-a",true]])).toBe(true);
 expect(cache.changed("cars",[false,"account-ready",["car",500,"quote-a",true]])).toBe(true);
 expect(cache.changed("cars",[false,"account-ready",["car",500,"quote-a",true]])).toBe(false);
 expect(cache.changed("homes",parts)).toBe(true);
 cache.invalidate("homes");expect(cache.changed("homes",parts)).toBe(true);
});
