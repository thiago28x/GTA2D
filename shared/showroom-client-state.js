// Pure client guards for HEAT checkout and shop account continuity.
// The server/Stripe still own price, entitlement, debit and payment truth.
const KEY_PATTERN=/^[\w-]{8,100}$/;
export const PAYMENT_ORDER_ID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function safeSessionStorage(){try{return globalThis.sessionStorage??null;}catch{return null;}}
export function accountStillMatches(selection,{token,accountId,walletToken}={}){
  return Boolean(selection?.token&&selection?.accountId&&selection.token===token&&selection.accountId===accountId&&selection.token===walletToken);
}
export function currentHeatPack(pack,packs){
  if(!Number.isSafeInteger(pack?.heat)||pack.heat<=0||!Number.isSafeInteger(pack?.cents)||pack.cents<=0||!Array.isArray(packs))return null;
  return packs.find(p=>p?.heat===pack.heat&&p.cents===pack.cents)??null;
}
const retryName=(accountId,heat)=>"tv-showroom-checkout:"+accountId+":"+heat;
const orderName=orderId=>"tv-showroom-checkout-order:"+orderId;
export function checkoutRetryKey(accountId,heat,cache,storage=safeSessionStorage(),random=()=>crypto.randomUUID()){
  if(typeof accountId!=="string"||!accountId||!Number.isSafeInteger(heat)||heat<=0)throw new Error("Invalid checkout identity");
  const name=retryName(accountId,heat),previous=cache.get(name);
  let value,readable=false;
  try{if(storage){value=storage.getItem(name);readable=true;}}catch{}
  // A restored page may retain its old in-memory key after the receipt
  // page deleted the persisted one. Only fall back to cache when storage
  // was inaccessible or that key could not previously be persisted.
  if(!KEY_PATTERN.test(value??"")&&(!readable||!previous?.persisted))value=previous?.key;
  if(!KEY_PATTERN.test(value??""))value=random();
  let persisted=false;try{if(storage){storage.setItem(name,value);persisted=true;}}catch{}
  cache.set(name,{key:value,persisted});return value;
}
export function clearCheckoutRetry(accountId,heat,key,cache,storage=safeSessionStorage()){
  const name=retryName(accountId,heat);
  if(cache?.get(name)?.key===key)cache.delete(name);
  try{if(storage?.getItem(name)===key)storage.removeItem(name);}catch{}
}
export function rememberCheckoutOrder(orderId,{accountId,heat,key},storage=safeSessionStorage()){
  if(typeof orderId!=="string"||!PAYMENT_ORDER_ID.test(orderId)||typeof accountId!=="string"||!accountId||!Number.isSafeInteger(heat)||heat<=0||!KEY_PATTERN.test(key??""))return false;
  try{if(!storage)return false;storage.setItem(orderName(orderId),JSON.stringify({accountId,heat,key}));return true;}catch{return false;}
}
export function finishCheckoutOrder(orderId,status,storage=safeSessionStorage()){
  if(typeof orderId!=="string"||!PAYMENT_ORDER_ID.test(orderId)||!["paid","expired","refunded","partial","disputed"].includes(status)||!storage)return false;
  try{
    const entry=JSON.parse(storage.getItem(orderName(orderId))??"null");
    if(!entry||typeof entry.accountId!=="string"||!Number.isSafeInteger(entry.heat)||!KEY_PATTERN.test(entry.key??""))return false;
    clearCheckoutRetry(entry.accountId,entry.heat,entry.key,null,storage);
    storage.removeItem(orderName(orderId));return true;
  }catch{return false;}
}
export function checkoutDestination(result){
  if(typeof result?.orderId!=="string"||!PAYMENT_ORDER_ID.test(result.orderId)||typeof result?.url!=="string")throw new Error("Invalid checkout receipt");
  const url=new URL(result.url);
  if(url.origin!=="https://checkout.stripe.com"||url.username||url.password)throw new Error("Unexpected checkout destination");
  return url;
}

// Page offsets change only after the current account's successful read;
// rapid clicks cannot advance twice or let old-account receipts reappear.
export function createPaymentReads(){
  let active=null,page=0,epoch=0;
  const state={
    get page(){return page;},
    get pending(){return active!==null;},
    begin(token,target=page){
      if(active||!token||!Number.isSafeInteger(target)||target<0||target>1000000)return null;
      const controller=new AbortController();active={token,page:target,epoch,controller,signal:controller.signal};return active;
    },
    current(request,token){return Boolean(request&&active===request&&request.epoch===epoch&&request.token===token&&!request.signal.aborted);},
    commit(request,token){if(!state.current(request,token))return false;page=request.page;return true;},
    end(request){if(active===request)active=null;},
    invalidate({resetPage=false}={}){if(active)active.controller.abort();active=null;epoch++;if(resetPage)page=0;},
  };
  return state;
}
export function paymentPollDelay(now,pendingSince){return now-pendingSince<120000?5000:15000;}

// Compare only a view's explicit display inputs. New JSON object identity or
// an identical wallet response should not replace images and focused controls.
export function createShowroomRenderCache(){
  const stamps=new Map();
  return {
    changed(view,parts){const stamp=JSON.stringify(parts);if(stamps.get(view)===stamp)return false;stamps.set(view,stamp);return true;},
    invalidate(view){if(view===undefined)stamps.clear();else stamps.delete(view);},
  };
}
