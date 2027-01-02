import {COLLECTION_VENUES} from "./collection-venues.js";
import {legacySeat} from "./furniture-seating.js";
import { crowdNpcForBodyPreset, getNpc, npcDialogueLine } from "./npc-registry.js";
import { BAR_LAYOUTS } from "./bar-layouts.js";
import { GATOR_GALS_ROOM } from "./gator-gals-room.js";
import { isServiceInterior } from "./service-interiors.js";
import {casinoGuestCast} from "./casino-guests.js";
import {isLandmarkActorType,landmarkGuestCast} from "./landmark-interior-cast.js";
import { STOCKROOM, SHOP_COUNTER, INTERIOR_TYPES, interiorRoom, isHomeInterior } from "./interiors.js";

// Local names and roles dress the registry's tier-0 characters for a venue.
// The same model may also belong to a named contact with a separate story.
const hosts = {
  grocery: ["Rosa", "pawn_clerk", "Grocer", "Just put the citrus out. Get some before the lunch rush."],
  gatorGals: ["Joanie", "diner_waitress", "Cashier", "Welcome to Gator Gal’s. The Swamp Stack bites back. The fries don’t."],
  diner: ["Nell", "diner_waitress", "Server", "Take a booth. I'll get you something hot."],
  donut: ["Bea", "barista_girl", "Baker", "Coffee's fresh. The pink ones are still warm."],
  barber: ["Vic", "retro_rocker", "Barber", "Your turn. Want to try a different look?"],
  ammuNation: ["Gus", "mechanic_bob", "Dealer", "Comes with a full magazine. Keep it holstered in here."],
  surf: ["Kai", "beach_surfer", "Surf crew", "Wind's picking up beyond the reef. Pack for a long day."],
  bar: ["Lou", "biker_heavy", "Bartender", "What'll it be?"],
  tikiBar: ["Sunny", "bikini_coral", "Bartender", "Rum Runner? I press the lime right here."],
  neonBar: ["Reed", "biker_heavy", "Bartender", "Winner stays on the table. Loser gets the next round."],
  fishBar: ["Cap", "marina_fisher", "Bartender", "Catch came in an hour ago. Hungry?"],
};

