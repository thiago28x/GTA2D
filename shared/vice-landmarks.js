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
    label: "Matinee Vice Cinema", sign: "MATINEE VICE", lot: [17, 15.6],
    main: shell(13.8, 9.5, 5.25, 0, -1.95, .78), roof: "#dab6a0",
    frontBay: rect(9.6,1.04,0,2.53),
    ticketBooths: [-2.58,2.58].map(x=>rect(1.03,.84,x,4.04)),
  },
  deepEndAquarium: {
    label: "Deep End Aquarium", sign: "DEEP END", lot: [21.6, 17.7],
    main: shell(17.2, 10.5, 4.32, 0, -2.45, 1.22), roof: "#638d97",
    piers: [-3.20,3.20].map(x=>rect(1.06,2.47,x,4.26)),
    obstacles: [-7.65,7.65].map(x=>rect(2.02,.84,x,4.11)),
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

export function viceLandmarkFootprint(landmark, scale = 1) {
  const { main, lot } = landmark;
  const [w,d] = lot.map(value=>value*scale);
  const { r } = main;
  // The corner chamfers leave open walking space beyond the rounded trim.
  // Cover the rest of the shell with a full-depth spine and a side-to-side core.
  const base = r ? [
    rect(main.w-r*.60, main.d, main.x, main.z),
    rect(main.w, main.d-r*.60, main.x, main.z),
  ] : [main];
  const solids = [...base, ...[
    landmark.frontBay, landmark.signBase, landmark.tower,
  ].filter(Boolean), ...[
    landmark.obstacles, landmark.ticketBooths, landmark.piers, landmark.columns,
    landmark.dominoTables, landmark.courtWalls, landmark.cemeteryWalls, landmark.graves,
  ].flatMap(parts=>parts??[])];
  return {
    w,d,
    body: {halfW:main.w*scale/2, halfD:main.d*scale/2,
      offsetX:main.x*scale, offsetZ:main.z*scale},
    parts: solids.map(({ x, z, w, d })=>({
      x:x*scale, z:z*scale, halfW:w*scale/2, halfD:d*scale/2, heading:0,
    })),
  };
}
