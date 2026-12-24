import { expect, test } from "bun:test";
import { createIslandMapPins } from "../../game3d/island-map-pins.js";
import { TRAVIS_MOTORHOME_PRESET } from "../../shared/travis-interior-layout.js";

test("full-map mission and building pins are lazy and stable, with unchanged landing order", () => {
  let runs = 0, readObjects = 0;
  const markers = createIslandMapPins({
    map: { get objects() {
      readObjects++;
      return [
        { assetType: "house:hospital", name: "Hospital floor", pos: [1,0,2] },
        { assetType: "house:policeStation", name: "Removed", pos: [1,0,2], deleted:true },
        { assetType: "house:fireStation", pos: [NaN,0,2] },
      ];
    }},
    regionId: "island-fixture", buildingAnchors: [{ id:"cafe", signText:"A NICE DINER" }],
    interiorDoors: [{ x:2,z:3,buildingId:"cafe",type:"diner",label:"Diner" },
      { x:7,z:8,buildingId:"trailer",type:TRAVIS_MOTORHOME_PRESET,label:"Home" }],
    authoredCustoms: [{ x:4,z:5,label:"Customs" }],
    authoredDealerships: [{ x:5,z:6,label:"Dealer" }],
    garageLocation: { approach: {x:6,z:7} }, properties: [],
    missionRunner(regionId) {
      runs++;
      expect(regionId).toBe("island-fixture");
      return { anchors:{ intro:{x:1,z:7} },
        catalog:[{title:"Playable mission",steps:[{anchor:"intro"}]},{title:"Missing pin",steps:[{anchor:"unused"}]}] };
    },
  });
  const state = { garages:[{x:7,z:9,label:"Public garage"}], ownedIds:new Set(),
    namedNpcs:[{x:1,z:2,name:"Guide"}], player:{x:0,z:0} };
  expect([runs,readObjects]).toEqual([0,0]);
  const first=markers(state);
  expect(first.missions).toEqual([{x:1,z:7,name:"Playable mission"}]);
  expect(first.shops.map(({name})=>name)).toEqual(["A Nice Diner","Customs","Dealer","Public garage","Pay ’n Spray"]);
  expect(first.civic).toEqual([{x:1,z:2,name:"Hospital floor"}]);
  for(let frame=0;frame<60;frame++){
    state.player.x=frame;
    state.namedNpcs[0].z++;
    const next=markers(state);
    expect(next.missions).toBe(first.missions);
    expect(next.shops).toBe(first.shops);
    expect(next.civic).toBe(first.civic);
    expect(next.npcs[0].z).toBe(3+frame);
    expect(next.player.x).toBe(frame);
  }
  expect([runs,readObjects]).toEqual([1,1]);
});

test("ownership and garage access update immediately without rebuilding the city inventory", () => {
  let runs = 0;
  const markers = createIslandMapPins({map:{objects:[]},regionId:"island-fixture",buildingAnchors:[],interiorDoors:[],
    authoredCustoms:[],authoredDealerships:[],garageLocation:null,
    properties:[{id:"home-a",x:5,z:2,name:"New home"}],
    missionRunner(){runs++;return {anchors:{},catalog:[]};},
  });
  const args={garages:[],ownedIds:new Set(),namedNpcs:[],player:null};
  const guest=markers(args);
  expect(guest.homes).toHaveLength(0);
  expect(guest.ownedHomes).toHaveLength(0);
  const granted={...args, garages:[{x:5,z:4,label:"Owned garage",propertyId:"home-a"}],ownedIds:new Set(["home-a"])};
  const owner=markers(granted);
  expect(owner.homes).toEqual([{x:5,z:4,name:"Owned garage"}]);
  expect(owner.ownedHomes).toEqual([{x:5,z:2,name:"New home"}]);
  expect(owner.shops).toHaveLength(0);
  expect(markers(granted).ownedHomes).toBe(owner.ownedHomes);
  expect(markers(args).ownedHomes).toHaveLength(0);
  expect(runs).toBe(1);
});
