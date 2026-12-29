import {CASINO_DRESS_OPTIONS} from "./casino-wardrobe.js";

// Local extras, not street spawns, contacts or vendors. Coordinates seed
// each guest near a suitable fixture when this private visit begins.
export const CASINO_GUESTS=Object.freeze([
  {key:"celeste",name:"Celeste",presetId:"casino_velvet_rose",x:-2.26,z:-1.32,heading:1.10,preferred:"watch",
    line:"The dress is vintage. The chips aren't."},
  {key:"imani",name:"Imani",presetId:"casino_champagne_deco",x:.87,z:.70,heading:-1.06,preferred:"watch",
    line:"I dress for dinner. This is just where dinner ended up."},
  {key:"sloane",name:"Sloane",presetId:"casino_emerald_silk",x:7.90,z:-2.11,heading:-1.09,preferred:"slots",
    line:"The slots are loud enough to excuse not hearing my ex."},
  {key:"opal",name:"Opal",presetId:"casino_amethyst_velvet",x:13.12,z:7.77,heading:-.72,preferred:"drink",
    line:"The quietest seat in here is worth more than the drink."},
  {key:"winston",name:"Winston",presetId:"casino_navy_suit",x:12.07,z:8.78,heading:.98,preferred:"chat",
    line:"I sold my yacht. You wouldn't believe what they charge for a slip."},
  {key:"vivienne",name:"Vivienne",presetId:"casino_sapphire_beads",x:1.56,z:-7.19,heading:-1.13,preferred:"cards",upstairs:true,
    line:"Upstairs, you can hear the chips instead of the machines."},
  {key:"leon",name:"Leon",presetId:"casino_black_tie",x:-8.62,z:-7.24,heading:1.84,preferred:"cards",upstairs:true,
    line:"I came for the poker. My tailor came for the shoulders."},
  {key:"marco",name:"Marco",presetId:"casino_ivory_dinner",x:-1.58,z:-7.18,heading:Math.PI/2,preferred:"cards",upstairs:true,
    line:"Ivory jacket, no tomato sauce. That's the whole strategy."},
  {key:"mara",name:"Mara",presetId:"casino_sapphire_beads",x:-7.13,z:.45,heading:-1.4,preferred:"slots",
    line:"The little blue lights make everything look expensive."},
  {key:"dorian",name:"Dorian",presetId:"casino_black_tie",x:-4.23,z:5.48,heading:.94,preferred:"cards",
    line:"My cufflinks cost more than my first car."},
  {key:"iris",name:"Iris",presetId:"casino_velvet_rose",x:-.31,z:-.68,heading:-1.62,preferred:"drink",upstairs:true,
    line:"I asked for a quiet corner, not a quiet dress."},
  {key:"renata",name:"Renata",presetId:"casino_emerald_silk",x:3.17,z:-3.02,heading:-1.76,preferred:"cards",upstairs:true,
    line:"I come for the lamps and stay for the conversation."},
].map(guest=>Object.freeze(guest)));

// Seed the room by activity zone, not by a random scatter. The existing
 // furniture resolver finds and reserves nearby walkable places on entry.
 const EXTRA_CASINO_GUESTS=[
   ["beatrice","Beatrice","casino_champagne_deco",-1.53,-3.72,"watch"],
   ["alexandre","Alexandre","casino_black_tie",.08,-1.60,"watch"],
   ["camila","Camila","casino_velvet_rose",2.05,-3.75,"watch"],
   ["jules","Jules","casino_navy_suit",3.65,-3.72,"watch"],
   ["valentina","Valentina","casino_emerald_silk",-.34,2.65,"watch"],
   ["marisol","Marisol","casino_amethyst_velvet",-1.76,.58,"watch"],
   ["rafael","Rafael","casino_ivory_dinner",5.14,-1.40,"watch"],
   ["nadine","Nadine","casino_sapphire_beads",6.98,-3.76,"watch"],
   ["ines","Ines","casino_emerald_silk",-4.86,-6.16,"watch"],
   ["andre","Andre","casino_navy_suit",-6.42,-6.16,"watch"],
   ["carmen","Carmen","casino_champagne_deco",7.92,-6.15,"watch"],
   ["monique","Monique","casino_velvet_rose",-8.07,-3.88,"slots"],
   ["lucia","Lucia","casino_amethyst_velvet",-8.02,3.38,"slots"],
   ["tatiana","Tatiana","casino_sapphire_beads",-10.31,8.31,"slots"],
   ["victor","Victor","casino_black_tie",-6.05,5.30,"cards"],
   ["elena","Elena","casino_champagne_deco",9.90,7.60,"drink"],
   ["isabel","Isabel","casino_velvet_rose",-5.3,-3.02,"cards",true],
   ["giovanni","Giovanni","casino_black_tie",-2.3,-3.02,"cards",true],
   ["amara","Amara","casino_sapphire_beads",.95,-2.68,"cards",true],
   ["julian","Julian","casino_ivory_dinner",6.7,-2.7,"cards",true],
   ["fiona","Fiona","casino_emerald_silk",-6.15,-7.25,"cards",true],
   ["henri","Henri","casino_navy_suit",6.1,-7.2,"cards",true],
   ["bianca","Bianca","casino_amethyst_velvet",8.5,-7.24,"cards",true],
   ["melina","Melina","casino_champagne_deco",1.6,-1.85,"drink",true],
 ].map(([key,name,presetId,x,z,preferred,upstairs])=>({
   key,name,presetId,x,z,heading:0,preferred,upstairs,
   line:CASINO_GUESTS.find(g=>g.presetId===presetId).line,
 }));

