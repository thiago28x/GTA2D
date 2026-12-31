// Pure dimensions shared by the scenery meshes and the room's optional
// ambient affordances. Changing a slat or moving a parasol part is authored
// here once; scene code never guesses from the whole prop's bounding box.
// Embedded patio tables follow the real dive-bar parcel offsets.
export const DIVE_BAR_PICNICS=Object.freeze({
  tikiBar:Object.freeze({x:4.6,z:1.9,angle:.20,y:.10}),
  fishBar:Object.freeze({x:3.9,z:2.5,angle:-.15,y:.10}),
});
export const MIDNIGHT_BENCH_SEAT=Object.freeze({x:-3.12,z:.56,height:.50,depth:.44,frontZ:1.30});
export const HARBOR_BENCH_SEAT=Object.freeze({centerY:.49,thickness:.082,depth:.48,widthRatio:.68});
export const PICNIC_BENCH_SEAT=Object.freeze({centerY:.36,thickness:.08,depth:.24,side:.54,width:1.35});
export const UMBRELLA_TOWEL=Object.freeze({x:.25,y:.025,z:.35,angle:.18,width:.85,length:1.9,thickness:.045});
export const UMBRELLA_DRESSING=Object.freeze({
  pole:Object.freeze({x:-.55,z:-.35,r:.131}),
  cooler:Object.freeze({x:.95,z:-.30,r:.33}),
  beachBall:Object.freeze({x:-.35,z:.95,r:.25}),
});
