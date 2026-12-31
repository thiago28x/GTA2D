import * as THREE from "three";

const INTERIOR_BACKGROUND = new THREE.Color("#17171d");

// A room with an authored world sky supplies its own backdrop and sky system.
export function interiorAtmosphere(atmosphere) {
  if (atmosphere?.worldSky) return atmosphere;
  return { ...atmosphere, background: INTERIOR_BACKGROUND };
}
