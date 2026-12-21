// A 2G-style hood is a shallow stamping between much narrower fenders,
// not a continuation of the generic crown above the front wheel arches.
export const MOONLIGHT_HOOD_RAIL = [
  [.710,.822],[1.062,.683],[1.399,.640],[1.667,.527],[1.840,.43],[1.960,.41],
];
export function moonlightHoodRail(x) {
  const to=MOONLIGHT_HOOD_RAIL.findIndex((v,i)=>i>0&&x<=v[0]);
  if(to<1) return MOONLIGHT_HOOD_RAIL.at(-1)[1];
  const [x0,t0]=MOONLIGHT_HOOD_RAIL[to-1], [x1,t1]=MOONLIGHT_HOOD_RAIL[to];
  return t0+(t1-t0)*Math.max(0,(x-x0)/(x1-x0));
}

// Exact plane on each half of the hood: its normals do not depend on fender
// heights, wheel arch samples, mirrors, body kit choices, or detail level.
function hoodPlane(x, z) {
  return .720-.149*x-.018*Math.abs(z);
}

export function moonlightTopHeight(x, worldX, t, halfWidth, shoulder) {
  const a=Math.abs(t), seam=moonlightHoodRail(x);
  const y=hoodPlane(worldX,halfWidth*a);
  if(a<=seam) return y;
  const u=(a-seam)/(1-seam);
  // Raise the fender soon after the shut line, just enough to cover the
  // unchanged inside of the tire. This curve never reaches into the hood.
  const blend=1-(1-u)*(1-u);
  // The first part is a gentle fender chamfer. Keep the body side continuous.
  const crown=.006*blend*(1-blend)*4;
  return y+(shoulder-y)*blend+crown;
}

// Use only the authored stations for the inner panel. Additional samples on
// the outer fenders cannot pull normals through the hood's shut line.
export function addMoonlightHood(body, hoodMat, seamMat, deck, surface, detailXs, mapUv) {
  const innerXs=MOONLIGHT_HOOD_RAIL.map(row=>row[0]);
  for(const side of [-1,1]){
    const panel=surface(body,hoodMat,innerXs,side>0?[1,0]:[0,1],
      (x,v)=>deck(x,side*v*moonlightHoodRail(x)),
      (x,v)=>mapUv(x,side*v*moonlightHoodRail(x)));
    panel.name="Moonlight hood stamping";
    for(const [a,b,m] of [[0,.020,seamMat],[.020,1,hoodMat]]){
      const t=(x,v)=>side*(moonlightHoodRail(x)+(1-moonlightHoodRail(x))*v);
      const across=m===seamMat?[a,b]:[a,.28,.55,.79,b];
      if(side>0)across.reverse();
      surface(body,m,detailXs,across,
        (x,v)=>deck(x,t(x,v),m===seamMat?.0025:0),
        (x,v)=>mapUv(x,t(x,v)));
    }
  }
}
