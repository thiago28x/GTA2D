// Permanent runtime identities; the seasonal store controls acquisition separately.
export const HOLIDAY_CAR_MODELS = Object.freeze(Object.fromEntries([
  {id:"xmas-countash-noel",name:"Countash Noel",donor:"redWedgeSuper",length:3.60,width:1.85,height:1.00,color:"#a5122c",passengerSeat:{x:-.25,y:.12,z:.31}},
  {id:"xmas-skyline-arctic",name:"Skyline Arctic",donor:"r34Skyline",length:3.80,width:1.76,height:1.15,color:"#9bd3df",passengerSeat:{x:-.18,y:.31,z:.33}},
  {id:"xmas-mistletoe-lowrider",name:"Mistletoe Lowrider",donor:"lowrider",length:4.52,width:1.81,height:1.12,color:"#10604a",passengerSeat:{x:-.12,y:.29,z:.36}},
  {id:"xmas-santas-getaway",name:"Santa’s Getaway",donor:"slateBoxySedan",length:4.35,width:1.78,height:1.94,color:"#9b3441",passengerSeat:{x:-.05,y:.52,z:.37}},
].map(model=>[model.id,Object.freeze({...model,label:model.name,passengerSeat:Object.freeze(model.passengerSeat)})])));
export const isHolidayCar = id => typeof id==="string" && Object.hasOwn(HOLIDAY_CAR_MODELS,id);
