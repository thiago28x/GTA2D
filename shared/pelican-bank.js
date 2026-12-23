// A fictional, stylized neighborhood branch. Exterior and interior share this
// envelope; the map editor can place it without changing any authored maps.
export const PELICAN_BANK = Object.freeze({
  label: "Pelican Federal Bank",
  width: 14, depth: 12, wallHeight: 3.55,
  lotW: 15.4, lotD: 15.4, offsetZ: -.65,
  entryWidth: 2.1,
});
export function pelicanBankBody(scale = 1) {
  const {width, depth, offsetZ} = PELICAN_BANK;
  return {x:0,z:offsetZ*scale,heading:0,halfW:width*scale/2,halfD:depth*scale/2};
}
const rect = (x,z,w,d) => Object.freeze({x,z,w,d});
const list = rows => Object.freeze(rows.map(row=>rect(...row)));
const width=PELICAN_BANK.width-.4, depth=PELICAN_BANK.depth-.4, wallHeight=3.4;
const hw=width/2, hd=depth/2, t=.2;
const partitions=list([
  [-5.65,-2.65,2.3,t],[-2.30,-2.65,1.4,t],[2.65,-2.65,2.1,t],[6.025,-2.65,1.55,t],
  [0,-4.225,t,3.15],
]);
const counters=list([[-2.95,-.85,4.1,.9],[2.70,-.85,3.6,.9]]);
const waiting=list([[-5.65,2.65,1.2,3.2],[5.65,2.7,1.2,2.65]]);
const desks=list([[-3.9,-4.35,2.35,.85]]);
const plants=list([[-5.85,4.85,.76,.76],[5.85,4.85,.76,.76],[-6.1,-1.55,.7,.7]]);
const seats=list([[-3.98,-1.58,.53,.55],[-1.92,-1.58,.53,.55],[2.7,-1.58,.53,.55],[-3.9,-5.23,.63,.62]]);
const tables=list([[-5.66,.59,.71,.65],[5.65,.73,.71,.65]]);
const storage=list([[5.7,-4.7,.65,1.8],[-6.05,-4.9,.64,1.25]]);
const walls=list([
  [0,-hd-t/2,width+2*t,t],[0,hd+t/2,width+2*t,t],
  [-hw-t/2,0,t,depth],[hw+t/2,0,t,depth],
]);
const colliders=Object.freeze([...partitions,...counters,...waiting,...desks,...plants,...storage,...seats,...tables,...walls]
  .map(({x,z,w,d})=>Object.freeze({x,z,halfW:w/2,halfD:d/2})));

export const PELICAN_BANK_ROOM=Object.freeze({
  width,depth,wallHeight,partitions,counters,waiting,desks,plants,storage,seats,tables,colliders,
  previewElevation:.94,
  spawn:Object.freeze({x:0,z:4.5,heading:Math.PI}),
  exit:Object.freeze({x:0,z:5.22,radius:1.35}),
});
