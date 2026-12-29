// Model-space dimensions shared by the landmark meshes, terrain and collisions.
const shell = (w, d, h, x, z, r = 0) => ({ w, d, h, x, z, r });
const rect = (w, d, x, z) => ({ w, d, x, z });

export const VICE_LANDMARKS = Object.freeze({
  badInfluence: {
    label: "Bad Influence Nightclub", sign: "BAD INFLUENCE", lot: [18.6, 16.2],
    main: shell(13.8, 8.8, 4.57, -.57, -1.51, .47), roof: "#353247",
    lounge: shell(8.22, 6.62, 2.48, 3.14, .89, 1.08),
    entryX: 4.55,
    columns: [rect(.71,.79,6.73,3.87)],
    obstacles: [rect(2.42,.75,-5.16,3.87),rect(1.90,.71,-.94,3.87)],
  },
  matineeVice: {
    label: "Matinee Vice Cinema", sign: "MATINEE VICE", lot: [17, 15.6],
    main: shell(11.65, 8.50, 4.92, -1.56, -2.65, .30), roof: "#ad8267",
    lobby: shell(7.82, 6.77, 5.33, 3.12, 1.47, 1.10),
  },
  deepEndAquarium: {
    label: "Deep End Aquarium", sign: "DEEP END", lot: [21.6, 17.7],
    main: shell(16.8, 9.55, 3.92, -.20, -2.41), roof: "#8fa79f",
    entryRecess: {x:-3.81,w:4.56,d:1.21},
    tankWing: shell(7.98, 6.94, 4.44, 3.70, .67, 1.47),
    obstacles: [rect(1.66,.79,-7.23,4.75),rect(1.65,.77,7.84,5.19)],
  },
  clubMarea: {
    label: "Club Marea Social", sign: "CLUB MAREA", lot: [16.8, 15.8],
    main: shell(12.1, 7.9, 5.34, 0, -2.37), roof: "#a14d47",
    columns: [-5.17,-1.73,1.73,5.17].map(x=>rect(.44,.47,x,3.20)),
    dominoTables: [-3.18,3.18].map(x=>rect(1.12,1.13,x,5.48)),
  },
  splitDecisionLanes: {
    label: "Split Decision Lanes", sign: "SPLIT DECISION", lot: [22.6, 17.5],
    main: shell(18, 10, 3.91, 0, -2.18), roof: "#455562",
    signBase: rect(1.16,1.18,-7.10,5.18),
  },
  santaPalomaChapel: {
    label: "Santa Paloma Chapel", sign: "SANTA PALOMA", lot: [20.6, 17.2],
    main: shell(8.05, 9.6, 4.04, -3.13, -2.42), roof: "#aa5346",
    tower: rect(2.38,2.54,1.63,.30),
    courtWalls: [rect(.34,4.54,-7.42,4.70),rect(2.68,.34,-6.25,6.96),
      rect(1.75,.34,.01,6.96),rect(.32,3.94,3.12,4.99)],
    cemeteryWalls: [rect(.34,9.65,9.18,1.99),rect(5.93,.34,6.38,-2.79),
      rect(1.52,.34,4.19,6.82), rect(2.02,.34,8.30,6.82)],
    graves: [-.75,1.76,4.25].flatMap(z=>[5.01,7.51].map(x=>rect(.76,1.27,x,z))),
  },
});

export function viceLandmarkGroundShells({main,entryRecess}) {
  if (!entryRecess) return [main];
  const {x,z,w,d}=main, left=x-w/2, right=x+w/2;
  const {x:entryX,w:entryW,d:entryD}=entryRecess;
  const a=entryX-entryW/2,b=entryX+entryW/2,front=z+d/2;
  return [
    rect(w,d-entryD,x,z-entryD/2),
    rect(a-left,entryD,(left+a)/2,front-entryD/2),
    rect(right-b,entryD,(b+right)/2,front-entryD/2),
  ];
}

function shellFootprint({w,d,x,z,r}) {
  // Approximate a faceted corner with two solid runs instead of blocking the
  // walk beside curved glazing. A straight shell is already an exact box.
  return r ? [rect(w-r*.60,d,x,z),rect(w,d-r*.60,x,z)] : [rect(w,d,x,z)];
}

export function viceLandmarkFootprint(landmark, scale = 1) {
  const { main, lot } = landmark;
  const [w,d] = lot.map(value=>value*scale);
  const solids = [
    ...viceLandmarkGroundShells(landmark).flatMap(shellFootprint),
    ...[landmark.lobby,landmark.tankWing].filter(Boolean).flatMap(shellFootprint),
    ...[landmark.signBase,landmark.tower].filter(Boolean),
    ...[landmark.obstacles,landmark.columns,landmark.dominoTables,
      landmark.courtWalls,landmark.cemeteryWalls,landmark.graves].flatMap(parts=>parts??[]),
  ];
  return {
    w,d,
    body: {halfW:main.w*scale/2, halfD:main.d*scale/2,
      offsetX:main.x*scale, offsetZ:main.z*scale},
    parts: solids.map(({ x, z, w, d })=>({
      x:x*scale, z:z*scale, halfW:w*scale/2, halfD:d*scale/2, heading:0,
    })),
  };
}
