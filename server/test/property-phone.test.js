import { expect, test, mock } from "bun:test";
import { propertyClient, propertyPurchaseBlock } from "../../game3d/property-market.js";

const home={id:"vice-key-1:example",cashPrice:7000,heatPrice:0,capacity:1,quoteVersion:"v1"};
const account={purchaseEnabled:true,premiumEnabled:false,money:7000,heat:0};

test("phone distinguishes story/owned/preview/affordability and fails closed without a valid quote",()=>{
  expect(propertyPurchaseBlock(home,account)).toBe("");
  expect(propertyPurchaseBlock({...home,owned:true},account)).toBe("owned");
  expect(propertyPurchaseBlock({...home,storyOnly:true},account)).toBe("story");
  expect(propertyPurchaseBlock(home,{...account,purchaseEnabled:false})).toBe("preview");
  expect(propertyPurchaseBlock({...home,heatPrice:1000},account)).toBe("preview");
  expect(propertyPurchaseBlock({...home,heatPrice:1000},{...account,premiumEnabled:true})).toBe("heat");
  expect(propertyPurchaseBlock(home,{...account,money:6999})).toBe("funds");
  expect(propertyPurchaseBlock({...home,quoteVersion:null},account)).toBe("preview");
  expect(propertyPurchaseBlock({...home,heatPrice:NaN},account)).toBe("preview");
});

test("phone GETs status separately; buy posts address, quote and replay key, never balances/prices/capacity",async()=>{
  const old=globalThis.fetch;
  const fetcher=mock(async()=>Response.json({ok:true}));
  globalThis.fetch=fetcher;
  try {
    const client=propertyClient({apiUrl:"https://game.test",getToken:()=>"test-user",regionId:"vice-key-1"});
    await client.load();
    expect(fetcher.mock.calls[0][0]).toBe("https://game.test/api/properties?regionId=vice-key-1");
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("Bearer test-user");
    await client.buy(home,"deed-request-01");
    const [url,req]=fetcher.mock.calls[1];
    expect(url).toBe("https://game.test/api/properties/buy");
    expect(req.method).toBe("POST");
    expect(JSON.parse(req.body)).toEqual({regionId:"vice-key-1",propertyId:home.id,quoteVersion:"v1",idempotencyKey:"deed-request-01"});
    await expect(propertyClient({getToken:()=>""}).buy(home,"unused")).rejects.toThrow("UNAUTHORIZED");
    expect(fetcher).toHaveBeenCalledTimes(2);
  } finally {globalThis.fetch=old;}
});
