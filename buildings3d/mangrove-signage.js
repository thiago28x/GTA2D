import * as THREE from "three";
import { createSignLetteringBlock, signInk } from "./world-sign.js";

const CREAM = "#faebca";

// Preserve shop and destination names; leave product lists and instructions
// off these little boards. The handful of signature faces belong to their
// buildings rather than advertising every storefront with the same fascia.
const FACES = {
  "LOWBANK":      { lines: ["LOWBANK", "FISH CO-OP"], bg: "#30433f" },
  "GULL & SON":   { lines: ["GULL & SON", "OUTBOARDS"], bg: "#4d362c" },
  "LAST FERRY":   { lines: ["LAST FERRY", "GALLEY"], bg: "#3b4540" },
  "EBB TIDE":     { lines: ["EBB TIDE", "SUNDRIES"], bg: "#34473a" },
  "COVE SUPPLY":  { lines: ["COVE SUPPLY"], width: .63, height: .87, bg: "#34443d" },
  "WATERLINE":    { lines: ["WATERLINE", "OYSTER ROOM"], width: .68, height: 1.15,
    bg: "#213c40", edge: "#8a7960", style: "canopy" },
  "TIDEGLASS":    { lines: ["TIDEGLASS"], width: .66, height: .86,
    bg: "#c5c4ad", ink: "#26373c", edge: "#536a68", style: "plaque" },
  "PELICAN GLASS":{ lines: ["PELICAN", "GLASS GALLERY"], width: .69, height: 1.12,
    bg: "#4a3643", edge: "#977a7d" },
  "LAGOON ATELIER":{ lines: ["LAGOON", "ATELIER"], width: .63, height: 1.12,
    bg: "#354943", edge: "#7a8c7b" },
  "LOWBANK / WASH HOUSE": { lines: ["LOWBANK", "WASH HOUSE"], bg: "#503c34" },
  "DOCK ROW":     { lines: ["DOCK", "ROW"], bg: "#304740", edge: "#766454" },
  "COVE MARKET":  { lines: ["COVE", "MARKET"], bg: "#533c32", edge: "#8a6c53" },
  "LOWBANK WALK": { lines: ["LOWBANK", "WALK"], bg: "#41492e", edge: "#786c51" },
};

export function mangroveSignLayout(spec) {
  const [title] = spec.sign.split(" / ");
  const cfg = FACES[spec.sign] ?? FACES[title] ?? { lines: [title], bg: "#34453f" };
  const marker = spec.kind === "marker";
  const single = cfg.lines.length === 1;
  const width = spec.w * (marker ? 1.02 : (cfg.width ?? .76));
  const height = marker ? .96 : (cfg.height ?? (single ? .89 : 1.22));
  const lines = cfg.lines.map((text,i) => ({
    text, width:width*(marker ? .89 : .82),
    height:height*(single ? .85 : marker ? .47 : i===0 ? .62 : .47),
    y:single ? 0 : height*(marker ? (i===0 ? .24 : -.23) : (i===0 ? .225 : -.255)),
    aspect:marker ? 1 : cfg.style==="plaque" ? 1.16 : 1.13,
  }));
  return { width, height, lines, marker, bg:cfg.bg, ink:cfg.ink??CREAM,
    edge:cfg.edge??spec.band??"#74634c", style:cfg.style };
}

export function buildMangroveSign(spec) {
  const layout = mangroveSignLayout(spec);
  const { width, height, lines, marker, bg, edge, ink, style } = layout;
  const group = new THREE.Group();
  group.name = "Mangrove sign";
  group.userData.signMount = style;
  const depth = style === "canopy" ? .24 : style === "plaque" ? .052 : marker ? .14 : .13;
  const face = new THREE.MeshBasicMaterial({ color:bg, toneMapped:false });
  const timber = new THREE.MeshLambertMaterial({ color:edge });
  const panelGeo = new THREE.BoxGeometry(width,height,depth);
  panelGeo.clearGroups();
  panelGeo.addGroup(0,24,0);
  panelGeo.addGroup(24,marker ? 12 : 6,1);
  if (!marker) panelGeo.addGroup(30,6,0);
  const panel = new THREE.Mesh(panelGeo,[timber,face]);
  group.add(panel);
  // One world-sign draw for all text on a board, including the reverse of
  // wayfinding boards. Nothing glows or competes with headlights at night.
  const lettering = createSignLetteringBlock(lines,{
    color:signInk(bg,ink), depth:depth/2+.021, twoSided:marker,
  });
  group.add(lettering);
  if (style === "canopy" || style === "plaque") {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(width+.10,.083,depth+.032),timber);
    lip.position.y = style === "canopy" ? -height/2 : height/2;
    group.add(lip);
  }
  return group;
}
