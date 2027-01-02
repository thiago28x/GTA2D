import { expect, test } from "bun:test";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import { createVehicleHud, getVehicleShortName } from "../../game3d/vehicle-hud.js";
import { createTouchActionHud } from "../../game3d/touch-action-hud.js";

function fakeUi() {
  const mutations = { text: 0, styles: 0, classes: 0, hidden: 0, attributes: 0, children: 0 };
  const doc = { createElement: () => node() };
  function node() {
    let text = "", css = "", hidden = true, children = [];
    const classes = new Set();
    const attrs = new Map();
    return {
      style: new Proxy({}, {
        set(object, key, value) { mutations.styles++; object[key] = value; return true; },
      }),
      classList: {
        toggle(key, present) {
          if (Boolean(present) === classes.has(key)) return;
          if (present) classes.add(key); else classes.delete(key);
          mutations.classes++;
        },
        remove(key) { if (classes.delete(key)) mutations.classes++; },
        contains: key => classes.has(key),
      },
      set textContent(value) { mutations.text++; text = String(value); children = []; },
      get textContent() { return children.length ? children.map(child => child.textContent).join("") : text; },
      set className(value) { mutations.classes++; css = value; },
      get className() { return css; },
      set hidden(value) { mutations.hidden++; hidden = value; },
      get hidden() { return hidden; },
      get firstElementChild() { return children[0] ?? null; },
      get lastElementChild() { return children.at(-1) ?? null; },
      getAttribute: key => attrs.get(key) ?? null,
      setAttribute(key, value) { mutations.attributes++; attrs.set(key, value); },
      replaceChildren(...nodes) { mutations.children++; children = nodes; text = ""; },
      ownerDocument: doc,
    };
  }
  return { node, mutations, writes: () => Object.values(mutations).reduce((sum, value) => sum + value, 0) };
}

test("vehicle HUD does zero repeated DOM writes or price formatting on unchanged frames", () => {
  const ui = fakeUi();
  const [card, name, healthFill, status, speed, unit] = Array.from({length: 6}, ui.node);
  let formatted = 0;
  const hud = createVehicleHud({ card, name, healthFill, status, speed, unit,
    displayPrice(value) { formatted++; return `$${value}`; } });
  const vehicle = { carId: "redHatchback", name: "obsolete", damage: { hp: 82, maxHp: 100, stage: "healthy" } };
  hud.updateVehicle(vehicle, true, 0, "en");
  hud.updateSpeed(10);
  expect(card.hidden).toBe(false);
  expect(name.textContent).toContain(VEHICLE_SPECS.redHatchback.name);
  expect(getVehicleShortName(vehicle)).toBe(VEHICLE_SPECS.redHatchback.name.split(" ")[0]);
  expect(healthFill.style.width).toBe("82%");
  // Label is damage taken (100 - hp%), so 82% HP reads DMG 18%, green.
  expect(status.textContent).toBe("DMG 18%");
  expect(healthFill.style.background).toContain("#63c41f");
  expect(speed.textContent).toBe("24");
  expect(unit.textContent).toBe("MPH");
  const before = ui.writes();
  for (let i = 1; i <= 60; i++) {
    hud.updateVehicle(vehicle, true, i * 16, "en");
    hud.updateSpeed(10);
  }
  expect(ui.writes() - before).toBe(0);
  expect(formatted).toBe(1);
});

