import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {listProperties} from "../../shared/property-catalog.js";
import {createVisit,interactInside} from "../../shared/interior-service.js";
import {homeRoute,fridgeAt} from "../../shared/home-routines.js";
import {homeSeatAt} from "../../shared/home-seats.js";
import {homeTelevisions,homeTelevisionAt,HOME_TV_ACTION} from "../../shared/home-tv.js";
import {wardrobeAt} from "../../shared/home-wardrobe.js";
import {createHomeGuest,homeGuestRequest,stepHomeGuest} from "../../shared/home-guest.js";
import {companionProfile} from "../../shared/companions.js";
import {createHomeTvController,homeTvPrompt,homeTvText} from "../../game3d/home-tv-ui.js";

const type="palm_bend_garage_house";
const owned=()=>Object.assign(createVisit(type,"test-door"),{propertyAccess:"owner",property:{id:"deed",access:"owner"}});
const set=(player,tv,enabled,extra={})=>interactInside(null,player,{
  action:HOME_TV_ACTION,visitId:player.interior.visitId,txId:crypto.randomUUID(),fixtureId:tv.fixtureId,enabled,...extra,
});

test("authored home TVs have a usable approach without masking the wardrobe, fridge or seating",()=>{
  const map=JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url)));
  const layouts=new Set(listProperties(map).map(p=>p.modelId));
  let count=0;
  for(const layout of layouts){
    const visit=createVisit(layout,"door");
    for(const tv of homeTelevisions(layout)){
      count++;
      expect(tv.approach.some(p=>homeRoute(visit,visit.position,p) && !wardrobeAt(layout,p) &&
        !homeSeatAt(layout,p) && !fridgeAt(layout,p) && homeTelevisionAt(layout,p)?.fixtureId===tv.fixtureId),layout).toBe(true);
    }
  }
  expect(count).toBeGreaterThanOrEqual(7);
  expect(homeTelevisions("trailer_gulfstream")).toEqual([]);
  expect(homeTelevisions("diner")).toEqual([]);
});

test("the switch requires a live owner within reach and stays in that private visit",async()=>{
  const tv=homeTelevisions(type)[0],a=owned(),b=owned(),player={id:"host",interior:a};
  expect((await set(player,tv,true)).code).toBe("HOME_TV_TOO_FAR");
  Object.assign(a.position,tv.approach[0]);
  expect((await set(player,tv,true,{visitId:b.visitId})).code).toBe("STALE_VISIT");
  expect((await set(player,tv,true,{fixtureId:"furniture:99"})).code).toBe("HOME_TV_TOO_FAR");
  expect((await set(player,tv,1)).code).toBe("INVALID_TRANSACTION");
  a.propertyAccess="tour";
  expect((await set(player,tv,true)).code).toBe("PROPERTY_TOUR_READ_ONLY");
  a.propertyAccess="owner";player.isImpersonation=true;
  expect((await set(player,tv,true)).code).toBe("HOME_TV_OWNERS_ONLY");
  player.isImpersonation=false;player.missions={runner:{run:{status:"reward_pending"}}};
  expect((await set(player,tv,true)).code).toBe("HOME_TV_UNAVAILABLE");
  player.missions=null;
  for(let i=0;i<2;i++)expect(await set(player,tv,true)).toEqual({ok:true,fixtureId:tv.fixtureId,enabled:true});
  expect(b.homeTvSettings).toBeUndefined();
  expect(homeTvPrompt(a,a.position,a.homeTvSettings,null)).toMatchObject({enabled:false,text:"E · Turn off TV"});
  expect(homeTvPrompt(a,a.position,a.homeTvSettings,null,{touch:true})).toMatchObject({enabled:false,text:"Turn off TV"});
  expect(await set(player,tv,false)).toEqual({ok:true,fixtureId:tv.fixtureId,enabled:false});
  expect(homeTvPrompt(a,a.position,a.homeTvSettings,{id:"watch",fixtureId:tv.fixtureId})).toMatchObject({enabled:true,text:"E · Turn on TV"});
  expect(homeTvText("on","pt-BR")).toBe("Ligar a TV");
  expect(homeTvText("off","es")).toBe("Apagar la tele");
  expect(homeTvText("off","it")).toBe("Spegni la TV");
});

test("quiet guest starts reading on the same cushion when the host switches off the TV",async()=>{
  const tv=homeTelevisions(type)[0],visit=owned(),player={id:"host",interior:visit};
  Object.assign(visit.position,tv.approach[0]);
  await set(player,tv,true);
  const guest=createHomeGuest(visit,companionProfile("companion:kandy"),0,()=>.3);
  const arrived=stepHomeGuest(guest,visit,null,3500),actor={...arrived.point,companion:true,seat:0};
  // The host at the switch is in conversation range and leaves the actual
  // walk clear. Standing in the guest's doorway space must not accept it.
  Object.assign(visit.position,arrived.point);
  expect(homeGuestRequest(guest,visit,actor,"watch",3550)).toEqual({problem:"home_request_make_room"});
  expect(visit.homeGuestFixture).toBeUndefined();
  Object.assign(visit.position,tv.approach[0]);
  expect(homeGuestRequest(guest,visit,actor,"watch",3600).cue).toBe("home_request_watch");
  for(let t=3650;t<=16000 && !actor.homeRoutine;t+=50)stepHomeGuest(guest,visit,actor,t);
  expect(actor.homeRoutine).toMatchObject({id:"watch",fixtureId:tv.fixtureId,screenAlreadyOn:true});
  const {x,z,heading,seat}=actor;
  const {bagPoint}=actor.homeRoutine,fixture=visit.homeGuestFixture;
  Object.assign(visit.position,tv.approach[0]);
  expect((await set(player,tv,false)).ok).toBe(true);
  guest.state.spokenAt=-Infinity;
  expect(stepHomeGuest(guest,visit,actor,guest.lastTick+50)).toEqual({kind:"actor",cue:"home_tv_off"});
  expect(actor).toMatchObject({x,z,heading,seat,homeRoutine:{id:"read",seatFixtureId:fixture,bagPoint}});
  expect(visit.homeGuestFixture).toBe(fixture);
  expect(homeGuestRequest(guest,visit,actor,"watch",guest.lastTick+13_000)).toEqual({problem:"home_request_tv_off"});
});

test("late or mismatched TV receipts cannot power a different room",()=>{
  const settings=new Map(),sent=[],notes=[];
  let visit=owned(),now=100,receipt=0;
  const ui=createHomeTvController({visit:()=>visit,settings,notify:m=>notes.push(m),clock:()=>now,
    receipt:()=>"tv-receipt-"+(++receipt),send:(change,txId)=>{sent.push({...change,txId,visitId:visit.visitId});return true;}});
  const expected={fixtureId:homeTelevisions(type)[0].fixtureId,enabled:true};
  expect(ui.request(expected)).toBe(true);
  expect(ui.request(expected)).toBe(false);
  now+=1801;
  expect(ui.request(expected)).toBe(true);
  expect(ui.receive({...sent[0],ok:true})).toBe(false);
  expect(ui.receive({...sent[1],ok:true,fixtureId:"furniture:forged"})).toBe(true);
  expect(settings.size).toBe(0);
  expect(notes.length).toBe(1);
  expect(ui.request(expected)).toBe(true);
  visit=owned();
  expect(ui.receive({...sent[2],ok:true})).toBe(false);
  expect(ui.request(expected)).toBe(true);
  expect(ui.receive({...sent[3],ok:true})).toBe(true);
  expect(settings.get(expected.fixtureId)).toBe(true);
  ui.clear();
  expect(settings.size).toBe(0);
});
