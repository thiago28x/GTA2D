// Fixtures and dressings for Deep End's indoor rainforest. The floor paths
// use the room's original gallery coordinates; the rear wing offset is
// applied alongside the other aquarium props, not written into the city map.
const PI=Math.PI;
const fixture=(label,w,d,h,extra={})=>Object.freeze({label,category:"Aquarium",w,d,h,solid:true,...extra});
const light=(y,radius,strength,color,floorPower,halo)=>({y,radius,strength,color,floorPower,halo});
const foliageLight=(y=.31,radius=2.8)=>light(y,radius,.42,"#4cbb7b",.19,[.55,.10]);
const amberLight=(y=1.02)=>light(y,2.75,.92,"#ffd68d",.43,[.75,.29]);
export const AQUARIUM_JUNGLE_FIXTURES=Object.freeze({
  aqBasaltPlanter:fixture("Monstera deliciosa basalt planter",2.58,1.09,1.24,{light:foliageLight()}),
  aqFernGarden:fixture("Tropical fern patch",1.49,.92,1.05,{light:foliageLight(.22,1.96)}),
  aqMangrove:fixture("Twisted mangrove with spreading roots",2.74,1.66,3.74,{light:foliageLight(.28,3.35)}),
  aqCanopy:fixture("Suspended monstera and liana canopy",3.17,1.68,1.40,{solid:false}),
  aqBasaltSpire:fixture("Faceted basalt grotto outcrop",1.34,1.01,2.86),
  aqTrailLantern:fixture("Bronze and glass jungle trail lantern",.36,.35,1.25,{solid:false,light:amberLight()}),
  aqWoodCrossing:fixture("Weathered mangrove boardwalk",2.24,2.67,.095,{solid:false}),
  aqJungleArch:fixture("Vine-covered basalt passage arch",3.44,.73,3.88,{solid:false,
    light:light(2.94,2.2,.54,"#78c692",.25,[.83,.16])}),
});

const place=(type,x,z,heading=0,extra={})=>({type,x,z,heading,...extra});
const fern=(x,z,a,variant="warm",extra={})=>place("aqFernGarden",x,z,a,{variant,...extra});
const bed=(x,z,a,variant="jade",extra={})=>place("aqBasaltPlanter",x,z,a,{variant,...extra});
const canopy=(x,z,a,variant="jade",extra={})=>place("aqCanopy",x,z,a,{y:2.48,variant,...extra});
const torch=(x,z,variant="amber",extra={})=>place("aqTrailLantern",x,z,0,{variant,
  ...(variant==="violet"?{light:light(1.02,2.35,.78,"#e4b3ff",.27,[.63,.24])}:{}),...extra});
