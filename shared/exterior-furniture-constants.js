export const EXTERIOR_FURNITURE_ROUTE = "/__save-exterior-furniture";
export const EXTERIOR_FURNITURE_SOURCE = "shared/exterior-furniture-offsets-data.js";
export const EXTERIOR_FURNITURE_PREFIX = "// Shared authored exterior furniture translations in metres. Written by Model Editor.\nexport default ";
export const EMPTY_EXTERIOR_OFFSET = Object.freeze([0, 0]);
export const exteriorRotY = value => (Array.isArray(value) && Number.isFinite(value[2]) ? value[2] : 0);
export const normalizeExteriorOffset = (x, z, rotY = 0) => {
  const rx = Math.round(x * 100) / 100;
  const rz = Math.round(z * 100) / 100;
  let r = rotY % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  r = Math.round(r * 100) / 100;
  return r === 0 ? [rx, rz] : [rx, rz, r];
};
export const sameExteriorOffset = (a, b) =>
  a[0] === b[0] && a[1] === b[1] && exteriorRotY(a) === exteriorRotY(b);
export const validExteriorKey = key => typeof key === "string" && /^[A-Za-z0-9_:-]{1,96}$/.test(key);
export const validExteriorPropId = id => typeof id === "string" && /^[A-Za-z0-9_.:-]{1,96}$/.test(id);
export const validExteriorOffset = value => Array.isArray(value) && (value.length === 2 || value.length === 3) &&
  Number.isFinite(value[0]) && Math.abs(value[0]) <= 64 && Math.round(value[0] * 100) / 100 === value[0] &&
  Number.isFinite(value[1]) && Math.abs(value[1]) <= 64 && Math.round(value[1] * 100) / 100 === value[1] &&
  (value.length === 2 || (Number.isFinite(value[2]) && Math.abs(value[2]) <= Math.PI * 2 + 0.01 && Math.round(value[2] * 100) / 100 === value[2]));
export const roundExteriorCm = n => Math.round(n * 100) / 100;

export const EXTERIOR_DUP_SEP = "__dup";
export function parseExteriorDupId(id) {
  if (typeof id !== "string") return null;
  const idx = id.lastIndexOf(EXTERIOR_DUP_SEP);
  if (idx <= 0) return null;
  const num = id.slice(idx + EXTERIOR_DUP_SEP.length);
  if (!/^[1-9]\d*$/.test(num)) return null;
  return { sourceId: id.slice(0, idx), index: Number(num) };
}
export function exteriorBaseId(id) {
  return parseExteriorDupId(id)?.sourceId ?? id;
}
export function nextExteriorDupId(id, existingIds) {
  const sourceId = exteriorBaseId(id);
  let n = 1;
  while (existingIds.has(`${sourceId}${EXTERIOR_DUP_SEP}${n}`)) n++;
  return `${sourceId}${EXTERIOR_DUP_SEP}${n}`;
}
