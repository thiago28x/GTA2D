// Short towable shell. Keep the door offset relative to the body centre,
// not the origin of the entire campsite (which includes the tent).
import { homePlanColliders } from "./home-interior-plans.js";

export const TEARDROP_PRESET = "trailer_teardrop";
const outline = [
  [-1.58,-.81], [-1.35,-1.04], [-.12,-1.04], [1.13,-1.04],
  [1.58,-.78], [1.58,.78], [1.13,1.04], [.31,1.04], [-.59,1.04],
  [-1.35,1.04], [-1.58,.81],
];
const walls = outline.map(([x1,z1],i) => {
  const [x2,z2] = outline[(i+1)%outline.length];
  return { x1,z1,x2,z2,kind:"outer",height:2.04,entryDoor:i===7,window:i===2||i===6 };
});
const props = [
  {type:"trailerBunk",teardrop:true,x:-.965,z:0,w:.89,d:1.68,heading:0},
  {type:"trailerGalley",teardrop:true,x:1.19,z:0,w:1.37,d:.49,h:1.15,heading:-Math.PI/2},
  {type:"rug",x:.19,z:.06,w:.84,d:1.18,color:"#bc6449"},
  {type:"wallSconce",x:-1.4,z:-.49,heading:Math.PI/2,color:"#ffc379",
    light:{y:.17,radius:2.1,color:"#ffc379",strength:1.04}},
  {type:"artwork",x:-.75,z:-.9,w:.54,h:.36,heading:0},
  {type:"wallSconce",x:1.4,z:.36,heading:-Math.PI/2,color:"#ffdb9b",
    light:{y:.17,radius:1.65,color:"#ffdb9b",strength:.84}},
];

export const TEARDROP_INTERIOR = Object.freeze({
  label:"Teardrop Camper",width:3.16,depth:2.08,centerX:0,centerZ:0,
  wallHeight:2.04,style:"teardrop",previewElevation:1.02,previewAzimuth:.14,
  palette:{wall:"#d2a673",wood:"#845440",accent:"#50847b",trim:"#eed4a1",textile:"#cf6653"},
  floors:[{x:0,z:0,w:3.16,d:2.08,polygon:outline,finish:"trailerVinyl",role:"cabin",room:"cabin"}],
  rooms:[{role:"cabin"}],walls,props,colliders:homePlanColliders(walls,props),
  exteriorEntry:{x:-1.81,z:.072,approachZ:.76},
  spawn:{x:.02,z:.25,heading:Math.PI},exit:{x:-.14,z:.82,radius:.65},
});
