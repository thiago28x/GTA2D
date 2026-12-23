import {NPC_EMOTE_BY_ID} from "./npc-emote-catalog.js";

const profile=(id,voice,topic,comfort,play,neutral,favorite,venue,dance)=>Object.freeze(
  {id,voice,topic,comfort,play,neutral,favorite,venue,dance});
export const DATE_PERSONALITIES=Object.freeze({
  quiet:profile("quiet","observant, dryly funny and quietly warm","day",14,"chuckle","shy","coffee","diner","shoulder-roll"),
  carnival:profile("carnival","mischievous, theatrical and quick to laugh","joke",11,"clap","sass","rum","tiki","hands-up"),
  crateDigger:profile("crateDigger","a music nerd with bold tastes and an easy laugh","music",13,"cheer","shrug","beer","neon","shuffle"),
  foodie:profile("foodie","a curious food critic who remembers tiny details","food",14,"chuckle","facepalm","meal","gator","two-step"),
  daydreamer:profile("daydreamer","gentle, curious and a little wistful","plans",18,"wave","shy","cooler","donut","shoulder-roll"),
  competitor:profile("competitor","confident, playfully competitive and respectful of boundaries","joke",12,"cheer","sass","shake","fish","shuffle"),
});
const types=Object.values(DATE_PERSONALITIES);
export function personalityForCompanion(profile) {
  return Object.hasOwn(DATE_PERSONALITIES,profile?.personality)?DATE_PERSONALITIES[profile.personality]:DATE_PERSONALITIES.quiet;
}
export function personalityId(seed) {
  const value=Math.imul(seed ^ (seed>>>16),0x45d9f3b)>>>0;
  return types[value%types.length].id;
}

export const DATE_TOPICS=Object.freeze(["day","joke","music","food","plans","flirt"]);
export function dateTalkOutcome(profile,topic,affection) {
  const persona=personalityForCompanion(profile);
  if(topic==="flirt")return affection>=persona.comfort
    ? {warm:true,cue:"warm",reaction:"shy"}
    : {warm:false,cue:"awkward",reaction:"shy"};
  if(topic===profile.preferred || topic===persona.topic)return {warm:true,cue:"warm",reaction:persona.play};
  return {warm:false,cue:"neutral",reaction:persona.neutral};
}

const action=(id,group,player,copy,romantic=false,pair=null)=>Object.freeze({id,group,player,copy,romantic,pair});
const catalog=[
  action("joke","funny","shrug",["Tell a joke","Contar uma piada","Contar un chiste","Racconta una barzelletta"]),
  action("facepalm","funny","facepalm",["Do a facepalm","Pôr a mão no rosto","Taparse la cara","Mettiti una mano in faccia"]),
  action("clap","funny","clap",["Give a slow clap","Bater palmas devagar","Aplaudir despacio","Applaudi lentamente"]),
  action("tantrum","funny","tantrum",["Throw a fake tantrum","Fingir uma birra","Fingir una rabieta","Fingi un capriccio"]),
  action("sass","expressive","sass",["Strike a sassy pose","Fazer pose com atitude","Posar con actitud","Assumi una posa sfacciata"]),
  action("shrug","expressive","shrug",["Give an exaggerated shrug","Dar de ombros com exagero","Encogerse de hombros con exageración","Alza le spalle in modo teatrale"]),
  action("wave","expressive","wave",["Wave","Acenar","Saludar con la mano","Saluta con la mano"]),
  action("high_five","expressive",null,["Offer a high five","Mandar um toca aqui","Ofrecer un choque de manos","Dai il cinque"],false,"high_five"),
  action("robot","perform","robot",["Do the robot","Dançar como robô","Bailar como robot","Balla come un robot"]),
  action("guitar","perform","guitar",["Play air guitar","Tocar guitarra imaginária","Tocar la guitarra imaginaria","Suona la chitarra immaginaria"]),
  action("flex","perform","flex",["Flex","Mostrar os músculos","Sacar músculo","Mostra i muscoli"]),
  action("victory","perform","victory",["Do a victory jump","Dar um pulo de vitória","Dar un salto de victoria","Fai un salto di vittoria"]),
  action("bow","perform","bow",["Take a dramatic bow","Fazer uma reverência dramática","Hacer una reverencia teatral","Fai un inchino teatrale"]),
  action("compliment","romantic",null,["Give a compliment","Fazer um elogio","Hacer un cumplido","Fai un complimento"],true),
  action("kiss","romantic","kiss",["Blow a kiss","Mandar um beijo","Lanzar un beso","Manda un bacio"],true),
];
export const DATE_SOCIAL_ACTIONS=Object.freeze(Object.fromEntries(catalog.map(a=>[a.id,a])));
export const DATE_SOCIAL_GROUPS=Object.freeze(["funny","romantic","perform","expressive"]);
export function socialChoices({seated,closeQuarters=false,affection,profile}) {
  const persona=personalityForCompanion(profile);
  return catalog.filter(a=>(!a.player || (!(seated || closeQuarters) || NPC_EMOTE_BY_ID[a.player].seated)) &&
    (a.id!=="kiss" || affection>=persona.comfort)).map(a=>a.id);
}
export function socialOutcome(id,profile,affection) {
  if(!Object.hasOwn(DATE_SOCIAL_ACTIONS,id))return null;
  const a=DATE_SOCIAL_ACTIONS[id],persona=personalityForCompanion(profile);
  if(a.pair)return {cue:"party_high_five",player:null,reaction:null,pair:a.pair,warm:false};
  if(a.romantic){
    const warm=affection>=persona.comfort;
    return {cue:warm?"party_flirt":"party_flirt_shy",player:a.player,
      reaction:warm && id==="kiss"?"kiss":"shy",warm};
  }
  const mischievous=persona.id==="carnival" || persona.id==="competitor";
  const playful=["joke","clap","facepalm"].includes(id) || (mischievous && a.group==="perform");
  return {cue:a.id==="wave"?"social_wave":playful?"party_joke":"social_perform",
    player:a.player, reaction:id==="wave"?"wave":playful?persona.play:persona.neutral,warm:playful};
}
