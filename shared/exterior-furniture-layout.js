import authoredOffsets from "./exterior-furniture-offsets-data.js";
import {
  EMPTY_EXTERIOR_OFFSET,
  validExteriorPropId,
} from "./exterior-furniture-constants.js";

export {
  EXTERIOR_FURNITURE_ROUTE,
  EXTERIOR_FURNITURE_SOURCE,
  EXTERIOR_FURNITURE_PREFIX,
  EMPTY_EXTERIOR_OFFSET,
  exteriorRotY,
  normalizeExteriorOffset,
  sameExteriorOffset,
  validExteriorKey,
  validExteriorPropId,
  validExteriorOffset,
  roundExteriorCm,
  EXTERIOR_DUP_SEP,
  parseExteriorDupId,
  exteriorBaseId,
  nextExteriorDupId,
} from "./exterior-furniture-constants.js";

export const defaultExteriorLayout = layout =>
  (layout && Object.hasOwn(authoredOffsets, layout) ? authoredOffsets[layout] : {});
export const exteriorOffset = (layout, id, offsets = defaultExteriorLayout(layout)) =>
  (offsets && Object.hasOwn(offsets, id) ? offsets[id] : EMPTY_EXTERIOR_OFFSET);

/**
 * Collect movable exterior prop parts keyed by `userData.buildingProp`.
 * Only the outermost node for each prop id is included so a group and any
 * similarly tagged descendant are never translated twice.
 */
export function collectExteriorProps(root) {
  const props = new Map();
  const visit = (node, activeIds) => {
    const id = node.userData?.buildingProp;
    let nextIds = activeIds;
    if (validExteriorPropId(id) && !activeIds.has(id)) {
      let list = props.get(id);
      if (!list) {
        list = [];
        props.set(id, list);
      }
      list.push(node);
      nextIds = new Set(activeIds);
      nextIds.add(id);
    }
    for (const child of node.children) visit(child, nextIds);
  };
  visit(root, new Set());
  return props;
}

/**
 * Merge shared Model Editor exterior offsets with optional per-placement map
 * overrides (`recipe.propOffsets` wins when both specify the same prop id).
 */
export function mergeExteriorPropOffsets(presetKey, propOffsets) {
  const base = presetKey && Object.hasOwn(authoredOffsets, presetKey) ? authoredOffsets[presetKey] : null;
  if (!base) return propOffsets ?? null;
  if (!propOffsets) return base;
  return { ...base, ...propOffsets };
}

/**
 * Human-readable label for a `userData.buildingProp` id (e.g. `dominoChair:0:1`
 * -> `Domino chair 0 1`). Uses node.name when a unique descriptive name exists.
 */
export function exteriorPropLabel(id, nodes = []) {
  const named = nodes.length === 1 && typeof nodes[0].name === "string" && nodes[0].name.trim();
  if (named && named !== id) return named;
  const spaced = id
    .replace(/:/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_.-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return spaced ? spaced[0].toUpperCase() + spaced.slice(1) : id;
}
