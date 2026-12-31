import { spec as maravilla } from "./estate-maravilla.js";
import { spec as magnolia } from "./estate-magnolia.js";
import { spec as azulejo } from "./estate-azulejo.js";
import { spec as tidelens } from "./estate-tidelens.js";
import { spec as aurelia } from "./estate-aurelia.js";

const ESTATES = { maravilla, magnolia, azulejo, tidelens, aurelia };

export function luxuryEstateSpec(recipe) {
  return recipe?.archetype === "mansion" ? ESTATES[recipe.mansion?.design] : undefined;
}

export function luxuryGarageParts(spec) {
  const garage = spec.parts.find(p => p.role === "garage");
  const w = (garage.w - 1.08) / 2;
  const x = (w + .42) / 2;
  return [{ x: -x, w, h: 2.38 }, { x, w, h: 2.38 }];
}

export function luxuryEstateFootprint(spec, scale = 1) {
  // The yard and open porch are not walls; roof-only/elevated masses aren't
  // ground obstacles unless they also have a lower structural part.
  const wallT = 0.28;
  const parts = [];
  for (const p of spec.parts) {
    if (p.role === "porch" || p.baseY >= 3.1) continue;
    const { x, z, w, d, role } = p;
    if (role === "garage") {
      // Hollow 3-wall garage collider (open front) so players can drive inside.
      parts.push(
        { x: (x - w / 2 + wallT / 2) * scale, z: z * scale, halfW: wallT * scale / 2, halfD: d * scale / 2, heading: 0 },
        { x: (x + w / 2 - wallT / 2) * scale, z: z * scale, halfW: wallT * scale / 2, halfD: d * scale / 2, heading: 0 },
        { x: x * scale, z: (z - d / 2 + wallT / 2) * scale, halfW: w * scale / 2, halfD: wallT * scale / 2, heading: 0 },
      );
    } else {
      parts.push({ x: x * scale, z: z * scale, halfW: w * scale / 2, halfD: d * scale / 2, heading: 0 });
    }
  }
  const minZ = Math.min(...parts.map(p => p.z - p.halfD));
  const maxZ = Math.max(...parts.map(p => p.z + p.halfD));
  const halfW = Math.max(...parts.map(p => Math.abs(p.x) + p.halfW));
  const garage = spec.parts.find(p => p.role === "garage");
  const near = garage.z + garage.d / 2 + .015, far = spec.lot[1] / 2 - .60;
  for (const {x,z,w,d} of spec.obstacles ?? []) {
    parts.push({x:x*scale,z:z*scale,halfW:w*scale/2,halfD:d*scale/2,heading:0});
  }
  // These support feet and stop vehicles, but don't expand the building envelope.
  for (const {x,z,w,d,top} of spec.surfaces ?? []) {
    parts.push({x:x*scale,z:z*scale,halfW:w*scale/2,halfD:d*scale/2,heading:0,walkY:top*scale});
  }
  return {
    parts, halfW, halfD: (maxZ - minZ) / 2, offsetZ: (maxZ + minZ) / 2,
    garageDrive: { x: garage.x * scale, z: (near + far) * scale / 2,
      halfW: (garage.w / 2 - .23) * scale, halfD: (far - near) * scale / 2, heading: 0 },
  };
}
