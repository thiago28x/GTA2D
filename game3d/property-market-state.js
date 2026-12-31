// A purchase must always reference the exact displayed address/quote, never a
// model listing or a stale confirmation from a detached DOM card.
export function matchingPropertyQuote(review, data) {
  if (!review || !Array.isArray(data?.properties)) return null;
  return data.properties.find(p => p.id===review.id && !p.owned && !p.storyOnly &&
    p.regionId===review.regionId && p.modelId===review.modelId && p.name===review.name &&
    p.storageKind===review.storageKind && Object.is(p.x,review.x) && Object.is(p.z,review.z) &&
    p.quoteVersion===review.quoteVersion && p.cashPrice===review.cashPrice &&
    p.heatPrice===review.heatPrice && p.capacity===review.capacity) ?? null;
}

export function indexPropertyMarket(data) {
  const byId=new Map(data.properties.map(p=>[p.id,p]));
  const byAddress=data.properties.slice().sort((a,b)=>
    Number(Boolean(a.storyOnly))-Number(Boolean(b.storyOnly))||a.cashPrice-b.cashPrice||
    String(a.name||"").localeCompare(String(b.name||"")));
  return {byId,byAddress};
}

// Preserve an idempotency receipt even when the POST response is lost. Multiple
// independently uncertain addresses can be reconciled by a fresh deeds list.
export class PropertyPurchaseIntents {
  constructor() { this.entries=new Map(); }
  begin(property,makeKey) {
    const id=JSON.stringify([property.id,property.quoteVersion]);
    let entry=this.entries.get(id);
    if(!entry)this.entries.set(id,entry={id,key:makeKey(),propertyId:property.id,uncertain:false});
    return entry;
  }
  uncertain(entry) { if(this.entries.get(entry.id)===entry)entry.uncertain=true; }
  clearEntry(entry) { if(this.entries.get(entry.id)===entry)this.entries.delete(entry.id); }
  recover(deeds) {
    const byProperty=new Map(deeds.map(deed=>[deed.propertyId,deed]));
    const recovered=new Map();
    for(const entry of this.entries.values()) {
      if(entry.uncertain&&byProperty.has(entry.propertyId))recovered.set(entry.propertyId,byProperty.get(entry.propertyId));
    }
    if(recovered.size)for(const entry of this.entries.values())if(recovered.has(entry.propertyId))this.entries.delete(entry.id);
    return [...recovered.values()];
  }
  clear(){this.entries.clear();}
}

export function propertyWalletKnown(data) {
  return Number.isSafeInteger(data?.money)&&Number.isSafeInteger(data?.heat);
}
export function validPropertyMarketStatus(data) {
  // The purchase-disabled in-memory backend intentionally withholds balances
  // while still returning authored addresses for preview.
  const previewOnly=data?.purchaseEnabled===false&&data.money===null&&data.heat===null;
  return Array.isArray(data?.properties)&&Array.isArray(data?.deeds)&&
    (propertyWalletKnown(data)||previewOnly)&&
    ((data.publicCapacity===null&&data.totalCapacity===null)||
      ([data.totalCapacity,data.publicCapacity].every(Number.isSafeInteger)&&
        data.publicCapacity>=0&&data.totalCapacity>=data.publicCapacity));
}
