// Public venue fixtures keep their floor footprints in metres. Model recipes
// live on the client, while the same geometry drives the server colliders.
import {AQUARIUM_JUNGLE_FIXTURES} from "./landmark-aquarium-jungle.js";

const prop=(label,category,w,d,h,extra={})=>Object.freeze({label,category,w,d,h,solid:true,...extra});
const aq=(label,w,d,h,extra)=>prop(label,"Aquarium",w,d,h,extra);
const light=(y,radius,color,strength=.86,extra={})=>({light:{y,radius,color,strength,...extra}});
export const AQUARIUM_CHAPEL_FIXTURES=Object.freeze({
  ...AQUARIUM_JUNGLE_FIXTURES,
  aqSharkTank:aq("The Blue Drop shark habitat",24.4,8.90,4.05,light(2.48,6.72,"#75bbdd",1.37,{forward:3.49,floorRadius:6.26,halo:[1.13,.43],floorPower:.53})),
  aqGalleryPortal:aq("Marine gallery portal",2.45,.39,3.84,{solid:false,...light(3.24,2.94,"#a0ded5",.62,{forward:.12,halo:[.53,.28]})}),
  aqGreatReefTank:aq("Rounded reef habitat",8.20,3.70,3.34,light(2.13,5.10,"#74ddd2",1.22,{forward:1.39,halo:[.91,.44],floorPower:.51})),
  aqDeepRayTank:aq("Deep blue ray gallery",11.80,2.75,3.25,light(1.9,5.75,"#6db8ec",1.25,{forward:1.23,halo:[.89,.42]})),
  aqTropicalTank:aq("Tropical shoal display",4.56,2.20,2.67,light(1.48,3.75,"#76d8c4",1.12,{forward:1.12,halo:[.60,.32]})),
  aqJellyTower:aq("Circular moon jelly tower",2.42,2.42,3.12,light(1.95,3.25,"#c19aee",1.08,{halo:[.89,.38],floorPower:.36})),
  aqTouchPool:aq("Shallow touch pool",5.68,3.18,.86,light(.65,3.3,"#9be5c4",.94,{halo:[.55,.30]})),
  aqTicketDesk:aq("Oceanarium ticket desk",3.10,1.00,1.10),
  aqGiftRack:aq("Souvenir and plush-fish display",1.66,.66,1.82),
  aqEducationBoard:aq("Reef education display",1.26,.47,1.58),
  aqPumpStation:aq("Marine filtration pumps",2.48,.84,1.72),
  aqOceanPendant:aq("Cobalt ocean pendant",.53,.53,.34,{solid:false,...light(.06,3.56,"#a0deda",.95,{halo:[.65,.36]})}),
  aqLobbyPendant:aq("Warm glass lobby pendant",.52,.52,.32,{solid:false,...light(.05,3.2,"#ffca8b",.90,{halo:[.68,.32]})}),
  aqOceanBench:aq("Curved marine gallery bench",2.36,.69,.78),
  aqReefDivider:aq("Sea-glass queue divider",1.38,.18,1.02),
  aqExhibitPlinth:aq("Coral specimen pedestal",.98,.83,1.18),
});
