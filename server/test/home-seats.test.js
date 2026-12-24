import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {HOME_SEAT_ACTION,homePlayerSeats,homeSeatAt} from "../../shared/home-seats.js";
import {homeCanStand,homeFurnitureSites,homeRoute} from "../../shared/home-routines.js";
import {listProperties} from "../../shared/property-catalog.js";
import {createVisit,interactInside,moveInside} from "../../shared/interior-service.js";
import {interiorRoom} from "../../shared/interiors.js";
import {createHomeSeatController} from "../../game3d/home-seat-controller.js";

const map=JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url)));
const models=new Set(listProperties(map).map(p=>p.modelId));

test("each deed layout has real reachable seating with exactly one occupant per actual fixture",()=>{
  for(const type of models){
    const visit=createVisit(type,"owned");
    const sites=homePlayerSeats(type),allowed=sites.filter(seat=>seat.approach.some(p=>homeRoute(visit,interiorRoom(type).spawn,p)));
    expect(allowed.length,type).toBeGreaterThanOrEqual(1);
    expect(new Set(sites.map(p=>p.fixtureId)).size).toBe(sites.length);
    for(const seat of sites){
      const same=homeFurnitureSites(type).find(s=>s.action.id==="relax" && s.fixtureId===seat.fixtureId);
      expect({x:seat.x,z:seat.z,seat:seat.seat,heading:seat.heading}).toEqual(same.seat);
      const pos=seat.approach[0];
      expect(homeCanStand(visit,pos,.32)).toBe(true);
      expect(homeSeatAt(type,pos)?.id).toBeTruthy();
      expect(homeSeatAt(type,pos,{guestFixture:seat.fixtureId})?.id).not.toBe(seat.id);
      expect(homeSeatAt(type,pos,{cast:[{x:seat.x,z:seat.z,seat:.46}]})?.id).not.toBe(seat.id);
    }
    expect(homeSeatAt(type,{x:100,z:100})).toBeNull();
  }
});

test("owned-home seating uses current fixture reach; leaves the authoritative player on foot and clears on walking",async()=>{
  const type="palm_bend_garage_house",interior=createVisit(type,"home"),player={id:"fixture-owner",interior,vehicleId:null};
  const first=homePlayerSeats(type)[0];
  Object.assign(interior.position,first.approach[0]);
  const action=(op="sit",visitId=interior.visitId)=>interactInside(null,player,{visitId,action:HOME_SEAT_ACTION,op,
    txId:crypto.randomUUID(),seat:{x:999,z:999,seat:99},fixtureId:"tampered"});
  expect((await action()).code).toBe("HOME_SEAT_OWNERS_ONLY");
  Object.assign(interior,{propertyAccess:"owner",property:{id:"deed",access:"owner"}});
  expect((await action("sit","stale")).code).toBe("STALE_VISIT");
  player.isImpersonation=true;
  expect((await action()).code).toBe("HOME_SEAT_OWNERS_ONLY");
  player.isImpersonation=false;
  Object.assign(interior.position,{x:99,z:99});
  expect((await action()).code).toBe("HOME_SEAT_UNAVAILABLE");
  Object.assign(interior.position,first.approach[0]);
  interior.homeGuestFixture=first.fixtureId;
  expect((await action()).code).toBe("HOME_SEAT_UNAVAILABLE");
  interior.homeGuestFixture=null;
  player.storyFreeze=true;
  expect((await action()).code).toBe("HOME_SEAT_UNAVAILABLE");
  player.storyFreeze=false;
  const initial={...interior.position};
  const seated=await action();
  expect(seated).toMatchObject({ok:true,seat:{x:first.x,z:first.z,seat:first.seat}});
  expect(interior.position).toEqual(initial);
  expect(interior.hostSeat.id).toBe(first.id);
  expect((await action("stand")).seat).toBeNull();
  expect(interior.hostSeat).toBeNull();
  expect((await action()).ok).toBe(true);
  expect(moveInside(interior,{visitId:interior.visitId,steps:[[.02,0,1]]})).toBe(true);
  expect(interior.hostSeat).toBeNull();
  expect(homeCanStand(interior,interior.position)).toBe(true);
});

test("controller drops late receipts after walking or changing room and handles synchronous Solo acknowledgement",()=>{
  const type="trailer_gulfstream",p=homePlayerSeats(type)[0],state={type,
    visitId:"room-1",propertyAccess:"owner",property:{id:"deed",access:"owner"},cast:[]};
  const calls=[],messages=[];
  const visual={active:false,set(seat){this.active=Boolean(seat);},stand(){this.active=false;},clear(){this.active=false;}};
  let count=0,sync=false;
  const ui=createHomeSeatController({visit:()=>state,visual,notify:text=>messages.push(text),clock:()=>1000,
    receipt:()=>"receipt-"+(++count),send:(op,txId)=>{
      calls.push({op,txId});
      if(sync)ui.receive({ok:true,visitId:state.visitId,txId,seat:op==="sit"?p:null});
      return true;
    }});
  expect(ui.prompt(p.approach[0])).toMatchObject({kind:"sitHomeSeat"});
  expect(ui.request("sit")).toBe(true);
  ui.update({moving:true});
  expect(ui.receive({ok:true,visitId:state.visitId,txId:calls[0].txId,seat:p})).toBe(false);
  expect(visual.active).toBe(false);
  expect(ui.request("sit")).toBe(true);
  state.visitId="room-2";
  expect(ui.receive({ok:true,visitId:"room-1",txId:calls[1].txId,seat:p})).toBe(false);
  ui.clear();sync=true;
  expect(ui.request("sit")).toBe(true);
  expect(visual.active).toBe(true);
  expect(ui.prompt(p.approach[0],{standOnly:true,touch:true})).toMatchObject({kind:"standHomeSeat"});
  ui.update({interrupted:true});
  expect(calls.at(-1).op).toBe("stand");
  expect(visual.active).toBe(false);
  expect(messages).toEqual([]);
});
