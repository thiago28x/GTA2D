// Only the timber assemblies and props are solid. The stage and back walk stay open.
export const SUNSHINE_STUNT_LOT = Object.freeze({width:28.4,depth:17.2,braceRun:3.45});
export const STUNT_FRONTS = Object.freeze([
  {x:-7.18,z:-.55,w:6.72,h:4.92,kind:"diner"},
  {x:0,z:-.80,w:7.28,h:6.48,kind:"hotel"},
  {x:7.15,z:-.61,w:6.65,h:5.21,kind:"store"},
].map(Object.freeze));
export const stuntBraceXs = ({x,w})=>[x-w*.37,x+w*.37];
export const STUNT_PROPS = Object.freeze([
  {x:-10.42,z:5.8,w:.36,d:.40},
  {x:-6.28,z:5.8,w:.36,d:.40},
  {x:8.65,z:4.80,w:1.17,d:.94},
  {x:-9.05,z:-6.52,w:2.55,d:1.26},
  {x:9.63,z:-6.46,w:2.08,d:1.47}
].map(Object.freeze));
export function sunshineStuntBodyParts(scale) {
  const {braceRun}=SUNSHINE_STUNT_LOT;
  const parts=STUNT_FRONTS.flatMap(f=>[
    {x:f.x,z:f.z,w:f.w+.14,d:.35},
    ...stuntBraceXs(f).map(x=>({x,z:f.z-braceRun/2-.12,w:.32,d:braceRun-.10})),
  ]).concat(STUNT_PROPS);
  return parts.map(({x,z,w,d})=>({x:x*scale,z:z*scale,halfW:w*scale/2,halfD:d*scale/2,heading:0}));
}
