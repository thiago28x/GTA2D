// Room-local footprint shared by the walkable interior and its meshes.
const fixture = (x,z,w,d) => Object.freeze({x,z,w,d});
const fixtures = list => Object.freeze(list.map(args=>fixture(...args)));
const width=13.2, depth=10.4, wallHeight=3.15, t=.3;
const hw=width/2, hd=depth/2;
const counter=fixture(.6,-2.75,6.8,.84);
const booths=fixtures([-4.95,4.95].flatMap(x=>[-.9,2].map(z=>[x,z,2.03,2.37])));
const kitchen=fixtures([[-2.35,-4.65,2.2,.72],[.1,-4.65,2.2,.72],[2.6,-4.65,2.2,.72]]);
const sideStation=fixture(-5.87,-3.86,1,1.6);
const cashier=Object.freeze({x:.6,z:-3.82});
const walls=fixtures([
  [0,-hd-t/2,width+t*2,t],[0,hd+t/2,width+t*2,t],
  [-hw-t/2,0,t,depth+t*2],[hw+t/2,0,t,depth+t*2],
]);
const colliders=Object.freeze([
  ...walls,...booths,...kitchen,counter,sideStation,fixture(cashier.x,cashier.z,.50,.42),
].map(({x,z,w,d})=>Object.freeze({x,z,halfW:w/2,halfD:d/2})));

export const GATOR_GALS_ROOM=Object.freeze({
  width,depth,wallHeight,counter,booths,kitchen,sideStation,cashier,colliders,
  previewElevation:.86,
  spawn:Object.freeze({x:0,z:3.9,heading:Math.PI}),
  exit:Object.freeze({x:0,z:4.64,radius:1.35}),
});
