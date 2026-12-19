// Shared parcel, solid obstacles and drive-thru path in local building coordinates.
export const GATOR_GALS = Object.freeze({
  lotW: 26.8,
  lotD: 26.5,
  body: Object.freeze({ x:0, z:-1.25, w:10.7, d:8.0 }),
  window: Object.freeze({ x:-1.75, z:-5.72, w:3.6, d:.94 }),
  signFoot: Object.freeze({ x:-6.27, z:10.73, w:.82, d:.84 }),
  orderFoot: Object.freeze({ x:6.82, z:-1.22, w:.76, d:1.60 }),
  lane: Object.freeze({ x:9.35, rearZ:-8.35, turn:3.60, width:4.24 }),
});

const EXPRESS = Object.freeze({
  lotW:12.6,
  lotD:10.8,
  body:Object.freeze({ x:0,z:-2.20,w:8.35,d:5.35 }),
});

export function gatorGalsLayout(recipe) {
  return recipe.burger?.format==="express"?EXPRESS:GATOR_GALS;
}

export function gatorGalsBodyParts(scale=1,layout=GATOR_GALS) {
  const {body,window,signFoot,orderFoot}=layout;
  return [body,window,signFoot,orderFoot].filter(Boolean).map(({x,z,w,d})=>({
    x:x*scale,z:z*scale,heading:0,halfW:w*scale/2,halfD:d*scale/2,
  }));
}

// The route starts in the right curb cut and leaves via the left. Use circular
// bends rather than angular waypoints that imply a car can turn in place.
export function gatorGalsLanePath(steps=12, straight=1) {
  const {lotD,lane:{x,rearZ,turn}}=GATOR_GALS;
  const front=lotD/2, bendZ=rearZ+turn;
  const path=[];
  const line=(ax,az,bx,bz)=> {
    for(let i=0;i<straight;i++)path.push([ax+(bx-ax)*i/straight,az+(bz-az)*i/straight]);
  };
  const arc=(cx,from,to)=> {
    for(let i=0;i<steps;i++){
      const angle=from+(to-from)*i/steps;
      path.push([cx+turn*Math.cos(angle),bendZ+turn*Math.sin(angle)]);
    }
  };
  line(x,front,x,bendZ);
  arc(x-turn,0,-Math.PI/2);
  line(x-turn,rearZ,-x+turn,rearZ);
  arc(-x+turn,-Math.PI/2,-Math.PI);
  line(-x,bendZ,-x,front);
  path.push([-x,front]);
  return path;
}