// Formal staff use the same animated rigs as the crowd. Their stations are
// selected from the actual gaming furniture in the room.
const STAFF=[
  {key:"dealer_ines",name:"Nicolette",presetId:"casino_staff_dealer",x:-.78,z:-3.66,preferred:"dealer",casinoStaff:"dealer"},
  {key:"dealer_rafa",name:"Remy",presetId:"casino_staff_server",x:6.08,z:-3.76,preferred:"dealer",casinoStaff:"dealer"},
  {key:"dealer_mina",name:"Mina",presetId:"casino_staff_dealer",x:-4.08,z:-4.93,preferred:"dealer",casinoStaff:"dealer",upstairs:true},
  {key:"cashier",name:"Bennett",presetId:"casino_staff_cashier",x:2.78,z:-10.34,preferred:"cashier",casinoStaff:"cashier"},
  {key:"waiter",name:"Cruz",presetId:"casino_staff_server",x:8.94,z:7.50,preferred:"service",casinoStaff:"waiter"},
].map(a=>({...a,heading:0,line:a.casinoStaff==="dealer"?"Place your play chips when you're ready.":
  a.casinoStaff==="cashier"?"Play chips stay in the casino.":"May I get you a drink?"}));
const socialize=new Set(["imani","winston","marisol","nadine","ines","elena","iris","renata","melina","bianca","andre","amara"]);
const circulate=new Set(["sloane","dorian","jules","valentina","lucia","giovanni","fiona"]);
const dressPresets=new Set(["casino_velvet_rose","casino_champagne_deco","casino_emerald_silk",
  "casino_sapphire_beads","casino_amethyst_velvet"]);
const visitors=[...CASINO_GUESTS,...EXTRA_CASINO_GUESTS];
const sameLevel=(a,b)=>Boolean(a.upstairs)===Boolean(b.upstairs);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const slotNeighbors=(a,b)=>a.preferred==="slots"&&b.preferred==="slots";
const crowdWeight=(a,b)=>Math.max(0,1-distance(a,b)/(slotNeighbors(a,b)?11:7))**2;
// Stable tie breaker based on the guest and ensemble, not visit timing.
const bias=s=>{
  let n=17;
  for(const c of s)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;
  return (n%997)*.00043;
};
function assignWardrobe(crowd){
  const clients=crowd.filter(g=>dressPresets.has(g.presetId))
    .map(g=>({guest:g,density:crowd.reduce((d,q)=>q!==g&&sameLevel(g,q)?d+crowdWeight(g,q):d,0)}))
    .sort((a,b)=>b.density-a.density||bias(a.guest.key)-bias(b.guest.key));
  const unused=new Set(CASINO_DRESS_OPTIONS),assigned=[];
  const out=new Map();
  for(const {guest} of clients){
    const same=assigned.filter(a=>sameLevel(guest,a.guest));
    const owned=new Set(same.map(a=>a.option.pair));
    // Deal every combination once before reusing any, then reuse only
    // across floors unless a future cast grows larger than this wardrobe.
    const free=[...unused].filter(o=>!owned.has(o.pair));
    const crossFloor=CASINO_DRESS_OPTIONS.filter(o=>!owned.has(o.pair));
    const pool=free.length?free:crossFloor.length?crossFloor:CASINO_DRESS_OPTIONS;
    const cost=o=>bias(guest.key+"/"+o.pair)+same.reduce((sum,a)=>{
      const w=crowdWeight(guest,a.guest),v=a.option;
      return sum+(v.color===o.color?1.35+14*w:v.group===o.group?2.1*w:0)
        +(v.style===o.style ? .45+5.5*w : 0)+(v.pair===o.pair?32*w:0);
    },0);
    let best=pool[0],score=cost(best);
    for(let i=1;i<pool.length;i++){
      const value=cost(pool[i]);
      if(value<score){best=pool[i];score=value;}
    }
    unused.delete(best);assigned.push({guest,option:best});
    out.set(guest.key,Object.freeze({style:best.style,color:best.color}));
  }
  return out;
}
const wardrobe=assignWardrobe(visitors);

export function casinoGuestCast(floorY){
  return [...STAFF,...visitors].map(({key,upstairs,...guest})=>({
    ...guest,id:"luckyTideCasino/"+key,role:guest.casinoStaff??"Guest",vendor:false,seat:0,routine:"wait",
    crowdRole:guest.casinoStaff??(circulate.has(key)?"circulate":socialize.has(key)?"social":"gaming"),
    elevY:upstairs?floorY:0,casinoGuest:true,
    ...(wardrobe.has(key)?{casinoWardrobe:wardrobe.get(key)}:{}),
  }));
}
