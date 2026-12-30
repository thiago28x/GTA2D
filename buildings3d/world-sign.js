import * as THREE from "three";
import { signTrianglePositions } from "./sign-glyphs.js";
import { FACADE_FACES, facadeTrianglePositions } from "./facade-type.js";
export { FACADE_FACES } from "./facade-type.js";

const signGeometry = (text, width, height, depth, twoSided, compact, face) =>
  Object.hasOwn(FACADE_FACES, face)
    ? facadeTrianglePositions(text, width, height, depth, twoSided, face)
    : signTrianglePositions(text, width, height, depth, twoSided, compact);

export const WORLD_SIGN_LAYER = 2;
const pass = {
  uSignSceneDepth: { value: null },
  uSignViewport: { value: new THREE.Vector2(1, 1) },
  uSignPixelScale: { value: 1 },
  uSignDepthEnabled: { value: false },
};

export function setWorldSignDepth(depth, width, height, pixelScale = 1) {
  pass.uSignDepthEnabled.value = Boolean(depth);
  pass.uSignSceneDepth.value = depth;
  pass.uSignViewport.value.set(width, height);
  pass.uSignPixelScale.value = pixelScale;
}

function attachWorldDepth(material) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, pass);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D uSignSceneDepth;
        uniform vec2 uSignViewport;
        uniform float uSignPixelScale;
        uniform bool uSignDepthEnabled;`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        if (uSignDepthEnabled) {
          float worldDepth = texture2D(uSignSceneDepth, gl_FragCoord.xy / uSignViewport).r;
          // Base depth is sampled on the coarser world grid. Account for
          // the slope across one pixel on the panel without losing occlusion.
          float bias = max(0.000004, fwidth(gl_FragCoord.z) * uSignPixelScale * 0.84);
          if (gl_FragCoord.z > worldDepth + bias) discard;
        }`);
  };
  material.customProgramCacheKey = () => "world-sign-depth-v1";
}

const luminance = color => color.r * .2126 + color.g * .7152 + color.b * .0722;
export function signInk(background, preferred) {
  const bg = luminance(new THREE.Color(background));
  const ink = luminance(new THREE.Color(preferred));
  if ((Math.max(bg, ink) + .05) / (Math.min(bg, ink) + .05) >= 4.5) return preferred;
  const light = bg < .179;
  const fallback = light ? "#fff5dc" : "#101014";
  const l = luminance(new THREE.Color(fallback));
  return (Math.max(bg, l) + .05) / (Math.min(bg, l) + .05) >= 4.5
    ? fallback : light ? "#ffffff" : "#000000";
}

/** Opaque in-world lettering. No atlas, texture sampling, lighting mask or bloom. */
export function createSignLettering(text, width, height, {
  color = "#fff5dc", depth = .09, twoSided = false, compact = false, face,
} = {}) {
  const { label, verts } = signGeometry(text, width, height, depth, twoSided, compact, face);
  return makeSignMesh(label, verts, color);
}

/** Pack several lines into the same depth-tested lettering mesh. */
export function createSignLetteringBlock(lines, { color = "#fff5dc", depth = .09, twoSided = false } = {}) {
  const vertices = [], labels = [];
  for (const { text, width, height, y, aspect = 1, face } of lines) {
    const { label, verts } = signGeometry(text, width / aspect, height, depth, twoSided, true, face);
    labels.push(label);
    for (let i = 0; i < verts.length; i += 3) {
      vertices.push(verts[i] * aspect, verts[i+1] + y, verts[i+2]);
    }
  }
  return makeSignMesh(labels.join(" / "), vertices, color);
}

function makeSignMesh(label, verts, color) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  attachWorldDepth(mesh.material);
  mesh.layers.set(WORLD_SIGN_LAYER);
  mesh.name = "WorldSign:" + label;
  return mesh;
}

export function createSignPanel(text, width, height, {
  bgColor = "#252231", textColor = "#fff5dc", depth = .1, twoSided = false, compact = false, face,
} = {}) {
  const panel = new THREE.Group();
  const backing = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshBasicMaterial({ color: bgColor, toneMapped: false }));
  panel.add(backing, createSignLettering(text, width, height, {
    color: signInk(bgColor, textColor), depth: depth / 2 + .004, twoSided, compact, face,
  }));
  return panel;
}
