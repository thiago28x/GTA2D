// Original studio sign faces, built from editable Bézier strokes.
// Coordinates are local letter units (cap height 10). Every face uses one
// depth-tested mesh, so there are no fonts to load or glyph textures to leak.
const capitals={
  A:[7.6,"M.35 0 L3.8 10 L7.25 0 M1.52 3.42 L6.13 3.42"],
  B:[7.35,"M.75 0 L.75 10 L3.74 10 C7.53 10 7.57 5.50 4.23 5.26 L.78 5.26 M4.23 5.26 C8.12 5.23 8.10 0 4.13 0 L.74 0"],
  C:[7.55,"M7 8.65 C5.35 10.93 2.61 10.46 1.49 8.04 C.55 6.23 .55 3.56 1.49 1.86 C2.92 -.91 5.71 -.53 7 1.37"],
  D:[7.9,"M.77 0 L.77 10 L3.1 10 C8.66 10 8.66 0 3.1 0 Z"],
  E:[6.9,"M6.30 10 L.76 10 L.76 0 L6.35 0 M.83 5.15 L5.67 5.15"],
  F:[6.8,"M.77 0 L.77 10 L6.32 10 M.80 5.12 L5.55 5.12"],
  G:[8.1,"M7.21 8.71 C5.3 11.1 2.40 10.12 1.33 7.88 C-.18 4.74 .85 1.71 2.76 .43 C4.42 -.71 6.42 -.16 7.33 1.30 L7.33 4.74 L4.85 4.74"],
  H:[7.9,"M.76 0 L.76 10 M7.13 0 L7.13 10 M.83 5.24 L7.06 5.24"],
  I:[3.35,"M1.68 0 L1.68 10"],
  J:[6.25,"M5.51 10 L5.51 2.66 C5.51 -.78 .99 -.73 .67 2.22"],
  K:[7.55,"M.77 0 L.77 10 M6.82 10 L.88 4.57 M3.35 6.85 L7.11 0"],
  L:[6.75,"M.76 10 L.76 0 L6.31 0"],
  M:[9.15,"M.74 0 L.74 10 L4.56 4.05 L8.41 10 L8.41 0"],
  N:[7.85,"M.73 0 L.73 10 L7.12 0 L7.12 10"],
  O:[8.05,"M3.98 10 C6.15 10 7.29 8.08 7.29 5 C7.29 1.91 6.15 0 3.98 0 C1.99 0 .73 1.91 .73 5 C.73 8.08 1.99 10 3.98 10 Z"],
  P:[7.15,"M.78 0 L.78 10 L3.91 10 C7.77 10 7.77 5.15 3.91 5.15 L.80 5.15"],
  Q:[8.1,"M3.98 10 C6.15 10 7.29 8.08 7.29 5 C7.29 1.91 6.15 0 3.98 0 C1.99 0 .73 1.91 .73 5 C.73 8.08 1.99 10 3.98 10 Z M4.98 2.83 L7.62 -.61"],
  R:[7.43,"M.76 0 L.76 10 L3.99 10 C7.79 10 7.79 5.23 3.99 5.23 L.81 5.23 M4.20 5.24 L7.02 0"],
  S:[7.10,"M6.45 8.84 C5.12 10.74 1.44 10.48 .92 8.09 C.08 4.42 6.72 5.78 6.4 2.38 C6.19 -.51 2.07 -.81 .58 1.37"],
  T:[7.5,"M.33 10 L7.17 10 M3.75 9.96 L3.75 0"],
  U:[7.88,"M.76 10 L.76 3.59 C.76 -1.25 7.12 -1.25 7.12 3.59 L7.12 10"],
  V:[7.55,"M.41 10 L3.78 0 L7.16 10"],
  W:[10.2,"M.43 10 L2.56 0 L5.12 6.56 L7.57 0 L9.77 10"],
  X:[7.48,"M.54 10 L6.94 0 M6.94 10 L.54 0"],
  Y:[7.42,"M.39 10 L3.68 4.92 L7.03 10 M3.68 4.92 L3.68 0"],
  Z:[7.21,"M.60 10 L6.66 10 L.57 0 L6.66 0"],
  "0":[7.40,"M3.70 10 C7.94 10 7.94 0 3.70 0 C-.48 0 -.48 10 3.70 10 Z"],
  "1":[5.1,"M.65 8.13 L2.92 10 L2.92 0 M.78 0 L4.98 0"],
  "2":[6.9,"M.62 8.20 C1.70 11.01 6.38 10.77 6.32 7.92 C6.22 5.83 3.21 3.15 .65 0 L6.50 0"],
  "3":[7.0,"M.51 9.04 C2.30 10.72 6.36 10.51 6.36 8.08 C6.36 6.38 4.69 5.40 2.99 5.30 C5.13 5.23 6.59 4.21 6.42 2.29 C6.18 -.36 2.19 -.74 .48 1.17"],
  "4":[7.4,"M5.07 0 L5.07 10 L.54 3.46 L6.95 3.46"],
  "5":[6.9,"M6.47 10 L1.18 10 L.91 5.77 C2.94 6.86 6.60 6.57 6.40 2.95 C6.27 -.09 2.65 -1.08 .68 .94"],
  "6":[7.0,"M6.10 9.33 C2.68 11.51 .60 8.28 .60 4.21 C.60 .98 2.60 -.64 4.47 .18 C7.61 1.24 6.65 6.46 3.43 6.12 Q1.50 6.04 .60 4.41"],
  "7":[6.9,"M.53 10 L6.37 10 L2.77 0"],
  "8":[7.0,"M3.46 5.41 C7.49 6.11 7.58 10 3.52 10 C-.45 10 -.45 6.08 3.46 5.41 C7.67 4.49 7.73 0 3.47 0 C-.66 0 -.67 4.44 3.46 5.41 Z"],
  "9":[6.95,"M.81 .83 C5.18 -1.58 6.30 3.11 6.33 6.18 C6.36 10.16 3.15 10.91 1.55 9.31 C-.74 7.08 .94 3.49 3.46 3.83 Q5.68 4.01 6.30 5.86"],
  "&":[7.9,"M7.24 0 C2.18 3.33 1.37 6.70 1.37 8.15 C1.37 10.90 5.83 10.55 5.83 8.37 C5.83 6.28 .69 5.58 .69 2.94 C.69 -1.71 7.10 -.16 7.12 4.47"],
  "-":[4.7,"M.74 4.29 L4.02 4.29"], "!":[2.8,"M1.40 2.72 L1.40 10 M1.40 0 L1.40 .14"],
  "'":[2.9,"M1.13 8.22 L1.58 10"], ".":[2.1,"M1.05 0 L1.05 .12"],
};
const deco={
  A:[7.4,"M.56 0 L.56 7.70 L3.7 10 L6.84 7.70 L6.84 0 M.56 2.92 L6.84 2.92"],
  C:[7.4,"M6.91 8.58 L5.49 10 L2.12 10 L.62 8.43 L.62 1.55 L2.12 0 L5.49 0 L6.91 1.40"],
  D:[7.5,"M.74 0 L.74 10 L4.99 10 L6.76 8.38 L6.76 1.65 L4.99 0 Z"],
  E:[6.61,"M6.0 10 L.72 10 L.72 0 L6.0 0 M.72 3.78 L5.25 3.78"],
  I:[3.2,"M.40 10 L2.80 10 M1.6 10 L1.6 0 M.40 0 L2.80 0"],
  M:[8.8,"M.75 0 L.75 10 L4.4 5.90 L8.05 10 L8.05 0"],
  O:[7.31,"M.67 1.45 L.67 8.55 L2.05 10 L5.24 10 L6.64 8.55 L6.64 1.45 L5.24 0 L2.05 0 Z"],
  S:[6.9,"M6.15 9.12 L5.15 10 L1.72 10 L.69 9.04 L.69 6.10 L1.71 5.20 L5.19 5.20 L6.22 4.18 L6.22 1.01 L5.17 0 L1.74 0 L.67 .99"],
  T:[7.1,"M.39 10 L6.71 10 M3.55 10 L3.55 0"],
};
const scriptCaps={
  B:[7.65,"M-.30 1.76 C1.91 2.38 2.58 7.10 3.06 9.69 C2.37 10.47 1.21 10.39 1.19 9.39 C1.04 8.16 2.86 8.11 3.47 9.65 C6.45 11.31 8.26 7.59 4.87 5.92 C8.23 6.45 8.16 1.56 5.44 .54 C3.83 -.25 2.62 .21 2.80 1.13 C3.00 2.17 4.28 1.75 5.46 1.37 Q6.65 1.01 7.8 1.68"],
  C:[7.46,"M6.90 8.05 C7.38 9.40 6.35 10.48 4.96 10.22 C2.74 10.11 .55 6.65 .57 3.45 C.58 .5 2.34 -.49 4.02 .17 C5.23 .62 6.25 1.80 7.60 1.68"],
  I:[4.20,"M-.02 1.60 C1.54 1.34 1.85 1.94 2.44 5.42 C2.78 8.11 3.44 10.54 4.28 10.29 C4.77 10.09 4.80 9.05 3.47 8.88 C2.34 8.62 1.53 8.95 1.29 9.20 M-.12 .16 Q2.00 -.40 4.42 1.68"],
  M:[8.98,"M-.12 1.76 C1.2 2.08 1.39 6.87 1.9 9.09 C2.17 10.38 3.22 10.98 3.35 9.31 L3.17 3.79 Q4.21 8.39 5.62 9.60 C6.28 10.18 6.86 9.83 6.79 8.55 L6.39 2.88 C6.42 .39 7.24 .03 9.14 1.68"],
};
const lower={
  a:[5.10,"M-.18 1.68 C1.18 3.44 1.48 5.08 2.80 5.72 C3.84 6.16 4.16 5.36 4.01 3.67 C3.90 2.08 3.46 .02 2.14 .01 C.62 -.04 .88 2.63 1.46 3.92 M4.17 5.40 C3.98 2.24 3.66 .35 4.34 .37 Q4.77 .43 5.19 1.68"],
  b:[5.1,"M-.21 1.68 C1.07 3.87 2.14 10.10 2.90 9.78 C3.74 9.38 2.45 6.20 1.51 4.17 C1.96 5.95 3.71 6.53 4.26 5.10 C5.02 2.74 3.46 -.37 2.20 .08 C1.24 .39 1.35 2.03 1.54 3.11 M3.29 .64 Q4.24 .35 5.21 1.68"],
  c:[4.82,"M-.2 1.68 C1.12 3.50 1.42 5.65 3.00 5.76 C3.87 5.84 4.16 4.84 3.21 4.36 M2.10 5.18 C.88 4.31 .45 1.79 1.45 .53 C2.26 -.62 3.78 .01 4.96 1.68"],
  d:[5.53,"M-.19 1.68 C.95 3.31 1.50 5.70 3.01 5.74 C4.24 5.79 4.00 4.30 3.38 2.33 C2.92 .37 1.90 -.31 1.26 .46 C.60 1.27 1.03 3.50 1.66 4.68 M3.49 2.44 C4.12 5.1 4.19 8.48 5.12 9.53 C5.73 10.23 6.32 9.17 5.75 8.04 L4.19 4.50 C3.67 2.72 3.76 .09 4.52 .14 Q5.02 .22 5.67 1.68"],
  e:[4.96,"M-.18 1.68 C1.54 1.94 3.93 4.06 3.38 5.34 C2.66 6.95 .62 4.03 .87 2.13 C1.05 -.30 3.08 -.62 5.09 1.68"],
  f:[4.53,"M-.16 1.68 C1.05 2.84 1.70 6.81 2.65 9.17 C3.66 11.50 5.06 10.31 3.48 7.99 Q2.50 6.54 1.75 6.34 M1.95 6.26 L.79 -.73 C.23 -3.84 -2.11 -3.02 -.83 -1.23 C-.13 -.28 1.50 .32 2.16 1.26 Q3.20 2.30 4.67 1.68 M1.08 4.78 Q2.47 4.91 3.90 4.34"],
  g:[5.38,"M-.16 1.68 C1.13 3.78 1.41 5.64 3.08 5.77 C4.03 5.90 4.31 4.83 3.83 2.92 C3.43 .83 2.64 -.62 1.59 .18 C.76 .85 1.08 3.64 1.71 4.71 M4.13 5.47 L3.20 -.84 C2.77 -3.35 .38 -4.09 .06 -2.66 C-.16 -1.88 1.22 -.95 2.51 -.59 Q4.59 .15 5.54 1.68"],
  h:[5.53,"M-.19 1.68 C1.36 4.14 1.71 8.28 2.80 9.44 C3.37 10.03 4.08 9.77 3.77 8.67 C3.43 7.23 2.42 5.72 1.70 5.09 L.98 .06 C2.07 3.98 3.47 5.85 4.39 5.50 C5.27 5.19 3.60 1.33 4.13 .31 Q4.71 -.15 5.69 1.68"],
  i:[3.48,"M-.15 1.68 Q.80 2.87 1.50 5.17 C1.27 3.74 .58 .52 1.47 .14 Q2.19 -.12 3.60 1.68 M1.93 7.56 L1.97 7.84"],
  j:[3.37,"M-.16 1.68 Q.88 3.00 1.91 5.18 L.92 -1.12 C.43 -3.98 -2.02 -3.50 -1.02 -1.79 C-.65 -1.20 2.03 -.53 3.51 1.68 M2.31 7.62 L2.35 7.91"],
  k:[5.33,"M-.19 1.68 C1.08 4.13 1.54 8.10 2.69 9.61 C3.35 10.34 3.82 9.67 3.59 8.74 Q3.05 7.02 1.69 5.92 L.89 .15 M1.37 2.56 C2.28 4.60 3.65 5.98 4.58 5.57 C5.05 5.15 4.46 4.15 3.09 3.54 C3.21 1.86 3.70 .26 4.31 .16 Q4.74 .22 5.48 1.68"],
  l:[3.37,"M-.19 1.68 C.73 2.90 1.43 6.44 2.16 8.66 C2.94 10.80 4.09 9.31 2.99 7.20 Q2.40 5.76 1.30 4.53 C.96 2.55 .93 .02 1.91 .14 Q2.49 .19 3.51 1.68"],
  m:[7.44,"M-.19 1.68 Q.84 2.94 1.38 5.56 L.91 .20 C1.85 4.17 2.84 5.84 3.67 5.54 C4.49 5.20 3.85 2.35 3.52 .66 C4.44 3.91 5.31 5.59 6.24 5.47 C7.18 5.35 5.51 1.35 6.00 .36 Q6.48 -.15 7.59 1.68"],
  n:[5.61,"M-.18 1.68 Q.91 3.03 1.50 5.55 L1.03 .20 C1.96 3.75 3.12 5.94 4.03 5.61 C5.07 5.23 3.72 1.94 4.20 .43 Q4.61 -.30 5.77 1.68"],
  o:[5.01,"M-.20 1.68 C.98 3.30 1.33 5.34 2.72 5.74 C4.40 6.19 4.45 3.33 3.83 1.69 C3.17 -.06 1.91 -.33 1.38 .56 C.73 1.69 1.16 4.11 2.15 5.22 M3.76 2.43 Q4.33 1.14 5.15 1.68"],
  p:[5.19,"M-.19 1.68 Q.89 3.14 1.63 5.46 L.61 -3.10 M.92 .0 C1.31 3.90 2.60 5.94 3.67 5.68 C5.14 5.41 4.51 2.23 3.73 .98 C2.98 -.17 1.99 -.06 1.54 .84 M3.47 .62 Q4.15 .50 5.34 1.68"],
  q:[5.45,"M-.19 1.68 C.84 3.38 1.53 5.75 3.05 5.73 C4.32 5.80 3.91 3.17 3.43 1.91 C2.38 -.92 .62 -.22 .92 2.07 Q1.05 4.47 2.25 5.30 M4.18 5.51 C3.48 1.25 3.80 -2.48 3.25 -3.25 C2.80 -3.79 2.64 -2.66 3.30 -1.47 Q4.51 .25 5.62 1.68"],
  r:[4.58,"M-.19 1.68 Q.98 3.20 1.30 5.47 Q1.13 3.79 2.34 4.07 C3.40 4.46 3.60 3.80 3.33 2.87 C2.84 1.08 3.09 .13 3.69 .21 Q4.16 .30 4.72 1.68"],
  s:[4.66,"M-.17 1.68 C.83 2.60 1.91 4.70 2.25 6.25 C2.15 4.45 3.62 3.41 3.47 1.75 C3.31 .02 1.52 -.27 .95 .30 C.49 .87 1.28 1.31 1.88 .89 Q3.50 -.05 4.80 1.68"],
  t:[3.85,"M-.18 1.68 C.73 2.62 1.66 5.15 2.04 7.64 C1.71 5.58 .49 1.96 1.03 .61 Q1.64 -.75 4.0 1.68 M.63 5.39 Q1.90 5.52 3.30 5.31"],
  u:[5.5,"M-.18 1.68 Q.81 2.61 1.59 5.52 C1.35 3.75 .53 .45 1.54 .29 C2.46 .17 3.23 2.03 4.02 5.47 C3.68 2.53 3.64 .50 4.33 .26 Q4.90 .15 5.65 1.68"],
  v:[5.20,"M-.18 1.68 Q.85 3.19 1.38 5.40 C1.21 3.03 .91 .09 2.08 .21 C3.06 .30 3.55 3.28 3.97 5.61 C3.80 3.76 4.04 2.34 5.33 1.68"],
  w:[7.20,"M-.18 1.68 Q.90 3.01 1.40 5.40 C1.15 3.60 .62 .30 1.68 .21 C2.71 .13 3.39 2.43 3.78 5.45 C3.50 2.79 3.08 .15 4.38 .31 C5.51 .46 5.98 3.35 6.10 5.47 Q5.97 3.03 7.36 1.68"],
  x:[5.07,"M-.18 1.68 Q.83 3.08 1.31 4.84 Q1.89 6.47 2.72 3.65 L3.51 .79 Q3.90 -.57 5.24 1.68 M1.30 .13 L4.52 5.32"],
  y:[5.41,"M-.16 1.68 Q.83 2.81 1.45 5.48 C1.26 3.65 .59 .54 1.59 .33 C2.51 .08 3.43 2.57 4.10 5.43 L3.21 -.84 C2.64 -4.62 -.14 -3.53 .13 -2.44 C.29 -1.70 1.14 -.99 2.48 -.55 Q4.16 .06 5.56 1.68"],
  z:[4.92,"M-.17 1.68 Q.75 2.98 1.51 5.44 L4.36 5.47 L1.01 .36 Q2.21 1.47 3.07 .33 C4.58 -1.62 1.56 -4.09 .56 -2.76 C.04 -1.94 2.72 -1.02 3.52 -.23 Q4.57 .62 5.07 1.68"],
};
/** Opt-in original faces. No effect on the existing block/pixel signs. */
export const FACADE_FACES=Object.freeze({
  electricScript:Object.freeze({script:true,scaleX:.98,slant:.23,stroke:1.12,gap:.02,round:7,contrast:.32,swash:true}),
  habanaScript:Object.freeze({script:true,scaleX:1.04,slant:.11,stroke:1.04,gap:.13,round:7,contrast:.29}),
  decoCondensed:Object.freeze({deco:true,scaleX:.70,slant:0,stroke:1.10,gap:1.31,round:0,contrast:.13}),
  roundModern:Object.freeze({scaleX:.98,slant:0,stroke:1.27,gap:.88,round:7,contrast:.03}),
  streamlineItalic:Object.freeze({scaleX:1.07,slant:.25,stroke:1.35,gap:.67,round:4,contrast:.16}),
  oldStyleSerif:Object.freeze({scaleX:.95,slant:0,stroke:1.03,gap:1.02,round:4,contrast:.42,serif:true}),
});