const basalt=(x,z,a,variant="jade",extra={})=>place("aqBasaltSpire",x,z,a,{variant,...extra});
export const AQ_JUNGLE_GALLERY=[
  // The entrance is an unobstructed break in the canopy at the end of a
  // paired, low-lit planting line. No props on the door or exit ring.
  place("aqMangrove",-11.66,9.68,.32,{w:3.36,d:2.05,variant:"warm"}),
  place("aqMangrove",5.93,10.73,-.82,{w:2.39,d:1.34,variant:"jade"}),
  canopy(-9.45,9.48,.23,"warm",{w:4.5,y:2.62}),canopy(4.92,10.82,-.35),
  bed(-7.43,7.86,-.33,"jade",{w:2.12,d:.87}),
  bed(5.43,7.91,1.15,"warm",{w:1.52,d:.77}),
  fern(-12.95,7.18,.50),fern(12.89,11.31,0),
  torch(-7.39,10.11),torch(-1.53,10.69),torch(1.58,9.96),torch(5.95,7.31),
  place("aqWoodCrossing",-.14,7.75,-.065,{w:2.48,d:2.78}),

  // Wetland bend and reef court. Big leaves frame, never obscure, the
  // low touch basin or the public side of the broad reef picture window.
  bed(-13.05,3.86,PI/2,"warm",{w:3.07,d:1.31}),
  basalt(-13.51,1.92,.36,"jade",{w:1.47,d:.93,h:2.14}),
  fern(-13.31,5.97,.97,"jade"),fern(-6.86,5.91,.31,"jade",{w:1.36,d:.67}),
  canopy(-12.90,4.40,PI/2,"warm",{w:3.81,y:2.42}),
  bed(-9.55,1.08,-.31,"jade",{w:2.23,d:.72,h:.96}),
  torch(-5.49,3.33),torch(-11.13,6.34),torch(-7.58,1.10),
  place("aqWoodCrossing",-6.37,1.34,.31,{w:1.6,d:1.87}),
  // Paired canopy wings frame the reef from the entrance corridor. The
  // clear gap in the middle leaves a long view onto the moving fish.
  canopy(-3.39,2.62,.21,"jade",{w:4.43,d:2.22,y:2.41,h:1.48}),
  canopy(3.46,2.28,-.36,"warm",{w:4.12,d:2.17,y:2.43,h:1.51}),
  canopy(-6.72,-1.81,1.47,"jade",{w:2.66,d:1.72,y:2.44}),
  bed(-5.88,1.63,.72,"jade",{w:1.52,d:.72,h:1.38}),
  bed(5.14,1.12,-.26,"warm",{w:1.40,d:.72,h:1.44}),
  fern(-4.75,2.79,-.32,"warm",{w:1.07,d:.67}),
  fern(4.70,3.21,.27,"jade",{w:1.11,d:.69}),
  fern(-4.87,-5.15,.95,"warm",{w:1.23,d:.84}),
  fern(4.98,-5.12,-.32,"jade",{w:1.29,d:.73}),
  canopy(-11.01,-3.15,-1.62,"jade",{w:2.91,d:1.4,y:2.64}),
  bed(-13.48,-7.39,1.10,"jade",{w:1.82,d:.85,h:1.03}),
  torch(-6.24,-6.35),torch(5.35,-6.53),
  // The purple pools get their own shadowed basalt recess and dim flowers.
  basalt(10.66,-4.37,.45,"grotto",{h:3.71,w:1.47,d:1.13}),
  basalt(14.24,-4.25,-.37,"grotto",{h:2.74,w:1.14,d:.88}),
  bed(13.42,.91,-.49,"grotto",{w:2.4,d:1.08}),
  canopy(11.62,-3.02,-.17,"grotto",{w:3.95,d:2.1,y:2.57}),
  fern(10.42,-2.28,.22,"grotto",{w:1.00,d:.64}),
  torch(11.07,.92,"violet"),torch(9.20,-5.01,"violet"),
  // Plant the flanks of the old rear passage without altering the existing
  // seat marks, exhibit stations, staffed rooms or available door width.
  bed(-7.92,-6.90,.16,"jade",{w:1.22,d:.71}),
  bed(7.83,-6.78,-.28,"jade",{w:1.24,d:.72}),
  canopy(-7.58,-9.98,1.15,"jade",{w:2.37,d:1.46,y:2.58}),
  canopy(7.47,-9.93,-1.24,"jade",{w:2.36,d:1.44,y:2.58}),
  torch(-7.81,-10.55),torch(7.76,-10.55),
];
export const AQ_JUNGLE_SHARK=[
  ...[-6.95,6.95].flatMap((x,i)=>[
    place("aqJungleArch",x,-12,0,{variant:i?"jade":"warm"}),
    place("aqWoodCrossing",x,-13.43,0,{w:2.19,d:2.37}),
    torch(x+(i?1.46:-1.46),-13.81),
    torch(x+(i?-1.31:1.31),-12.72),
  ]),
  bed(-3.38,-13.73,.06,"jade",{w:2.94,d:1.31}),
  bed(3.49,-13.89,-.19,"warm",{w:2.78,d:1.20}),
  // A comfortable main aisle between these two islands opens out onto the
  // glass. The tank remains the brightest and widest shape in the room.
  fern(-1.66,-14.92,.40,"jade",{w:1.31,d:.79,h:.90}),
  torch(1.44,-14.59),torch(-2.28,-15.07),torch(2.22,-15.15),
  canopy(-3.64,-13.78,.20,"jade",{w:3.5,d:1.69,y:2.63}),
  canopy(3.64,-13.86,-.25,"warm",{w:3.36,d:1.69,y:2.67}),
  canopy(-10.53,-16.18,.30,"jade",{w:3.94,d:1.81,y:2.65}),
  canopy(10.49,-16.31,-.36,"jade",{w:3.90,d:1.82,y:2.64}),
  place("aqMangrove",-13.89,-19.71,2.74,{w:1.92,d:2.47,variant:"jade"}),
  place("aqMangrove",13.88,-19.77,-.14,{w:1.90,d:2.48,variant:"jade"}),
  ...[-1,1].flatMap(s=>[
    basalt(s*13.84,-24.62,s*.34,"grotto",{h:3.82,w:1.86,d:1.35}),
    basalt(s*13.72,-26.76,s*.24,"jade",{h:2.87,w:1.85,d:1.41}),
    bed(s*13.06,-17.86,s*.48,"jade",{w:2.34,d:.95}),
    fern(s*13.25,-14.31,s*.40,"warm",{w:1.42,d:.83}),
    torch(s*12.11,-16.82),torch(s*13.72,-16.25),
    canopy(s*13.87,-22.05,s*.51,"jade",{w:2.12,d:2.65,y:2.65}),
  ]),
];
// Each row is half width in metres followed by a winding series of knots.
// These change color/paving only: the floor remains level and traversable.
export const AQUARIUM_PATHS=[
  [1.12,[-.02,12.0],[-.12,10.0],[-.18,8.2],[.04,6.04],[.18,3.17],[.07,-.72]],
  [.97,[.04,6.08],[-3.16,6.30],[-5.28,4.60],[-5.39,2.62],[-6.29,1.36],[-7.29,-1.91],[-6.32,-5.57],[-6.83,-7.21],[-6.98,-10.42],[-6.95,-13.75],[-6.80,-15.12],[-6.37,-17.78]],
  [1.02,[.02,6.08],[3.50,6.18],[5.68,4.35],[6.61,2.51],[7.03,-.78],[6.06,-4.64],[6.26,-6.65],[6.95,-10.54],[6.95,-13.74],[6.85,-15.10],[6.28,-17.77]],
  [.89,[-6.26,6.15],[-8.49,6.50],[-11.50,6.20],[-12.25,4.32],[-11.92,1.92],[-10.22,-.12],[-10.16,-3.88],[-10.33,-6.34]],
  [.86,[6.35,3.23],[8.19,2.79],[10.7,2.51],[12.04,4.27]],
  [.81,[6.59,-5.05],[8.49,-5.62],[10.16,-5.72],[11.90,-5.44]],
  [1.04,[-11.8,-17.34],[-8.24,-17.76],[-5.63,-17.65],[-2.23,-17.81],[1.57,-17.98],[5.46,-17.68],[8.95,-17.64],[11.82,-17.38]],
];

