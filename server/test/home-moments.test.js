import {expect,test} from "bun:test";
import {createVisit} from "../../shared/interior-service.js";
import {interiorRoom} from "../../shared/interiors.js";
import {homeCanStand} from "../../shared/home-routines.js";
import {HOME_PLAYFUL_MOMENTS,homeDecorationCue,homeImprovClear,homeLoungeSpots,homeSeatNotice} from "../../shared/home-moments.js";
import {createHomeGuest,stepHomeGuest} from "../../shared/home-guest.js";
import {COMPANION_LINES,pickCompanionLine} from "../../shared/companion-copy.js";

function house(){
  const visit=createVisit("biscayne_l_wing","test-home");
  return Object.assign(visit,{propertyAccess:"owner",property:{id:"test-deed",access:"owner"}});
}
function space(visit,radius=.72){
  for(const point of homeLoungeSpots(visit.type)){
    for(const angle of [0,1.57,3.14,4.71,.79,2.35,3.93,5.50]){
      const distance=radius+.52;
      const host={x:point.x+Math.sin(angle)*distance,z:point.z+Math.cos(angle)*distance};
      Object.assign(visit.position,host);
      if(homeCanStand(visit,host,.32)&&homeImprovClear(visit,point,radius))return {host,point};
    }
  }
  throw Error("No actual Biscayne rehearsal space");
}
const prepareGuest=(visit,persona,now=64_000)=>{
  const g=createHomeGuest(visit,{personality:persona},0,()=>.2,{present:true});
  Object.assign(g.state,{recent:["relax","read"],nextAt:now});
  return g;
};

test("visitors use different silent emotes at safe living-floor spots, not every time they idle",()=>{
  for(const [persona,{options:[spec]}] of Object.entries(HOME_PLAYFUL_MOMENTS)){
    const visit=house(),{point}=space(visit,spec.radius),guest=prepareGuest(visit,persona),actor={...point,companion:true,seat:0};
    expect(homeCanStand(visit,point,spec.radius)).toBe(true);
    expect(stepHomeGuest(guest,visit,actor,50_900)).toBeNull();
    for(let now=64_000;now<71_000&&!actor.homeRoutine;now+=50)stepHomeGuest(guest,visit,actor,now);
    expect(actor.homeRoutine,persona).toMatchObject({id:"improv",clip:spec.clip,ms:spec.ms,fixtureId:null,seatFixtureId:null});
    expect(homeImprovClear(visit,actor,spec.radius),persona).toBe(true);
    expect(guest.didImprov).toBe(true);
    expect(visit.homeGuestFixture).toBeNull();
    const sameX=actor.x,sameZ=actor.z;
    // No stepping through the host to continue the gag.
    Object.assign(visit.position,{x:actor.x+.25,z:actor.z});
    expect(stepHomeGuest(guest,visit,actor,guest.lastTick+50)).toEqual({kind:"actor"});
    expect(actor.homeRoutine).toBeNull();
    expect([actor.x,actor.z]).toEqual([sameX,sameZ]);
    expect(guest.didImprov).toBe(true);
  }
  const visit=house(),{point}=space(visit),guest=prepareGuest(visit,"quiet"),actor={...point,companion:true,seat:0};
  const origin=interiorRoom(visit.type).spawn;
  expect(homeCanStand(visit,origin)).toBe(true);
  for(let now=64_000;now<103_000;now+=50){
    stepHomeGuest(guest,visit,actor,now);
    expect(actor.homeRoutine?.id).not.toBe("improv");
  }
  expect(guest.didImprov).toBe(false);
});

test("the guest quietly notices one settled seat, not every sit or a person behind a wall",()=>{
  const visit=house(),{point,host}=space(visit),actor={...point,companion:true,seat:0};
  const g=prepareGuest(visit,"quiet"),seat={...host,id:"cushion"};
  visit.hostSeat=seat;
  expect(homeSeatNotice(g,visit,actor,20_000)).toBeNull();
  expect(homeSeatNotice(g,visit,actor,23_299)).toBeNull();
  expect(homeSeatNotice(g,visit,actor,23_300)).toEqual({kind:"note",cue:"home_notice_seat"});
  expect(g.noticedSeat).toBe(true);
  visit.hostSeat=null;expect(homeSeatNotice(g,visit,actor,48_600)).toBeNull();
  visit.hostSeat={...seat};
  expect(homeSeatNotice(g,visit,actor,55_900)).toBeNull();
  const hidden=prepareGuest(visit,"quiet");
  visit.hostSeat={x:host.x+9,z:host.z,id:"distant"};
  expect(homeSeatNotice(hidden,visit,actor,28_000)).toBeNull();
  expect(homeSeatNotice(hidden,visit,actor,32_000)).toBeNull();
  expect(hidden.noticedSeat).toBe(false);
});

test("localized home asides actually describe the selected furnishing",()=>{
  expect(homeDecorationCue({action:{id:"read",cue:"home_read"},litCorner:true},"quiet")).toBe("home_notice_lamplight");
  expect(homeDecorationCue({action:{id:"read",cue:"home_read"},litCorner:false},"quiet")).toBe("home_read");
  expect(homeDecorationCue({action:{id:"relax"},fixtureType:"entryBench"},"daylight")).toBe("home_notice_entry");
  expect(homeDecorationCue({action:{id:"admire"},fixtureType:"boatingBoard"},"daylight")).toBe("home_notice_boats");
  expect(homeDecorationCue({action:{id:"admire",cue:"home_art"},fixtureType:"artwork"},"daylight")).toBe("home_art");
  for(const cue of [...Object.values(HOME_PLAYFUL_MOMENTS).flatMap(x=>x.options.map(y=>y.cue)),"home_notice_seat","home_notice_seat_space","home_notice_lamplight","home_notice_entry","home_notice_boats"]){
    const line=COMPANION_LINES[pickCompanionLine("companion:kandy",cue,new Map(),()=>.1,"quiet")];
    expect(line,cue).toHaveLength(4);
    expect(line.every(text=>text.length>10),cue).toBe(true);
  }
});