const pathCache=new Map();
function samplePath(d){
  if(pathCache.has(d))return pathCache.get(d);
  const ops=d.match(/[MLQCZ]|-?(?:\d*\.\d+|\d+)/g),paths=[];
  let x=0,y=0,path=null,first=null,n=0;
  const point=()=>[Number(ops[n++]),Number(ops[n++])];
  const append=(xx,yy)=>{
    if(!path.length||Math.hypot(xx-x,yy-y)>.00001)path.push([xx,yy]);
    x=xx;y=yy;
  };
  while(n<ops.length){
    const op=ops[n++];
    if(op==="M"){
      first=point();path=[];paths.push(path);append(...first);
    }else if(op==="L"){
      append(...point());
    }else if(op==="Z"){
      append(...first);
    }else if(op==="Q"||op==="C"){
      const [x0,y0]=[x,y], [cx,cy]=point();
      const [mx,my]=op==="C"?point():[0,0];
      const [tx,ty]=point(),steps=op==="C"?7:5;
      for(let i=1;i<=steps;i++){
        const k=i/steps,j=1-k;
        if(op==="C")append(j**3*x0+3*j*j*k*cx+3*j*k*k*mx+k**3*tx,
          j**3*y0+3*j*j*k*cy+3*j*k*k*my+k**3*ty);
        else append(j*j*x0+2*j*k*cx+k*k*tx,j*j*y0+2*j*k*cy+k*k*ty);
      }
    }
  }
  pathCache.set(d,paths);
  return paths;
}

