import { homePropCollisionSpec } from "./home-prop-catalog.js";

export const TRAVIS_MOTORHOME_PRESET = "travis_motorhome_70s";
export const TRAVIS_MOTORHOME_SCALE = .7;
// Yard-side ladder/door on the Class A shell; the other side is the crash face.
export const TRAVIS_MOTORHOME_ENTRY = Object.freeze({x:1.39,z:2.043,approachZ:2.84});
const halfPi=Math.PI/2;
const wall=(x1,z1,x2,z2,options={})=>({x1,z1,x2,z2,height:2.12,kind:"outer",...options});
const floors = [
  {x:-2.60,z:0,w:1.75,d:2.64,finish:"trailerCarpet",role:"bunk",
    polygon:[[-3.46,-1.12],[-3.24,-1.32],[-1.73,-1.32],[-1.73,1.32],[-3.24,1.32],[-3.46,1.12]]},
  {x:.42,z:0,w:4.3,d:2.64,finish:"trailerVinyl",role:"cabin",
    polygon:[[-1.73,-1.32],[2.60,-1.32],[2.60,1.32],[-1.73,1.32]]},
  {x:3.03,z:0,w:.86,d:2.64,finish:"trailerCarpet",role:"cab",
    polygon:[[2.60,-1.32],[3.22,-1.32],[3.49,-1.12],[3.49,1.12],[3.22,1.32],[2.60,1.32]]},
];
const walls = [
  wall(-3.46,-1.12,-3.24,-1.32), wall(-3.24,-1.32,-1.73,-1.32,{window:true}),
  wall(-1.73,-1.32,.48,-1.32,{window:true}), wall(.48,-1.32,2.56,-1.32,{window:true}),
  wall(2.56,-1.32,3.22,-1.32), wall(3.22,-1.32,3.49,-1.12),
  wall(3.49,-1.12,3.49,1.12,{window:true,role:"windshield",height:1.78}),
  wall(3.49,1.12,3.22,1.32), wall(3.22,1.32,1.43,1.32,{window:true}),
  wall(1.43,1.32,.51,1.32,{entryDoor:true}), wall(.51,1.32,-1.63,1.32,{window:true}),
  wall(-1.63,1.32,-3.24,1.32,{window:true}), wall(-3.24,1.32,-3.46,1.12),
  wall(-3.46,1.12,-3.46,-1.12),
  // The privacy panel hides the chemical toilet while leaving an open aisle.
  wall(-3.39,.50,-2.78,.50,{height:1.42,kind:"partition",role:"wash"}),
];
const place=(type,x,z,heading=0,size={})=>({type,x,z,heading,...size});
const props = [
  place("trailerBunk",-2.60,-.74,halfPi,{w:.96,d:1.47}),
  place("trailerLaundry",-1.45,-.97,-.14,{w:.54,d:.38}),
  place("wallSconce",-2.52,-1.23,0,{y:1.51,color:"#ff9b48",light:{y:.20,radius:2.00,color:"#ff9b48",strength:1.03}}),
  place("toilet",-3.11,.90,halfPi,{w:.34,d:.44,h:.55}),
  place("trailerBench",-.42,-.94,0),
  place("trailerGalley",1.46,-1.02,0),
  place("wallSconce",1.54,-1.24,0,{y:1.58,color:"#ffc36e",light:{y:.20,radius:1.94,color:"#ffc36e",strength:1.10}}),
  place("trailerTV",-.80,1.06,Math.PI),
  place("trailerTrash",-.09,1.05,.28),
  place("trailerDash",3.26,0,-halfPi),
  place("loungeChair",2.79,-.86,halfPi,{w:.45,d:.48,h:.74,color:"#88613c"}),
  place("trailerLitter",-1.26,.46,.19,{w:.78,d:.53}),
  place("trailerLitter",1.97,.89,-.43,{w:.60,d:.44}),
  place("trailerLitter",-2.58,.77,.75,{w:.43,d:.38}),
  place("trailerLitter",-.26,-.22,-.14,{w:.54,d:.35}),
];
function obstacle(x,z,halfW,halfD,rotY) {
  return {x,z,halfW,halfD,rotY,body:{halfW,halfD,offsetZ:0}};
}
const colliders = walls.map(({x1,z1,x2,z2})=>obstacle(
  (x1+x2)/2,(z1+z2)/2,Math.hypot(x2-x1,z2-z1)/2,.065,Math.atan2(z1-z2,x2-x1)));
for(const prop of props){
  const spec=homePropCollisionSpec(prop);
  if(spec.solid)colliders.push(obstacle(prop.x,prop.z,spec.w/2,spec.d/2,prop.heading));
}

export const TRAVIS_INTERIOR = Object.freeze({
  label:"Travis’s 70s Motorhome", width:6.95, depth:2.64, centerX:.01, centerZ:0,
  wallHeight:2.12, previewElevation:.86, previewAzimuth:.23, style:"travisTrailer",
  palette:{wall:"#ac8352",accent:"#7c512c",wood:"#704834",trim:"#c6a875",textile:"#9d5b30"},
  floors,walls,props,colliders,
  spawn:{x:.97,z:.57,heading:Math.PI}, exit:{x:.97,z:1.04,radius:.79},
});
