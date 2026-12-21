import { expect, test } from "bun:test";

test("the map editor has only one parking dialog and one parking manager binding", async () => {
  const html = await Bun.file(new URL("../../map-editor.html", import.meta.url)).text();
  expect([...html.matchAll(/\bid="parkingSpotsControls"/g)]).toHaveLength(1);
  expect(/<dialog id="parkingSpotsControls"(?:\s|>)/.test(html)).toBe(true);
  expect([...html.matchAll(/\bfunction refreshParkingSpotsUI\(/g)]).toHaveLength(1);
  expect([...html.matchAll(/\bparkingManager = createParkingSpotManager\(/g)]).toHaveLength(1);
  expect(html).toContain('root: parkingDialog, canvas, selectedParkingTarget');
  expect(html).toContain('$("openParkingFromInspector").onclick = openParkingManager');
});
