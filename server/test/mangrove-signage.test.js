import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);
const { buildMangroveSign, mangroveSignLayout } = await import("../../buildings3d/mangrove-signage.js");
const { WORLD_SIGN_LAYER } = await import("../../buildings3d/world-sign.js");
const { MANGROVE_ASSETS } = await import("../../shared/mangrove-assets.js");

const lum = color => color.r * .2126 + color.g * .7152 + color.b * .0722;

test("Mangrove Bay text fits each board with real contrast and no texture dependency", () => {
  const specs=Object.values(MANGROVE_ASSETS).filter(p=>p.sign && p.signStyle!=="mudlark");
  expect(specs).toHaveLength(13);
  for (const spec of specs) {
    const layout=mangroveSignLayout(spec);
    const node=buildMangroveSign(spec);
    const text=node.children.filter(mesh=>mesh.layers.isEnabled(WORLD_SIGN_LAYER));
    expect(text).toHaveLength(1);
    const mesh=text[0];
    expect(mesh.material.map).toBeNull();
    mesh.geometry.computeBoundingBox();
    const box=mesh.geometry.boundingBox;
    expect(box.min.x).toBeGreaterThan(-layout.width/2);
    expect(box.max.x).toBeLessThan(layout.width/2);
    expect(box.min.y).toBeGreaterThan(-layout.height/2);
    expect(box.max.y).toBeLessThan(layout.height/2);
    expect(box.min.z<0).toBe(spec.kind==="marker");
    const ink=lum(mesh.material.color), bg=lum(new THREE.Color(layout.bg));
    expect((Math.max(ink,bg)+.05)/(Math.min(ink,bg)+.05)).toBeGreaterThan(4.5);
    expect(mesh.name).toBe("WorldSign:"+layout.lines.map(l=>l.text).join(" / "));
  }
});

test("only the wayfinding and feature signs get special mounting", () => {
  expect(mangroveSignLayout(MANGROVE_ASSETS.marker).lines.map(l=>l.text)).toEqual(["DOCK","ROW"]);
  expect(mangroveSignLayout(MANGROVE_ASSETS.trailmark).width).toBeLessThan(2.4);
  expect(mangroveSignLayout(MANGROVE_ASSETS.tideglass).style).toBe("plaque");
  expect(mangroveSignLayout(MANGROVE_ASSETS.waterline).style).toBe("canopy");
  expect(mangroveSignLayout(MANGROVE_ASSETS.supply).lines).toHaveLength(1);
  expect(MANGROVE_ASSETS.stilt.sign).toBeUndefined();
  expect(MANGROVE_ASSETS.home.sign).toBeUndefined();
});
