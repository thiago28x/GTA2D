import {HOME_PROP_CATALOG, homePropSpec} from "../shared/home-prop-catalog.js";
import {INTERIOR_TYPES, interiorRoom, isHomeInterior} from "../shared/interiors.js";
import {isServiceInterior} from "../shared/service-interiors.js";

// Only reusable, individually modeled items are catalog entries. Bespoke
// furniture baked into an older room stays visible in that room's preview.
export const FURNITURE_GROUPS = new Map();
export const FURNITURE_CATALOG = new Map(Object.entries(HOME_PROP_CATALOG).filter(([,spec])=>!spec.catalogHidden).map(([type, spec]) => {
  const item = {type, ...spec, variants: [], rooms: new Set()};
  if (!FURNITURE_GROUPS.has(item.category)) FURNITURE_GROUPS.set(item.category, []);
  FURNITURE_GROUPS.get(item.category).push(item);
  return [type, item];
}));

const roomVariants = new Map();
for (const [roomId, {label}] of Object.entries(INTERIOR_TYPES)) {
  const home = isHomeInterior(roomId);
  if (!home && !isServiceInterior(roomId)) continue;
  const plan = interiorRoom(roomId);
  for (const placement of plan.props) {
    const entry = FURNITURE_CATALOG.get(placement.type);
    if (!entry) continue;
    const spec = homePropSpec(placement);
    const {type,x,y,z,heading,level,solid,spots,...props} = placement;
    const key = JSON.stringify([type,roomId,props]);
    if (!roomVariants.has(key)) {
      const variant = {roomId, label, spec, home, palette: plan.palette, instances: 1};
      roomVariants.set(key, variant);
      entry.variants.push(variant);
    } else roomVariants.get(key).instances++;
    entry.rooms.add(label);
  }
}

export function matchesFurniture(item, query) {
  const label = [item.label, item.type, item.category, ...item.rooms,
    ...item.variants.map(({spec}) => spec.variant)].join(" ").toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => label.includes(word));
}

export function furnitureVariantLabel(variant, showSize) {
  if (!variant.roomId) return "Catalog default";
  const {w,d,h,variant:style} = variant.spec;
  return [variant.label, typeof style === "string" && style.replaceAll("_", " "),
    showSize && `${w} × ${d} × ${h} m`].filter(Boolean).join(" · ");
}
