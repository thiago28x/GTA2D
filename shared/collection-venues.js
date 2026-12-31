// World-local service points, paired with actual staff and room furnishings.
// No global coordinates: the visit's door comes from the authored map object.
import {furnitureOffset} from "./interior-furniture-layout.js";
const point=(id,label,actorName,presetId,x,z,actorX,actorZ,radius=1.25,extra={})=>{
  const [dx,dz]=extra.furnitureId?furnitureOffset(extra.furnitureLayoutId,extra.furnitureId):[0,0];
  return Object.freeze({id,label,actorName,presetId,x:x+dx,z:z+dz,actorX:actorX===null?null:actorX+dx,
    actorZ:actorZ===null?null:actorZ+dz,radius,...extra});
};
export const COLLECTION_VENUES=Object.freeze({
  collectionMuseum:Object.freeze([
    point('museum','Curator','Mara Vale','artist_bob',-3,-1.40,-3,-3.19,1.48,{greeting:'I catalogue shells and the island’s history. Bring me a rare find.',furnitureLayoutId:'collectionMuseum',furnitureId:'heritage-counter'}),
    point('researcher','Wildlife researcher','Dr. Reed','downtown_exec',3,-1.40,3,-3.19,1.48,{greeting:'I document the island’s birds and fish. New species are always welcome.',furnitureLayoutId:'collectionMuseum',furnitureId:'research-counter'}),
  ]),
  pawnShop:Object.freeze([point('pawn','Pawn & trade','Ira','pawn_clerk',-1.45,-.62,-1.45,-2.37,1.45,{greeting:'I deal in jewelry, watches and valuables.',furnitureLayoutId:'pawnShop',furnitureId:'counter'})]),
  outfitters:Object.freeze([point('clothes','Clothing shop','Lana','modelo_fashion',1.55,-1.05,1.55,-2.40,1.35,{greeting:'Find your next outfit here.',furnitureLayoutId:'outfitters',furnitureId:'counter'})]),
  fishMarket:Object.freeze([point('fishMarket','Fish market','Luis','marina_fisher',-1.1,-.76,-1.1,-2.16,1.35,{greeting:'Fresh catch? Let me see what you have.',furnitureLayoutId:'fishMarket',furnitureId:'counter'})]),
  fishPacking:Object.freeze([point('fishMarket','Fish receiving','Marin','marina_fisher',.80,1.35,.80,2.06,1.33,{heading:Math.PI,greeting:'We accept catches at the receiving desk.'})]),
  bobGarage:Object.freeze([point('mechanic','Parts counter','Bob','mechanic_bob',1.70,1.45,1.60,2.88,1.35,{npcId:'bob-mechanic',heading:Math.PI,greeting:'Bring me scrap or rare parts.'})]),
  grocery:Object.freeze([
    point('grocer','Produce trader','Tessa','barista_girl',-2.55,3.13,-3.65,3.14,1.20,{heading:Math.PI/2,greeting:'I take fresh fruit and honey.'}),
    point('juice','Juice machine',null,null,2.55,3.13,null,null,1.20,{machine:true}),
  ]),
});
export const GROCERY_PRODUCE_STAND=Object.freeze({x:-2.55,z:3.99,w:.83,d:.67,h:.88});
export const GROCERY_JUICE_MACHINE=Object.freeze({x:2.55,z:3.99,w:.83,d:.67,h:1.42,heading:Math.PI});
export function collectionVenueAt(type,position){
  if(!position||!Number.isFinite(position.x)||!Number.isFinite(position.z))return null;
  return (COLLECTION_VENUES[type]??[]).map(v=>({v,d:Math.hypot(position.x-v.x,position.z-v.z)})).filter(row=>row.d<=row.v.radius).sort((a,b)=>a.d-b.d)[0]?.v??null;
}
