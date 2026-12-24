import { expect, test } from "bun:test";
import { IslandMap } from "../../game3d/island-map.js";

test("fullscreen map installs overview before visible pins and never creates an independent frame loop", () => {
  const savedDocument = globalThis.document, savedWindow = globalThis.window;
  const seen = [];
  globalThis.document = { body:{classList:{toggle:(cls,on)=>seen.push([cls,on])}} };
  globalThis.window = { innerWidth:800, innerHeight:500, devicePixelRatio:1 };
  try {
    let overview = false;
    let displayedWorld = false;
    const map = Object.assign(Object.create(IslandMap.prototype), {
      root:{hidden:true},
      canvas:{
        width:0,height:0,style:{},hasPointerCapture:id=>id===75,
        releasePointerCapture:id=>seen.push(["release",id]),
      },
      ctx:new Proxy({ measureText:()=>({width:60}) }, { get:(object,key)=>object[key] ?? (()=>{}) }),
      routeStatus:{},clearRoute:{}, _hits:[], _labelWidths:new Map(), filters:new Set(["shop"]),
      open:false, _drag:null,
      onToggle:(active)=>{ overview=active; seen.push(["mode",active]); },
      getMarkers:()=>({shops:[{x:300,z:285,name:"Diner"}]}),
      getNavigation:()=>({waypoint:null,route:null}), getZoom:()=>1.2,
      project(x,z){
        expect(overview).toBe(true);
        expect(displayedWorld).toBe(true);
        seen.push(["project",x,z]);
        return [x,z];
      },
      onWaypoint:pin=>seen.push(["waypoint",pin]),
    });
    map.setOpen(true);
    expect(map._hits).toHaveLength(0);
    expect(map.root.hidden).toBe(false);
    expect(seen).toEqual([["island-map-open",true],["mode",true]]);
    displayedWorld = true;
    map.draw(333);
    expect(map.hitPin(300,285).name).toBe("Diner");
    map.selectWaypoint(map.hitPin(300,285));
    expect(seen.at(-1)).toEqual(["waypoint",{x:300,z:285,name:"Diner"}]);
    map._drag={id:75};
    map.setOpen(false);
    expect(seen.slice(-3)).toEqual([["island-map-open",false],["release",75],["mode",false]]);
    expect(map.root.hidden).toBe(true);
    expect(map.hitPin(300,285)).toBeNull();
    map.draw(400);
    expect(seen.filter(ev=>ev[0]==="project")).toHaveLength(1);
  } finally {
    if (savedDocument === undefined) delete globalThis.document; else globalThis.document = savedDocument;
    if (savedWindow === undefined) delete globalThis.window; else globalThis.window = savedWindow;
  }
});

test("an unavailable 2D overlay leaves the 3D game frame alone", () => {
  const map = Object.assign(Object.create(IslandMap.prototype), {open:true,ctx:null});
  expect(() => map.draw(0)).not.toThrow();
});
