// One simple outdoor parking space in front of the Gulfstream. Local metres;
// the renderer and deed garage spawn use these same coordinates.
export const GULFSTREAM_PARKING = Object.freeze({
  x: -2.9, z: 6.5, width: 3.4, depth: 6.4, accessZ: 4,
});
export function homeStorageKind(modelId) {
  return modelId === "trailer_gulfstream" ? "outdoor" : "garage";
}