test("vehicle HUD preserves entry flash, warning colors, localization, and modal exits", () => {
  const ui = fakeUi();
  const [card, healthFill, status] = Array.from({length: 3}, ui.node);
  let language = "en";
  const hud = createVehicleHud({ card, healthFill, status,
    translate: source => language === "en" ? source : `PT: ${source}` });
  const vehicle = { name: "fixture", damage: { hp: 32, maxHp: 100, stage: "smoke" } };
  hud.updateVehicle(vehicle, false, 0, language);
  expect(card.hidden).toBe(false);
  expect(status.className).toBe("vehicle-hud-stage warn");
  hud.updateVehicle(vehicle, false, 9999, language);
  expect(card.hidden).toBe(false);
  hud.updateVehicle(vehicle, false, 10000, language);
  expect(card.hidden).toBe(true);
  vehicle.damage = { hp: 7, maxHp: 100, stage: "burning" };
  hud.updateVehicle(vehicle, false, 11000, language);
  expect(card.hidden).toBe(false);
  expect(status.className).toBe("vehicle-hud-stage danger");
  expect(status.textContent).toBe("ON FIRE! F TO BAIL");
  expect(healthFill.style.width).toBe("7%");
  language = "pt";
  hud.updateVehicle(vehicle, false, 11001, language);
  expect(status.textContent).toBe("PT: ON FIRE! F TO BAIL");
  hud.updateVehicle(null, false, 12000, language);
  expect(card.hidden).toBe(true);
  vehicle.damage = { hp: 92, maxHp: 100, stage: "healthy" };
  hud.updateVehicle(vehicle, false, 13000, language);
  expect(card.hidden).toBe(false);
  expect(status.className).toBe("vehicle-hud-stage");
  // DMG thresholds drive label + fill color: green <=20%, yellow >20%, red >80%.
  language = "en";
  const at = (hp, stage) => { vehicle.damage = { hp, maxHp: 100, stage }; hud.updateVehicle(vehicle, true, 14000 + hp, language); };
  at(100, "intact");
  expect(status.textContent).toBe("DMG 0%");
  expect(healthFill.style.width).toBe("100%");
  expect(healthFill.style.background).toContain("#63c41f");
  at(80, "intact");
  expect(status.textContent).toBe("DMG 20%");
  expect(status.className).toBe("vehicle-hud-stage");
  expect(healthFill.style.background).toContain("#63c41f");
  at(79, "intact");
  expect(status.textContent).toBe("DMG 21%");
  expect(status.className).toBe("vehicle-hud-stage warn");
  expect(healthFill.style.background).toContain("#ffc61a");
  at(20, "heavy_smoke");
  expect(status.textContent).toBe("DMG 80%");
  expect(status.className).toBe("vehicle-hud-stage warn");
  expect(healthFill.style.background).toContain("#ffc61a");
  at(19, "heavy_smoke");
  expect(status.textContent).toBe("DMG 81%");
  expect(status.className).toBe("vehicle-hud-stage danger");
  expect(healthFill.style.background).toContain("#e83a2a");
});

test("touch action updates once, preserves vehicle children, and labels nonvehicle prompts", () => {
  const ui = fakeUi();
  const button = ui.node();
  let language = "en";
  const action = createTouchActionHud(button, source => language === "en" ? source : `PT: ${source}`);
  action.prompt("ENTER Coupe", "ENTER: Coupe", "Coupe", language);
  expect(button.classList.contains("vehicle-available")).toBe(true);
  expect(button.firstElementChild.textContent).toBe("ENTER");
  expect(button.lastElementChild.textContent).toBe("Coupe");
  const before = ui.writes();
  for (let i = 0; i < 60; i++) action.prompt("ENTER Coupe", "ENTER: Coupe", "Coupe", language);
  expect(ui.writes() - before).toBe(0);
  language = "pt";
  action.prompt("ENTER Coupe", "ENTER: Coupe", "Coupe", language);
  expect(button.firstElementChild.textContent).toBe("PT: ENTER");
  expect(button.getAttribute("aria-label")).toBe("PT: ENTER: Coupe");
  action.prompt("NEXT", null, null, language);
  expect(button.firstElementChild).toBeNull();
  expect(button.classList.contains("vehicle-available")).toBe(false);
  expect(button.getAttribute("aria-label")).toBe("PT: NEXT");
  action.prompt("ENTER", null, "Bob’s Garage", language, {vehicle:false});
  expect(button.classList.contains("vehicle-available")).toBe(false);
  expect(button.getAttribute("aria-label")).toBe("PT: ENTER · Bob’s Garage");
  action.default(false);
  expect(button.hidden).toBe(true);
  action.default(true);
  expect(button.hidden).toBe(false);
  expect(button.textContent).toBe("PT: EXIT");
});
