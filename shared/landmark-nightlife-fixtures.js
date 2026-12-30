// These are reusable actual meshes, not room-size compound assets.
// Placement can override dimensions, finishes and action spots.
const item=(label,category,w,d,h,extra={})=>Object.freeze({label,category,w,d,h,solid:true,...extra});
const deco={solid:false};
const light=(y,radius,color,strength=.8)=>({y,radius,color,strength});
export const NIGHTLIFE_FIXTURES=Object.freeze({
  nightDjDeck:item("Club DJ console","Nightlife",3.52,.80,1.18),
  nightSpeakerTower:item("Stacked PA speakers","Nightlife",.67,.59,2.19),
  nightLedWall:item("Neon sound-stage backdrop","Nightlife",7.5,.14,3.05,deco),
  nightDanceTiles:item("Embedded club dance mosaic","Nightlife",8.4,6.3,.026,deco),
  nightLightRig:item("Suspended stage light truss","Lighting",4.80,.62,.44,{solid:false,light:light(.06,3.7,"#f190df",.77)}),
  nightStraightBar:item("Bottle-service bar counter","Nightlife",5.64,1.04,1.13),
  nightBottleWall:item("Lit bottle display wall","Nightlife",4.75,.44,2.18),
  nightVIPBooth:item("Tufted velvet VIP banquette","Nightlife",2.75,1.08,.97),
  nightLowTable:item("Low brass cocktail table","Nightlife",1.18,.63,.49),
  nightCurvedBar:item("Fluted crescent cocktail bar","Nightlife",6.30,1.45,1.17),
  nightVelvetBanquette:item("Curved scalloped lounge banquette","Nightlife",3.54,1.43,1.11),
  nightBandStage:item("Brass-trimmed band riser","Nightlife",6.80,3.40,.084,deco),
  nightGrandPiano:item("Baby grand piano","Nightlife",1.49,1.58,1.18),
  nightDrumKit:item("Live jazz drum kit","Nightlife",1.86,1.35,1.45),
  nightStandingBass:item("Upright double bass","Nightlife",.72,.54,1.68),
  nightMicStand:item("Vintage standing microphone","Nightlife",.52,.50,1.37,{solid:false}),
  nightDecoFan:item("Art Deco glass sunburst lamp","Lighting",.64,.30,.93,{solid:false,light:light(.25,2.8,"#ffbb88",.92)}),
  nightChandelier:item("Stacked crystal ballroom chandelier","Lighting",2.42,2.42,1.02,{solid:false,light:light(.14,4.2,"#ffc48b",1.07)}),
  nightGlassBlocks:item("Art Deco glass-block panel","Architecture",2.86,.22,2.40,deco),
  nightCafecito:item("Havana coffee and pastry counter","Nightlife",5.32,1.04,1.32),
  nightCafeTable:item("Café bistro table","Nightlife",.83,.83,.75),
  nightDominoTable:item("Four-way wooden domino table","Nightlife",.93,.93,.73),
  nightCafeChair:item("Bentwood café chair","Nightlife",.43,.46,.83),
  nightCubanShutters:item("Havana louvered window","Architecture",1.44,.15,1.68,deco),
  nightCeilingFan:item("Tropical four-blade ceiling fan","Lighting",1.64,1.64,.35,{solid:false,light:light(.11,2.20,"#ffdfad",.44)}),
  nightReception:item("Nightclub coat-check counter","Nightlife",1.86,.68,1.09),
  nightRopeRail:item("Brass velvet-rope divider","Nightlife",1.85,.22,.84,deco),
  nightWallSign:item("Wall-mounted layered venue emblem","Decor",2.36,.11,1.16,deco),
  nightDecoColumn:item("Fluted decorative architectural pier","Architecture",.47,.47,3.28),
  nightServiceCrates:item("Bottles, crates and bar back stock","Nightlife",.98,.69,.78),
});
