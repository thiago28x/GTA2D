const clamp=(v)=>Math.max(0,Math.min(1,v));

const cinemaRows=Object.freeze(Array.from({length:7},(_,i)=>-8.55+i*1.79));
const rowEdges=Object.freeze(cinemaRows.slice(1).map((z,i)=>(z+cinemaRows[i])*.5));
export {cinemaRows};
export const MATINEE_RAKE=Object.freeze({
  kind:"auditoriumRake",
  // The entire lobby and acoustic vestibules have the old Y=0 landing.
  back:3.09,front:-9.62,localWest:-13,step:.248,nose:.064,edges:rowEdges,
  // Aisles are continuous down the middle and both walls; small bevels
  // where the row decks join them allow transversal walking everywhere.
  innerRamp:1.54,innerDeck:1.81,outerDeck:7.98,outerRamp:8.30,
});

export function auditoriumBank(profile,x){
  const v=Math.abs(x);
  return Math.min(clamp((v-profile.innerRamp)/(profile.innerDeck-profile.innerRamp)),
    clamp((profile.outerRamp-v)/(profile.outerRamp-profile.outerDeck)));
}

export function interiorFloorHeight(profile,x,z){
  if(profile?.kind!=="auditoriumRake"||x<profile.localWest)return 0;
  const drop=profile.step*profile.edges.length;
  if(z>=profile.back)return 0;
  if(z<=profile.front)return -drop;
  const slope=-drop*(profile.back-z)/(profile.back-profile.front);
  const bank=auditoriumBank(profile,x);
  if(!bank)return slope;
  let y=0;
  for(const line of profile.edges)
    y-=profile.step*clamp((line+profile.nose-z)/(2*profile.nose));
  return slope+(y-slope)*bank;
}

