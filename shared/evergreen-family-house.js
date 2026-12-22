// +Z faces the street. Keep the body and its projecting masonry in the shared
// plan so the editor, parking/ground resolver and runtime agree on the footprint.
export const layout = {
  lot: [14.9, 15.9],
  parts: [
    { role: "main", x: -2.14, z: -.67, w: 7.94, d: 6.42, h: 4.65, ridge: 1.68, roof: "gableX" },
    { role: "wing", x: 3.29, z: -3.10, w: 3.94, d: 5.50, h: 3.79, ridge: 1.27, roof: "gableX" },
    { role: "garage", x: 4.17, z: .83, w: 4.69, d: 5.09, h: 2.39, ridge: .96, roof: "gableZ", doorW: 3.57, plainDoor: true },
  ],
  projections: [
    { x: -6.24, z: 1.46, w: .67, d: 1.06 },
    { x: -4.34, z: 2.76, w: 1.51, d: .43 },
    { x: .06, z: 2.76, w: 1.51, d: .43 },
  ],
  entry: [-2.14, 2.54],
  customEntry: true,
  seamlessWalls: true,
  shingleContrast: .43,
  windows: [],
  palms: [],
  // An explicit paint choice, not a random seed palette.
  accentPalettes: [
    { name: "Rose Pink", wall: "#e7acb4", wing: "#cb8d9b", garage: "#dfa1a8" },
  ],
  palette: {
    wall: "#f1b187", wing: "#d99879", roof: "#784622", roofEdge: "#714725",
    trim: "#a06442", door: "#e87765", garage: "#e7a280",
  },
};
