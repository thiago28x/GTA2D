import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
test("image vinyl art is fetched only on demand and concurrent previews share one request",async()=>{
  const Original=globalThis.Image,requests=[];
  globalThis.Image=class {
    set src(url){requests.push(url);queueMicrotask(()=>this.onload?.());}
  };
  try{
    const {waitForVinylArt,artReady}=await import("../../auto-shop/garage.js");
    expect(requests).toHaveLength(0);
    expect(await waitForVinylArt("stock")).toBe(true);
    expect(requests).toHaveLength(0);
    const a=waitForVinylArt("itasha-ember"),b=waitForVinylArt("itasha-ember");
    expect(artReady("itasha-ember")).toBe(false);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("itasha-ember-vinyl.webp");
    expect(await a).toBe(true);expect(await b).toBe(true);
    expect(artReady("itasha-ember")).toBe(true);
    expect(artReady("ghost-maid")).toBeFalsy();
    expect(await waitForVinylArt("straw-captain")).toBe(true);
    expect(requests).toHaveLength(2);
    expect(requests[1]).toContain("straw-captain-hood.webp");
  }finally{globalThis.Image=Original}
});
