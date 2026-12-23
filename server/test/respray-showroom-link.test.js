import {test,expect} from "bun:test";
import {rememberResprayHint,readResprayHint} from "../../game3d/respray-showroom-link.js";
test("paint storefront only records a short-lived account-scoped navigation hint",()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const now=Date.now();
 expect(rememberResprayHint(storage,"a","pink",now)).toBe(true);
 expect(readResprayHint(storage,"a",now)).toEqual({paintId:"pink",at:now});
 expect(readResprayHint(storage,"b",now)).toBeNull();
 expect(readResprayHint(storage,"a",now+13*3600000)).toBeNull();
 expect(rememberResprayHint(storage,"a","fake",now)).toBe(false);
 data.set("tv-showroom-respray:a",JSON.stringify({paintId:"pink",at:now,x:999,z:999}));
 expect(readResprayHint(storage,"a",now)).toEqual({paintId:"pink",at:now});
});