const capsuleFor=(triangles,x,y,r,steps)=>{
  for(let i=0;i<steps;i++){
    const a=i*2*Math.PI/steps,b=(i+1)*2*Math.PI/steps;
    triangles.push(x,y,x+r*Math.cos(a),y+r*Math.sin(a),x+r*Math.cos(b),y+r*Math.sin(b));
  }
};

function strokePath(points, style, triangles) {
  if(points.length<2)return;
  // Tessellate a stroke as a continuous miter strip, tapering horizontal
  // hairlines in the calligraphic faces. Rounded styles receive small caps.
  const dirs=[];
  for(let i=1;i<points.length;i++){
    const dx=points[i][0]-points[i-1][0],dy=points[i][1]-points[i-1][1],l=Math.hypot(dx,dy);
    if(l<.0001)return;
    const width=style.stroke*(1-style.contrast*(1-Math.abs(dy)/l))*.5;
    dirs.push({x:-dy/l,y:dx/l,width});
  }
  const border=points.map(([x,y],i)=>{
    const a=dirs[Math.max(0,i-1)],b=dirs[Math.min(i,dirs.length-1)];
    const nx=a.x+b.x,ny=a.y+b.y,m=Math.hypot(nx,ny);
    const w=(a.width+b.width)*.5;
    const f=m<.002?w:Math.min(w*1.9,w/Math.max(.46,(nx*b.x+ny*b.y)/m));
    const vx=m<.002?b.x*f:nx/m*f,vy=m<.002?b.y*f:ny/m*f;
    return [x-vx,y-vy,x+vx,y+vy];
  });
  for(let i=1;i<border.length;i++){
    const [ax,ay,ar,au]=border[i-1],[bx,by,br,bu]=border[i];
    triangles.push(ax,ay,bx,by,br,bu, ax,ay,br,bu,ar,au);
  }
  if(style.round){
    capsuleFor(triangles,...points[0],dirs[0].width,style.round);
    capsuleFor(triangles,...points.at(-1),dirs.at(-1).width,style.round);
  }
  if(style.serif){
    // Short wedge-like slabs at the visible ends of primary stems only.
    for(const i of [0,points.length-1]){
      const [x,y]=points[i], n=dirs[Math.min(i,dirs.length-1)];
      if(Math.abs(n.x)<.83||!(y<=.22||y>=9.81))continue;
      const outer=y<=.22?y-.19:y+.19,inner=y<=.22?y+.18:y-.18;
      const right=x+.98,left=x-.98,lo=Math.min(outer,inner),hi=Math.max(outer,inner);
      triangles.push(left,lo,right,lo,right,hi, left,lo,right,hi,left,hi);
    }
  }
}