// Name, body preset, routine, x, z, heading, seat height (0 for standing), local lines.
const residents = {
  barber: [
    ["Mo","afro_groove","trim",-3.6,-.57,Math.PI,.73,"Just the sides. Took me a year to grow the rest.","Think he's got the back even?"],
    ["Jen","artist_bob","trim",1.2,-.57,Math.PI,.73,"I've got a gig tonight. No pressure, Vic.","That mirror makes this place look twice as big."],
    ["Sam","skater_kid","wait",.95,2.17,Math.PI,.56,"I'm after the guy by the window.","Been reading the same three magazines since May."],
    ["Fran","diner_waitress","cut",-2.78,-.55,-Math.PI/2,0,"Hold still, Mo. Just a little off the sides.","Vic can fit you in at the next chair."],
  ],
  tikiBar: [
    ["Lola","bikini_lilas","sip",-1.32,-.52,Math.PI,.89,"Sunny puts a little nutmeg in mine.","Ask for the rum runner. Save the umbrella."],
    ["Paz","bikini_vermelho","sip",3.46,2.77,Math.PI,.89,"That's my last boat out there.","One more song, then I'm going home."],
    ["Raya","bikini_turquesa","sip",-4.25,.61,.58,.89,"The tide turned early today.","Watch those rocks at the north end."],
  ],
  neonBar: [
    ["Ash","night_clubber","sip",-4.34,-2.07,Math.PI,.89,"Reed knows my order by the sound of my bike.","That jukebox still owes me a quarter."],
    ["Val","diva_noite","sip",3.76,-4.91,0,.78,"I've got next on the pool table.","Bank it off the long rail."],
    ["Ace","musa_dia","play",5.22,-1.46,2.05,0,"Almost beat my high score. Almost.","The left button sticks. Give it a tap."],
  ],
  fishBar: [
    ["Sal","sailor_girl","sip",2.03,-1.21,Math.PI,.89,"That snapper on the wall? My uncle caught it.","Cap tells it bigger every year."],
    ["Mia","coral_breeze","eat",-7,.42,Math.PI/2,.74,"Long morning hauling traps. Pass the lemon?","Best seat in the house when it rains."],
    ["Dee","resort_sunhat","eat",-5.1,.35,-Math.PI/2,.74,"I came for the sunset and stayed for the fish.","The red one in the tank is called Roy."],
    ["Tia","lucia_casual","sip",2.69,1.48,-Math.PI/2,.89,"The compass on this floor points to lunch.","I was meant to leave two days ago."],
  ],
  bar: [
    ["Pat","modelo_fashion","sip",-2.6,SHOP_COUNTER.stoolZ,Math.PI,.89,"You play pool?","Lou keeps the good cues behind the bar."],
    ["Jo","night_clubber","sip",2.6,SHOP_COUNTER.stoolZ,Math.PI,.89,"Same seat every Friday.","Next round's on the winner."],
  ],
  gatorGals: [
    ["Mick","dock_worker","eat",-4.52,-.09,Math.PI,.48,
      "I get the Swamp Stack after every shift.","She knows not to ask if I want pickles."],
    ["Luz","skater_kid","sip",4.52,2.81,Math.PI,.48,
      "Key lime shake. Trust me.","I get it with fries and dip them in. Don’t tell Joanie."],
  ],
  diner: [
    ["Kit","jogger_woman","eat",-2.4,1.75,Math.PI,.51,"Breakfast all day. That's the deal.","Nell knows how I like my eggs."],
    ["Bud","heavy_tourist","eat",2.4,.05,0,.51,"I always order two plates.","No need to hurry here."],
  ],
  donut: [
    ["Al","postman_al","sip",2.4,1.75,Math.PI,.51,"First stop on my route.","Coffee keeps the mail moving."],
    ["Mae","grandma_hat","eat",-2.4,.05,0,.51,"See that pink one? That's mine.","I get a box for the grandkids."],
  ],
  grocery: [
    ["Nico","postman_al","browse",-3.3,-.45,-Math.PI/2,0,"I can smell that bread from two blocks away.","Rosa saves the end pieces for me."],
    ["Mel","beach_aunt","browse",3.3,1.25,Math.PI/2,0,"They restock on Thursdays.","Check the fruit by the door."],
  ],
  surf: [["Sol","jason_coastal","browse",-3.52,.22,-Math.PI/2,0,"Short board or long board?","I like the yellow one."]],
  ammuNation: [["Lee","hiker_sam","browse",3.04,.51,Math.PI/2,0,"Gus sells armor at the register.","Your new gear shows up in the wheel outside."]],
};

// Name, body preset, dance, x, z, heading, and conversation. These pockets
// are off the route from the door to the counter and clear of the furniture.
const dancers = {
  tikiBar: [
    ["Miko","bikini_turquesa","two-step",-.99,1.38,-.17,"They put this one on for me.","Hang around. The next one's even better."],
    ["Nina","bikini_coral","hands-up",1.22,1.56,.52,"This is my favorite part.","Sunny, turn it up!"],
    ["Coco","bikini_vermelho","shoulder-roll",-1.36,2.88,2.48,"I came straight from the beach.","There's always room for one more."],
  ],
  neonBar: [
    ["Jules","neon_club","hands-up",-.35,-.43,-.34,"I spent my last quarter on this song.","Worth it."],
    ["Lex","modelo_fashion","shuffle",1.35,-.95,1.12,"Bet you can't do the heel-toe.","It took me all summer to get it right."],
    ["Tess","garota_cidade","shoulder-roll",2.8,-1.96,-1.12,"Don't tell Val I danced through my turn.","I was going to miss that shot anyway."],
  ],
  bar: [
    ["Gia","garota_cidade","shoulder-roll",-3.55,4.65,-1.3,"This one's been on the jukebox forever.","I still know the whole thing."],
    ["Roxy","diva_noite","two-step",-2.55,5.45,-1.9,"Two steps, then start over.","Don't think about it too hard."],
  ],
  fishBar: [
    ["Bree","garota_cidade","two-step",-.52,1.44,.44,"Couldn't sit still for this one.","Cap's got surprisingly good taste."],
    ["Ollie","musa_dia","shoulder-roll",.44,.24,-.94,"There's more room to move after dinner.","Just mind the tables."],
  ],
};

function character(presetId) {
  const card = crowdNpcForBodyPreset(presetId);
  if (!card) throw new Error("Missing crowd NPC for " + presetId);
  return {npcId:card.id,presetId:card.bodyPreset};
}

