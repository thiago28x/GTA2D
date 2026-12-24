import { serviceRoom, serviceProp as p, zone } from "./service-room-layout.js";

// A compact working garage, not a showroom. The central service bay remains
// empty (no static car) so a future mission can supply the actual vehicle.
// Enter via the personnel door at the authored Redban Net Loft & Rigging.
const label = "Bob’s Mechanic Garage";
export const bobGarageRoom = serviceRoom({
  label, exterior:{presetKey:"viceNetLoft",siteId:"vk-lot-90"}, width: 8.1, depth: 6.6, wallHeight: 3.2,
  style: "industrial", entryX: -.55, entryWidth: 2.8,
  previewElevation: .83,
  palette: {
    wall: "#8b9890", trim: "#343d3c", accent: "#557a74",
    floor: "#686d6a", wood: "#8e735c", textile: "#a0a18d",
  },
  zones: [
    zone(-.52, -.20, 3.05, 4.85, "concrete", "#717771"),
    zone(2.75, 2.00, 2.36, 2.36, "tile", "#9a9c85"),
  ],
  props: [
    // One low service platform down the centre, clear on every traversable
    // side; the weathered painted line and lift are purely decorative.
    p("garageMat", -.52, -.18, 0, { w: 2.83, d: 4.65 }),
    p("carLift", -.52, -.18, 0, { color: "#c59b4e" }),
    p("floorDrain", -.52, 2.39, 0),
    // A ribbed service shutter and active workbench, rear wall; the shutter
    // is a wall fixture, so there is no implied second exit in this preview.
    p("shutterPanel", -.52, -3.20, 0, { w: 2.7, h: 2.42, color: "#768683" }),
    p("workbench", -2.72, -2.85, 0, { w: 1.56, color: "#977355" }),
    p("engineStand", 1.22, -2.80, 0, { color: "#b28243" }),
    p("steelShelf", 2.64, -2.98, 0, { w: 1.63, color: "#536b63", variant: "parts" }),
    // Shelves and tires on opposite walls, different silhouettes and hues.
    p("steelShelf", -3.71, -1.36, Math.PI / 2, { w: 1.37, color: "#53636a", variant: "parts" }),
    p("tireRack", -3.71, .18, Math.PI / 2, { w: 1.36 }),
    p("oilDrum", -3.62, 1.24, 0, { color: "#a97447" }),
    p("plasticTotes", -3.64, 2.17, Math.PI / 2, { color: "#4e7974" }),
    p("toolChest", 3.61, -1.34, -Math.PI / 2, { color: "#a45243" }),
    p("garageRack", 3.77, -.24, -Math.PI / 2, { color: "#61746d" }),
    p("serviceCart", 3.61, .85, -Math.PI / 2, { color: "#a48d57" }),
    // Open, slightly warmer administrative nook for invoices and keys. No
    // boxed-in office or narrow doorway; it belongs to the same shop.
    p("officeDesk", 2.96, 2.86, Math.PI, { w: 1.43, d: .66, color: "#9b8062" }),
    p("officeChair", 2.96, 1.95, 0, { color: "#5f786f" }),
    p("fileCabinet", 3.66, 2.24, -Math.PI / 2, { color: "#7e927e" }),
    p("noticeBoard", 3.94, 2.12, -Math.PI / 2, { y: 1.39 }),
    p("noticeBoard", -2.78, -3.18, 0, { y: 1.93, w: .80 }),
    p("wallVent", 3.94, -2.27, -Math.PI / 2, { y: 2.06 }),
    p("serviceStrip", -.52, -3.10, 0, { y: 2.72 }),
    p("serviceStrip", -3.92, -.65, Math.PI / 2, { y: 2.53 }),
    p("serviceStrip", 3.92, -1.16, -Math.PI / 2, { y: 2.53 }),
    p("wallSconce", 3.91, 2.12, -Math.PI / 2, { y: 2.25 }),
  ],
  signs: [
    { text: "BOB'S GARAGE", x: -.52, z: -3.12, y: 3.03, heading: 0, w: 2.51, h: .25 },
    { text: "PARTS", x: 2.73, z: -3.12, y: 2.32, heading: 0, w: 1.12, h: .23 },
    { text: "SERVICE", x: -3.94, z: -.3, y: 2.92, heading: Math.PI / 2, w: 1.34, h: .23 },
  ],
  regions: [
    { label: "Service bay", x: -.52, z: 1.25 },
    { label: "Workbench", x: -2.72, z: -1.90 },
    { label: "Engine stand", x: 1.20, z: -1.87 },
    { label: "Parts shelf", x: 2.64, z: -2.12 },
    { label: "Tire and tool aisle", x: -2.55, z: .25 },
    { label: "Office nook", x: 1.84, z: 2.05 },
  ],
});
