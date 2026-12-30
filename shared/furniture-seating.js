// Seat surfaces and the nose of each model, not its collision box. Heights
// are relative to the floor/platform. Edge is distance from the authored hip
// mount to the front in the actor's facing direction.
const shape={
  sofa:({h,d})=>[h*.5425,d*.50],
  loungeChair:({h,d})=>[h*.5425,d*.50],
  trailerBench:({d})=>[.515,Math.max(d*.50,.02+d*.495)],
  entryBench:({h,d})=>[h*.96+.0375,d*.465],
  toilet:({h,d})=>[h*.619,d*.454],
  aqOceanBench:({d})=>[.537,d*.50],
  chapelPew:({d})=>[.4705,d*.2875],
  cinemaSeat:({h,d})=>[h*.5565,d*.39],
  nightVIPBooth:({d})=>[.466,d*.315+.063],
  nightVelvetBanquette:({d})=>[.466,d*.35+.063],
  nightCafeChair:({d})=>[.461,d*.50],
  // A stool has open space beneath the pan, and a narrow center column.
  casinoStool:({h,w})=>[Math.max(h*.97,h-.0165),w*.24,0,.055],
};
export function fixtureSeat(p,x,z,heading=0){
  if(!p)return null;
  const lift=p.y??0;
  if(p.type==="bowDinerBooth"){
    // Two opposite vinyl seats, with the table in between; the same shape
    // recipe builds both, so both use the same inboard lip.
    const rim=Math.max(0,Math.abs(z)-p.d*.219);
    return {height:lift+p.h*.542,edge:rim,foot:lift};
  }
  if(!Object.hasOwn(shape,p.type))return null;
  const [height,front,foot=0,slide]=shape[p.type](p);
  const forward=Math.cos(heading);
  const edge=p.type==="casinoStool"?front:Math.max(0,(front-z)/Math.max(.60,forward));
  return {height:height+lift,edge,foot:foot+lift,slide};
}

// Older rooms use hand-assembled fixture meshes rather than prefabs. Keep
// their seat tops, front aprons, and real footrests here with the contacts.
export function legacySeat(type,height,routine){
  if(type==="bar")return {height:.86,edge:.10,foot:.609,slide:.027};
  if(type==="tikiBar"||type==="neonBar"||type==="fishBar"){
    if(height>=.85)return {height:.888,edge:.10,foot:.614,slide:.031};
    return type==="fishBar"?{height:.7375,edge:.23}: {height:.78,edge:.258};
  }
  if(type==="barber")return routine==="trim"?{height:.71,edge:.42,slide:.26}:{height:.56,edge:.32};
  if(type==="gatorGals")return {height:.4915,edge:.337};
  if(type==="diner"||type==="donut")return {height:.50,edge:.285};
  return {height,edge:.18};
}
