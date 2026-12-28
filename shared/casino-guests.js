// Local extras, not street spawns, contacts or vendors. These placements
// drive the client staging and server-side collision.
export const CASINO_GUESTS=Object.freeze([
  {key:"celeste",name:"Celeste",presetId:"casino_velvet_rose",x:-2.26,z:-1.32,heading:1.10,routine:"wait",
    line:"The red is vintage. The chips aren't."},
  {key:"imani",name:"Imani",presetId:"casino_champagne_deco",x:.87,z:.70,heading:-1.06,routine:"sip",
    line:"I dress for dinner. This is just where dinner ended up."},
  {key:"sloane",name:"Sloane",presetId:"casino_emerald_silk",x:7.90,z:-2.11,heading:-1.09,routine:"wait",
    line:"The slots are loud enough to excuse not hearing my ex."},
  {key:"opal",name:"Opal",presetId:"casino_amethyst_velvet",x:13.12,z:7.77,heading:-.72,routine:"sip",
    line:"The quietest seat in here is worth more than the drink."},
  {key:"winston",name:"Winston",presetId:"casino_navy_suit",x:12.07,z:8.78,heading:.98,routine:"wait",
    line:"I sold my yacht. You wouldn't believe what they charge for a slip."},
  {key:"vivienne",name:"Vivienne",presetId:"casino_sapphire_beads",x:1.56,z:-7.19,heading:-1.13,routine:"wait",upstairs:true,
    line:"Upstairs, you can hear the chips instead of the machines."},
  {key:"leon",name:"Leon",presetId:"casino_black_tie",x:-8.62,z:-7.24,heading:1.84,routine:"wait",upstairs:true,
    line:"I came for the poker. My tailor came for the shoulders."},
  {key:"marco",name:"Marco",presetId:"casino_ivory_dinner",x:-1.58,z:-7.18,heading:Math.PI/2,routine:"wait",upstairs:true,
    line:"Ivory jacket, no tomato sauce. That's the whole strategy."},
].map(guest=>Object.freeze(guest)));

export const CASINO_GUEST_HALF_W=.22,CASINO_GUEST_HALF_D=.19;
export function casinoGuestCast(floorY){
  return CASINO_GUESTS.map(({key,upstairs,routine,...guest})=>({
    ...guest,id:"luckyTideCasino/"+key,role:"Guest",vendor:false,seat:0,routine,
    elevY:upstairs?floorY:0,
    ...(routine==="sip"?{serving:"rum"}:{}),
  }));
}