// Keep the local identities, dialogue and seats, but dress patrons for
// the venue using existing Studio outfits (not additional story cards).
const BAR_GUEST_LOOKS = Object.freeze({
  bar: {Pat:"biker_babe",Jo:"goth_baddie",Gia:"miami_glam",Roxy:"neon_club"},
  tikiBar: {
    Lola:"coral_breeze",Paz:"midnight_marina",Raya:"bikini_lilas",
    Miko:"lagoon_sprinter",Nina:"bikini_turquesa",Coco:"cherry_surf",
  },
  neonBar: {
    Ash:"landmark_neon_dancer",Val:"diva_noite",Ace:"y2k_party",
    Jules:"neon_club",Lex:"biker_babe",Tess:"miami_glam",
  },
  fishBar: {
    Sal:"midnight_marina",Mia:"coral_breeze",Dee:"resort_sunhat",Tia:"landmark_matinee_guest",
    Bree:"miami_glam",Ollie:"cherry_surf",
  },
});
function costumedGuest(type,name,presetId) {
  const base=character(presetId);
  const look=BAR_GUEST_LOOKS[type]?.[name];
  return look ? {...base,presetId:look} : base;
}

function residentServing(type,routine) {
  if(routine==="eat")return type==="donut"?"donut":type==="fishBar"?"fish":"meal";
  if(routine==="sip")return ({diner:"coffee",donut:"coffee",tikiBar:"rum",gatorGals:"shake"})[type]??"beer";
  return undefined;
}

// These counters have a named story shift; the regular staff still runs the
// shop outside that beat. Do not infer a shift from a shared skin or name.
const missionCounterShift = {diner:"rosa-waitress", surf:"ray-lifeguard"};

function collectionCharacter(venue) {
  if (!venue.npcId) return character(venue.presetId);
  const card = getNpc(venue.npcId);
  if (!card) throw new Error("Missing collection NPC " + venue.npcId);
  return {npcId:card.id,presetId:card.bodyPreset};
}

function collectionCast(type){
  return (COLLECTION_VENUES[type]??[]).filter(v=>!v.existingActor&&!v.machine).map(v=>({
    id:"collection/"+v.id,name:v.actorName,...collectionCharacter(v),vendor:false,
    collectionSink:true,sinkId:v.id,role:v.label,greeting:v.greeting,x:v.actorX,z:v.actorZ,
    ...(v.furnitureId?{furnitureId:v.furnitureId}:{}),
    heading:v.heading??0,routine:"wait",seat:0,
  }));
}
// Late-night guests occupy unused, real bar stools. These are anonymous
// ambient extras, not additional contacts, vendors, or mission characters.
const nightBarSeats=Object.freeze({
  bar:[["Mara","landmark_neon_dancer",-1.3,SHOP_COUNTER.stoolZ],["Nina","landmark_neon_satin",1.3,SHOP_COUNTER.stoolZ]],
  tikiBar:[["Vivi","y2k_party",1.32,-.52],["Lia","bikini_coral",-2.65,-1.08]],
  neonBar:[["Mila","goth_baddie",-3.27,-2.07],["Rae","rave_girl",.95,-2.07]],
  fishBar:[["Ivy","landmark_marea_dancer",-3.45,-1.21],["Ana","y2k_party",.96,-1.21]],
});
function lateBarGuests(type){
  const rows=nightBarSeats[type]??[];
  return rows.map(([name,presetId,x,z],i)=>{
    const fit=legacySeat(type,.89,"sip");
    return {id:type+"/late/"+i,name,presetId,role:"Guest",ambientOnly:true,vendor:false,
      routine:"sip",x,z,heading:Math.PI,seat:fit.height,fit,serving:residentServing(type,"sip")};
  });
}

