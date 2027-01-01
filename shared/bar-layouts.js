// Shared with staged bar orders: drinks land on the built countertop, not inside it.
export const BAR_COUNTER_SURFACE_Y=1.225;

// Clockwise in XZ, starting at the rear left. The optional third value
// describes the edge leading to the next corner. Only the entry has a gap.
// Fixtures: kind, center X/Z, local width/depth and optional Y rotation.
function layout(outline, fixtures, doorX, keeper) {
  const xs = outline.map(p => p[0]), zs = outline.map(p => p[1]);
  const minX = Math.min(...xs), minZ = Math.min(...zs);
  const width = Math.max(...xs) - minX, depth = Math.max(...zs) - minZ;
  const walls = outline.map(([x,z,kind], i) => {
    const [u,v] = outline[(i+1) % outline.length];
    const length = Math.hypot(u-x, v-z);
    const angle = Math.atan2(z-v, u-x);
    return { x:(x+u)/2, z:(z+v)/2, length, angle, kind };
  });
  const doorZ = walls.find(w => w.kind === "entry").z;
  const exit = { x:doorX, z:doorZ-.72, radius:1.45 };
  const spawn = { x:doorX, z:doorZ-1.32, heading:Math.PI };
  const colliders = [];
  function block(x,z,w,d,rotY) {
    colliders.push({ x, z, rotY, body:{ halfW:w/2, halfD:d/2, offsetZ:0 } });
  }
  for (const wall of walls) {
    const { x,z,length,angle } = wall;
    // The exit uses E, so the invisible boundary also spans the doorway.
    block(x-.12*Math.sin(angle), z-.12*Math.cos(angle), length+.24, .24, angle);
  }
  block(keeper[1], keeper[2], .51, .42, 0);
  for (const [,x,z,w,d,angle=0] of fixtures) block(x,z,w,d,angle);
  return { outline, fixtures, walls, width, depth, wallHeight:2.9,
    centerX:minX+width/2, centerZ:minZ+depth/2, exit, spawn, keeper, colliders };
}

export const BAR_LAYOUTS = Object.freeze({
  tikiBar: layout([
    [-3.45,-5.9],[3.45,-5.9],[6.9,0,"rail"],[3.45,5.9,"entry"],[-3.45,5.9,"rail"],[-6.9,0],
  ], [
    ["counter",0,-1.65,3.9,.95],
    ["counter",-2.62,-2.32,1.96,.95,-Math.PI/4],
    ["counter",2.62,-2.32,1.96,.95,Math.PI/4],
    ["shelf",0,-5.52,5.8,.56],
    ...[-1,1].flatMap(s => [
      ["stool",s*1.32,-.52,.62,.62],
      ["stool",s*2.65,-1.08,.62,.62],
      ["palm",s*5.93,0,.86,.86],
      ["palm",s*2.92,5,.7,.7],
      ["drum",s*3.59,1.62,1.42,1.42],
      ["stool",s*3.46,2.77,.64,.64],
      ["stool",s*4.25,.61,.64,.64],
      ["mask",s*3.85,-3.93,.72,.72,s*-.54],
    ]),
  ], 0, ["bikini_coral",0,-2.9]),

  neonBar: layout([
    [-7,-5.6],[7,-5.6],[7,5.6,"low"],[2.1,5.6,"low"],[2.1,1.45,"entry"],[-7,1.45],
  ], [
    ["shelf",-1.7,-5.25,6.8,.55],
    ["counter",-1.7,-3.28,6.8,1],
    ["counter",1.36,-4.27,1.12,.7,Math.PI/2],
    ...[-4.34,-3.27,-.12,.95].map(x => ["stool",x,-2.07,.64,.64]),
    ["jukebox",-6.08,-4.76,1.35,1.18],
    ["booth",-6.05,-1.35,2,1.45,Math.PI/2],
    ["pool",4.57,2.25,2.08,3.76],
    ["booth",4.75,-4.28,3.46,2.2],
    // Same reusable arcade cabinets as Split Decision Lanes (variant last).
    ["arcadeCabinet",6.15,-1.93,.78,.75,-1.09,"space"],
    ["arcadeCabinet",6.15,-.6,.78,.75,-1.09,"racer"],
  ], -2.15, ["biker_heavy",-1.95,-4.34]),

  fishBar: layout([
    [-4.5,-4.65],[7.2,-4.65],[7.2,3.15,"low"],[6.12,4.65,"low"],
    [3.75,3.15,"entry"],[-4.5,3.15,"low"],[-4.5,2.28,"low"],[-7.95,2.28],
    [-7.95,-4.32],[-4.5,-4.32],
  ], [
    ["counter",-.58,-2.38,6.18,.94],
    ["tank",-.64,-4.24,6.62,.7],
    ...[-3.45,-2.61,.96,2.03].map(x => ["stool",x,-1.21,.64,.64]),
    ["feast",-6.05,-1,2.35,4.3],
    ["crate",-3.83,2.47,.92,.94],
    ["crate",6.48,-3.85,1,1],
    ["booth",4.52,-3.23,2.35,2.32],
    ["booth",5.31,2.4,2.55,1.9,Math.PI-.56],
    ["drum",1.55,1.48,1.48,1.48],
    ["stool",.41,1.48,.63,.63],
    ["stool",2.69,1.48,.63,.63],
  ], -1.83, ["marina_fisher",-.77,-3.43]),
});
