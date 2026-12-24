// Sundial Bait & Ice – tiny walk-up coastal shop and rear inventory nook.
// The additional depth is an interior-only service pocket; the original
// authored 3.8 × 2.7 m kiosk and its delivery frontage are not changed.
import { serviceRoom, serviceProp as prop, segment, zone } from "./service-room-layout.js";

export const baitRoom = serviceRoom({
  label: "Sundial Bait & Ice",
  width: 3.50, depth: 4.30, wallHeight: 2.42,
  entryWidth: 1.24, previewElevation: .82,
  style: "corrugated",
  palette: {
    wall: "#739792", trim: "#d6cfad", accent: "#395d63",
    floor: "#777a72", wood: "#846340", textile: "#9c795b",
  },
  // Off-white shop floor gives way to a darker, worn concrete stock nook.
  zones: [
    zone(0, .83, 3.50, 2.64, "tile", "#a3a397"),
    zone(0, -1.30, 3.50, 1.70, "concrete", "#6b7775"),
  ],
  partitions: [
    segment(-1.75, -.44, -.72, -.44),
    segment(.72, -.44, 1.75, -.44),
  ],
  props: [
    // Front room: a compact scaled straight counter, a true chest freezer
    // and wall-mounted rod rack. Furniture faces the central passage.
    prop("serviceCounter", -1.36, 1.01, Math.PI / 2, {
      w: 1.15, d: .49, h: .99, color: "#b9a482",
    }),
    prop("baitFreezer", 1.36, .92, -Math.PI / 2, {
      w: 1.01, d: .53, h: .81, color: "#d4dbcb",
    }),
    prop("tackleRack", -1.49, .02, Math.PI / 2, {
      w: .67, d: .27, h: 1.83,
    }),
    prop("dockCrate", 1.38, .01, -Math.PI / 2, {
      w: .47, d: .37, h: .41,
    }),
    prop("noticeBoard", 1.60, .00, -Math.PI / 2, {
      y: 1.13, w: .66, h: .54,
    }),
    prop("serviceStrip", -.83, 2.03, Math.PI, { y: 2.06, w: .99 }),
    // Back stock: the shelves and stacks are the same models used in the
    // warehouses. Keep the central strip free so the nook isn't an obstacle.
    prop("steelShelf", -1.04, -1.91, 0, {
      w: 1.13, d: .38, h: 1.85, variant: 2, color: "#72858b",
    }),
    prop("plasticTotes", 1.24, -1.76, 0, {
      w: .74, d: .57, h: .80, color: "#447c72",
    }),
    prop("fishCrates", -1.29, -1.02, Math.PI / 2, {
      w: .76, d: .54, h: .53,
    }),
    prop("serviceStrip", -.77, -2.03, 0, { y: 2.04, w: 1.13 }),
    prop("wallVent", 1.65, -1.36, -Math.PI / 2, {
      y: 1.62, w: .51, h: .36,
    }),
    prop("floorDrain", .57, -1.56, 0, { w: .36, d: .30 }),
  ],
  signs: [
    { text: "BAIT & ICE", x: .24, z: -.36, y: 2.12,
      heading: 0, w: 1.30, h: .20 },
    { text: "STOCK", x: .72, z: -2.04, y: 1.76,
      heading: 0, w: 1.10, h: .23 },
  ],
  regions: [
    { label: "Shop", x: 0, z: 1.28 },
    { label: "Service counter", x: -.52, z: .90 },
    { label: "Bait freezer", x: .51, z: .92 },
    { label: "Stock room", x: .01, z: -1.28 },
  ],
  exterior: { presetKey: "baitShop", siteId:"vk-lot-198" },
});
