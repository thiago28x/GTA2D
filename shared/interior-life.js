import { crowdNpcForBodyPreset, getNpc, npcDialogueLine } from "./npc-registry.js";
import { BAR_LAYOUTS } from "./bar-layouts.js";
import { STOCKROOM, SHOP_COUNTER, INTERIOR_TYPES, interiorRoom } from "./interiors.js";

// Local names and roles dress the registry's tier-0 characters for a venue.
// The same model may also belong to a named contact with a separate story.
const hosts = {
  grocery: ["Rosa", "pawn_clerk", "Grocer", "Just put the citrus out. Get some before the lunch rush."],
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
    ["Ace","skater_kid","play",5.22,-1.46,2.05,0,"Almost beat my high score. Almost.","The left button sticks. Give it a tap."],
  ],
  fishBar: [
    ["Sal","sailor_girl","sip",2.03,-1.21,Math.PI,.89,"That snapper on the wall? My uncle caught it.","Cap tells it bigger every year."],
    ["Mac","dock_worker","eat",-7,.42,Math.PI/2,.74,"Long morning hauling traps. Pass the lemon?","Best seat in the house when it rains."],
    ["Dee","resort_sunhat","eat",-5.1,.35,-Math.PI/2,.74,"I came for the sunset and stayed for the fish.","The red one in the tank is called Roy."],
    ["Otis","heavy_tourist","sip",2.69,1.48,-Math.PI/2,.89,"The compass on this floor points to lunch.","I was meant to leave two days ago."],
  ],
  bar: [
    ["Pat","trailer_jim","sip",-2.6,SHOP_COUNTER.stoolZ,Math.PI,.89,"You play pool?","Lou keeps the good cues behind the bar."],
    ["Jo","night_clubber","sip",2.6,SHOP_COUNTER.stoolZ,Math.PI,.89,"Same seat every Friday.","Next round's on the winner."],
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

function character(presetId) {
  const card = crowdNpcForBodyPreset(presetId);
  if (!card) throw new Error("Missing crowd NPC for " + presetId);
  return {npcId:card.id,presetId:card.bodyPreset};
}

export function interiorCast(type) {
  const [name,presetId,role,greeting] = hosts[type];
  const [model,x,z] = BAR_LAYOUTS[type]?.keeper ?? [presetId, SHOP_COUNTER.cashier.x, SHOP_COUNTER.cashier.z];
  // Deal the four looks once per visit, keeping names, seats and jobs fixed.
  const looks = [model, ...residents[type].map(row => row[1])];
  if (type === "tikiBar") {
    for (let i = looks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [looks[i], looks[j]] = [looks[j], looks[i]];
    }
  }
  const staff = { id:type+"/host", name, ...character(looks[0]), vendor:true, role, greeting, x, z, heading:0,
    routine:role === "Bartender" ? "pour" : "serve", seat:0 };
  return [staff, ...residents[type].map(([name,,routine,x,z,heading,seat], i) =>
    ({id:type+"/"+i,name,...character(looks[i+1]),routine,x,z,heading,seat,
      vendor:false,role:routine === "cut" ? "Stylist" : "Guest"}))];
}

export function guestLines(type, actor, count) {
  const lines = residents[type].find(row => row[0] === actor.name).slice(7);
  // Alternate a complete local exchange with a short registry greeting.
  return count % 2 === 0 ? lines : [npcDialogueLine(getNpc(actor.npcId),"stranger",Math.floor(count/2))];
}

export function canTalk(type, actor, pos) {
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
  return cast.filter(a => !a.vendor)
    .map(({x,z}) => ({x,z,halfW:.22,halfD:.19}));
}
