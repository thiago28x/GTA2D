// Model-space dimensions shared by the landmark meshes, terrain and collisions.
const shell = (w, d, h, x, z, r = 0) => ({ w, d, h, x, z, r });
const rect = (w, d, x, z) => ({ w, d, x, z });

export const VICE_LANDMARKS = Object.freeze({
  badInfluence: {
    label: "Bad Influence Nightclub", sign: "BAD INFLUENCE", lot: [18.6, 16.2],
    main: shell(14.4, 9, 5.74, 0, -1.34, .92), roof: "#2b2442",
    obstacles: [rect(1.46,.76,-5.54,4.52),rect(1.46,.76,5.54,4.52)],
  },
  matineeVice: {
    label: "Matinee Vice Cinema", sign: "MATINEE VICE", signFace: "decoCondensed", lot: [13.6, 11.9],
    main: shell(10.65, 7.0, 4.36, -.81, -1.82, .23), roof: "#99494c",
    lobby: shell(8.22, 5.88, 5.48, 1.88, 1.18, 1.37),
  },
  deepEndAquarium: {
    label: "Deep End Aquarium", sign: "DEEP END", signFace: "roundModern", lot: [17.2, 13.3],
    main: shell(8.96, 7.85, 3.82, -2.67, -1.16), roof: "#e6e5c8",
    entryRecess: {x:-4.03,w:3.62,d:.83},
    tankWing: shell(9.08, 7.83, 4.00, 2.98, .18, 1.58),
    obstacles: [rect(1.34,.59,-6.28,3.71)],
  },
  clubMarea: {
    label: "Club Marea Social", sign: "Club Marea", signFace: "habanaScript", lot: [16.8, 15.8],
    main: shell(12.1, 7.9, 5.34, 0, -2.37), roof: "#a14d47",
    columns: [-5.17,-1.73,1.73,5.17].map(x=>rect(.44,.47,x,3.20)),
    dominoTables: [-3.18,3.18].map(x=>rect(1.12,1.13,x,5.48)),
  },
  splitDecisionLanes: {
    label: "Split Decision Lanes", sign: "SPLIT DECISION", signFace: "streamlineItalic", lot: [17.6, 13.6],
    main: shell(14.60, 8.38, 3.84, 0, -1.78), roof: "#5a8e89",
    signBase: rect(.94,.94,-6.19,4.34),
  },
  santaPalomaChapel: {
    label: "Santa Paloma Chapel", sign: "SANTA PALOMA", signFace: "oldStyleSerif", lot: [20.6, 17.2],
    main: shell(8.05, 9.6, 4.04, -3.13, -2.42), roof: "#aa5346",
    tower: rect(2.38,2.54,1.63,.30),
    courtWalls: [rect(.34,4.54,-7.42,4.70),rect(2.68,.34,-6.25,6.96),
      rect(1.75,.34,.01,6.96),rect(.32,3.94,3.12,4.99)],
    cemeteryWalls: [rect(.34,9.65,9.18,1.99),rect(5.93,.34,6.38,-2.79),
      rect(1.52,.34,4.19,6.82), rect(2.02,.34,8.30,6.82)],
    graves: [-.75,1.76,4.25].flatMap(z=>[5.01,7.51].map(x=>rect(.76,1.27,x,z))),
  },
  velvetHour: {
    label: "The Velvet Hour", sign: "The Velvet Hour", signFace: "electricScript", lot: [15.0, 12.2],
    main: shell(8.85, 6.80, 4.17, -1.61, -1.07, .39), roof: "#59314f",
    rotunda: shell(8.12, 7.34, 5.78, 2.02, .50, 2.78),
    entryX: 2.49,
    obstacles: [rect(2.29,.56,-4.10,3.22)],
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
    ...[landmark.lobby,landmark.tankWing,landmark.rotunda].filter(Boolean).flatMap(shellFootprint),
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
