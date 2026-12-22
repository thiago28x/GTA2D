export const MOONLIGHT = Object.freeze({
  id: "moonlight", name: "Moonlight", label: "Moonlight",
  length: 3.92, width: 1.605, height: 1.165, color: "#8bce1e",
});

export const MOONLIGHT_WING = Object.freeze([
  "moonlight-gt", "Moonlight GT wing", 4500, "Tall swept foil with twin silver uprights.",
]);

export const MOONLIGHT_WING_UPGRADE = `wing:${MOONLIGHT_WING[0]}`;

export function installedMoonlightWing(modelId, upgrades) {
  return modelId === MOONLIGHT.id && upgrades?.wing === MOONLIGHT_WING_UPGRADE ? MOONLIGHT_WING[0] : "stock";
}