export function interiorCast(type,{night=false} = {}) {
  // Residential rooms are explorable but do not create storefront vendors.
  if (isHomeInterior(type) || type === "pelicanBank") return [];
  if (type==="luckyTideCasino") return [...casinoGuestCast(interiorRoom(type).mezzanine.y),...collectionCast(type)];
  if (isLandmarkActorType(type)) return landmarkGuestCast(type,interiorRoom(type),{night});
  if (isServiceInterior(type)) return collectionCast(type);
  const [name,presetId,role,greeting] = hosts[type];
  const cashier = type === "gatorGals" ? GATOR_GALS_ROOM.cashier : SHOP_COUNTER.cashier;
  const [model,x,z] = BAR_LAYOUTS[type]?.keeper ?? [presetId, cashier.x, cashier.z];
  // Deal the four looks once per visit, keeping names, seats and jobs fixed.
  const looks = [model, ...residents[type].map(row => row[1])];
  if (type === "tikiBar") {
    for (let i = looks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [looks[i], looks[j]] = [looks[j], looks[i]];
    }
  }
  const staff = { id:type+"/host", name, ...character(looks[0]), vendor:true, role, greeting, x, z, heading:0,
    routine:role === "Bartender" ? "pour" : "serve", seat:0,
    ...(missionCounterShift[type] ? {missionStandInFor:missionCounterShift[type]} : {}) };
  return [staff, ...residents[type].map(([name,,routine,x,z,heading,seat], i) => {
    const fit=seat?legacySeat(type,seat,routine):null;
    return {id:type+"/"+i,name,...costumedGuest(type,name,looks[i+1]),routine,x,z,heading,seat:fit?.height??0,fit,
      vendor:false,role:routine === "cut" ? "Stylist" : "Guest",serving:residentServing(type,routine)};
  }),
    ...(dancers[type] ?? []).map(([name,presetId,dance,x,z,heading],i) =>
      ({id:type+"/dancer/"+i,name,...costumedGuest(type,name,presetId),routine:"dance",dance,x,z,heading,seat:0,
        vendor:false,role:"Guest"})),...(night?lateBarGuests(type):[]),...collectionCast(type)];
}

export function guestLines(type, actor, count) {
  if(actor.collectionSink)return [actor.greeting??"How can I help?"];
  if(actor.landmarkGuest)return actor.lines?.length?[actor.lines[count%actor.lines.length]]:[];
  if(type==="luckyTideCasino")return [actor.line];
  const lines = actor.routine === "dance"
    ? dancers[type].find(row => row[0] === actor.name).slice(6)
    : residents[type].find(row => row[0] === actor.name).slice(7);
  // Alternate a complete local exchange with a short registry greeting.
  return count % 2 === 0 ? lines : [npcDialogueLine(getNpc(actor.npcId),"stranger",Math.floor(count/2))];
}

export function canTalk(type, actor, pos) {
  if(actor.ambientOnly)return false;
  if(type==="luckyTideCasino"&&Math.abs((pos.elevY??0)-(actor.elevY??0))>.40)return false;
  if (type === "grocery" && pos.z < STOCKROOM.partitionZ) return false;
  const counter = INTERIOR_TYPES[type].counter;
  const point = actor.vendor ? counter : actor;
  return Math.hypot(pos.x-point.x,pos.z-point.z) <= (point.radius ?? 1.62);
}

export function interactionAt(type, cast, pos) {
  const {exit} = interiorRoom(type);
  if (Math.hypot(pos.x-exit.x,pos.z-exit.z) <= exit.radius) return {kind:"exit"};
  let best = null, distance = Infinity;
  for (const actor of cast) {
    if(actor.collectionSink)continue; // Dedicated collection UI owns this recipient.
    if (!canTalk(type,actor,pos)) continue;
    const vendor = actor.vendor;
    const point = vendor ? INTERIOR_TYPES[type].counter : actor;
    const d = Math.hypot(pos.x-point.x,pos.z-point.z);
    if (d < distance) {
      best = { kind:vendor ? "counter" : "talk", actor };
      distance = d;
    }
  }
  return best;
}

// Deterministic cycles on the visit clock. A conversation briefly overrides
// the regular activity without a stream of per-frame pose messages.
export function routinePose(actor, time, index, responding = false) {
  const t = time + index*2.47;
  const cycle = t % (6.3 + index*.41);
  const beat = Math.sin(Math.PI * Math.min(1,cycle/2.6)) ** 2;
  return { seated:actor.seat > 0, routine:actor.routine, beat:responding ? 0 : beat,
    turn: responding ? 0 : Math.sin(t*1.12)*.39, responding };
}

// Some cafe chairs and stools extend beyond their table's collider.
export function residentColliders(cast) {
  // The private casino crowd yields locally. Fixed colliders at their
  // arrival marks would leave invisible blockers after they walk away.
  return cast.filter(a => !a.vendor && !a.companion && !a.casinoGuest && !a.landmarkGuest)
    .map(({x,z}) => ({x,z,halfW:.22,halfD:.19}));
}