function labelText(text,script){
  const val=String(text||"SHOP").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[’‘]/g,"'").replace(/[–—]/g,"-").replace(/[^a-zA-Z0-9'&! .-]/g," ")
    .replace(/\s+/g," ").trim().slice(0,24)||"Shop";
  if(!script)return val.toUpperCase();
  return val===val.toUpperCase()?val.toLowerCase().replace(/(^|\s)([a-z])/g,(_,s,c)=>s+c.toUpperCase()):val;
}

export function facadeTrianglePositions(text,width,height,depth,twoSided,face){
  const style=FACADE_FACES[face];
  const label=labelText(text,style.script), tris=[];
  let cursor=0;
  for(const c of label){
    if(c===" "){cursor+=style.script?3.1:3.65;continue;}
    const [advance,d]=((style.script&&(lower[c]??scriptCaps[c]))||
      (style.deco&&deco[c])||capitals[c.toUpperCase()]||capitals["-"]);
    for(const path of samplePath(d)){
      const points=path.map(([x,y])=>[cursor+x*style.scaleX+y*style.slant,y]);
      strokePath(points,style,tris);
    }
    cursor+=advance*style.scaleX+style.gap;
  }
  if(style.swash&&label.length>=5){
    const a=Math.max(0,cursor*.30), w=cursor*.64;
    const points=Array.from({length:15},(_,i)=>{
      const f=i/14;return [a+w*f,-.86+f*.69-1.55*Math.sin(Math.PI*f)];
    });
    strokePath(points,{...style,stroke:.55,contrast:.16},tris);
  }
  if(!tris.length)return {label,verts:[]};
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(let i=0;i<tris.length;i+=2){
    minX=Math.min(minX,tris[i]);maxX=Math.max(maxX,tris[i]);
    minY=Math.min(minY,tris[i+1]);maxY=Math.max(maxY,tris[i+1]);
  }
  const sc=Math.min(width/(maxX-minX)*.975,height/(maxY-minY)*.95);
  const cx=(minX+maxX)*.5,cy=(minY+maxY)*.5;
  const verts=[];
  for(let i=0;i<tris.length;i+=6){
    const x1=(tris[i]-cx)*sc,y1=(tris[i+1]-cy)*sc;
    const x2=(tris[i+2]-cx)*sc,y2=(tris[i+3]-cy)*sc;
    const x3=(tris[i+4]-cx)*sc,y3=(tris[i+5]-cy)*sc;
    verts.push(x1,y1,depth,x2,y2,depth,x3,y3,depth);
    if(twoSided)verts.push(-x1,y1,-depth,-x2,y2,-depth,-x3,y3,-depth);
  }
  return {label,verts};
}
