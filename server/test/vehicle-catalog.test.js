import { describe, expect, test } from "bun:test";
import {
  VEHICLE_IDS,
  VEHICLE_SPECS,
  formatVehiclePrice,
  getVehicleSpec,
  isHeavyVehicle,
  isPremiumVehicle,
  pickWeightedVehicle,
  rollVehiclePaletteColor,
} from "../../shared/vehicle-catalog.js";
import { pickVehicleForParkingSpot } from "../../shared/parking-spots.js";
import { stepVehicle } from "../../shared/vehicle-physics.js";
import { VehicleSuspension } from "../../game3d/suspension.js";

function seededRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe("Vehicle catalog & rarity", () => {
  test("every vehicle has a unique parody name and a $ price; 90s Brazilian cars are super cheap", () => {
    const names = VEHICLE_IDS.map((id) => getVehicleSpec(id).name);
    expect(new Set(names).size).toBe(VEHICLE_IDS.length);
    for (const id of VEHICLE_IDS) {
      const spec = getVehicleSpec(id);
      expect(spec.name.length).toBeGreaterThan(2);
      // Any car can spawn in any color, so no color-led display names.
      expect(spec.name).not.toMatch(/^(Red|Blue|Tan|Slate|Silver|Yellow|Brown|Lime|Orange)\b/);
      if (isPremiumVehicle(id)) {
        expect(spec.price).toBeNull();
        continue;
      }
      expect(Number.isInteger(spec.price)).toBe(true);
      expect(spec.price).toBeGreaterThan(0);
    }

    const brazilian = [
      "unoMille", "golQuadrado", "corsaWind", "brasilia", "kombi", "chevette",
      "opalaDiplomata", "monza", "palio", "logan", "saveiro", "fiorino",
    ];
    for (const id of brazilian) {
      expect(getVehicleSpec(id).price).toBeLessThan(getVehicleSpec("redHatchback").price);
      expect(getVehicleSpec(id).price).toBeLessThanOrEqual(2500);
    }
    expect(getVehicleSpec("chevette").price).toBeLessThan(getVehicleSpec("corsaWind").price);
    // Price ladder tops out at the hypercar.
    const prices = VEHICLE_IDS.map((id) => getVehicleSpec(id).price);
    expect(Math.max(...prices)).toBe(getVehicleSpec("bugattiHypercar").price);

    expect(formatVehiclePrice(750)).toBe("$750");
    expect(formatVehiclePrice(1100)).toBe("$1,100");
    expect(formatVehiclePrice(2900000)).toBe("$2,900,000");
    expect(formatVehiclePrice(0)).toBe("");
    expect(formatVehiclePrice(undefined)).toBe("");
  });

  test("defines all 111 vehicles with valid physics, mass, HP, and suspension fields", () => {
    expect(VEHICLE_IDS.length).toBe(111);
    const editorOnlyRides = [
      "barge3500", "pityCruiser", "astroNah", "virtueSignal",
      "screaminChicken", "townBarge", "hoaEnforcer", "wakeComplaint",
    ];
    expect(VEHICLE_IDS).toEqual(expect.arrayContaining(editorOnlyRides));
    for (const id of editorOnlyRides) expect(getVehicleSpec(id).pools).toEqual([]);
    for (const id of VEHICLE_IDS) {
      const spec = getVehicleSpec(id);
      expect(spec.id).toBe(id);
      expect(spec.maxSpeed).toBeGreaterThan(5);
      expect(spec.reverseMax).toBeLessThan(0);
      expect(spec.accel).toBeGreaterThan(3);
      expect(spec.brakeDecel).toBeGreaterThan(8);
      expect(spec.turnRate).toBeGreaterThan(1);
      expect(spec.mass).toBeGreaterThan(0.15);
      expect(spec.maxHp).toBeGreaterThanOrEqual(180);
      expect(spec.npcMaxHp).toBeLessThan(spec.maxHp);
      expect(spec.trafficCruiseSpeed).toBeLessThan(spec.maxSpeed);
      if (spec.pools.length) expect(spec.rarityWeight).toBeGreaterThan(0);
      else expect(spec.rarityWeight).toBeGreaterThanOrEqual(0);
      expect(spec.suspension).toBeDefined();

      // Verify full compatibility with stepVehicle. The helicopter is the
      // exception: W is pitch, so on skids it correctly does not move.
      const state = { x: -6, z: 2.2, heading: Math.PI * 0.5, speed: 0 };
      const res = stepVehicle(state, { up: true }, 0.05, [], spec);
      expect(res.collided).toBe(false);
      if (spec.id === "helicopter") {
        expect(state.speed).toBe(0);
        expect(state.x).toBe(-6);
      } else {
        expect(state.speed).toBeGreaterThan(0);
        expect(state.x).toBeGreaterThan(-6);
      }
    }
  });

  test("tank, monster truck, and famous icon cars never spawn in normal city pools; boats stay in water", () => {
    const famousIconCars = [
      "deloreanTimeMachine", "mysteryMachine", "ectoWagon", "batmobile66",
      "kittTransAm", "jurassicJeep", "aTeamVan", "mach5", "flintstoneCar",
      "testarossaVice", "hippieBus", "donkCaprice", "conchTrain", "cybertruck",
      "countachWing", "shelbyCobra", "gt40Gulf", "ae86Tofu", "r34Skyline",
      "beanMini",
    ];
    for (const pool of ["all", "traffic", "commercial", "residential", "roadside"]) {
      const rng = seededRng(777);
      for (let i = 0; i < 4000; i++) {
        const picked = pickWeightedVehicle(rng, { pool });
        expect(["tank", "monsterTruck", "barge3500", "jetSki", "speedboat", "sailboat", "helicopter", ...famousIconCars, "astroNah", "virtueSignal", "screaminChicken"]).not.toContain(picked.modelId);
      }
    }
    const rng = seededRng(99);
    const special = new Set();
    for (let i = 0; i < 200; i++) special.add(pickWeightedVehicle(rng, { pool: "special" }).modelId);
    expect(special).toEqual(new Set(["tank", "monsterTruck", ...famousIconCars]));
  });


  test("every watercraft and water-pool vehicle has 7-9 spawn colors, default first", () => {
    const waterIds = VEHICLE_IDS.filter((id) => {
      const spec = getVehicleSpec(id);
      return spec.category === "watercraft" || spec.pools.includes("water");
    });
    expect(waterIds.sort()).toEqual([
      "airboat", "goose", "jetSki", "pierPressure", "sailboat",
      "seaplane", "slipHappens", "speedboat", "wakeComplaint",
    ]);
    for (const id of waterIds) {
      const { palettes } = getVehicleSpec(id);
      expect(palettes.length).toBeGreaterThanOrEqual(7);
      expect(palettes.length).toBeLessThanOrEqual(9);
      expect(palettes[0]).toBeNull(); // builder default stays the signature look
      expect(new Set(palettes).size).toBe(palettes.length);
      for (const color of palettes.slice(1)) expect(color).toMatch(/^#[0-9a-f]{6}$/);
    }
    // Jet skis keep their original alt colors, just gain more.
    expect(getVehicleSpec("jetSki").palettes).toContain("#e8452c");
    expect(getVehicleSpec("jetSki").palettes).toContain("#f2b705");
    expect(getVehicleSpec("wakeComplaint").palettes).toContain("#18a8c8");
    expect(getVehicleSpec("wakeComplaint").palettes).toContain("#7c3aed");
  });

  test("palette roll is ~55% default and reaches every alt color", () => {
    for (const id of ["airboat", "jetSki", "speedboat", "sailboat", "wakeComplaint",
      "slipHappens", "pierPressure", "seaplane", "goose"]) {
      const spec = getVehicleSpec(id);
      const rng = seededRng(1234);
      const counts = new Map();
      const draws = 9000;
      for (let i = 0; i < draws; i++) {
        const color = rollVehiclePaletteColor(spec, rng);
        counts.set(color, (counts.get(color) || 0) + 1);
      }
      // Default = 55% outright + its share of the 45% uniform re-roll.
      const defaultShare = (counts.get(null) || 0) / draws;
      expect(defaultShare).toBeGreaterThan(0.55);
      expect(defaultShare).toBeLessThan(0.68);
      for (const color of spec.palettes.slice(1)) {
        expect(counts.get(color) || 0).toBeGreaterThan(draws * 0.02);
      }
    }
  });

  test("water parking spots and moored-boat picks spawn random colors", () => {
    const rng = seededRng(555);
    const spotColors = new Set(), mooredColors = new Set();
    for (let i = 0; i < 3000; i++) {
      const picked = pickVehicleForParkingSpot(rng, { allowedCategories: ["watercraft"], allowedModels: [] });
      expect(getVehicleSpec(picked.modelId).category).toBe("watercraft");
      expect(getVehicleSpec(picked.modelId).palettes).toContain(picked.colorHex);
      spotColors.add(picked.colorHex);
      const moored = pickWeightedVehicle(rng, { pool: "water", category: "watercraft" });
      expect(getVehicleSpec(moored.modelId).palettes).toContain(moored.colorHex);
      mooredColors.add(moored.colorHex);
    }
    expect(spotColors.size).toBeGreaterThan(10);
    expect(mooredColors.size).toBeGreaterThan(10);
    // Yacht/wake berths are explicit-model spots; they roll through the same picker.
    for (const id of ["slipHappens", "pierPressure", "wakeComplaint", "seaplane", "goose"]) {
      const colors = new Set();
      for (let i = 0; i < 600; i++) {
        colors.add(pickVehicleForParkingSpot(rng, { allowedCategories: [], allowedModels: [id] }).colorHex);
      }
      expect(colors.size).toBeGreaterThan(4);
    }
  });

  test("utility vans and heavy trucks feel noticeably slower and heavier than regular and sports cars", () => {
    const sedan = getVehicleSpec("tanCompactSedan");
    const sport = getVehicleSpec("bugattiHypercar");

    for (const heavyId of ["cargoVan", "iceCreamTruck", "towTruck", "garbageTruck", "cityBus"]) {
      const heavy = getVehicleSpec(heavyId);
      expect(isHeavyVehicle(heavyId)).toBe(true);
      expect(heavy.mass).toBeGreaterThan(sedan.mass);
      expect(heavy.maxSpeed).toBeLessThan(sedan.maxSpeed);
      expect(heavy.accel).toBeLessThan(sedan.accel);
      expect(heavy.turnRate).toBeLessThan(sedan.turnRate);
      expect(heavy.maxSpeed).toBeLessThan(sport.maxSpeed * 0.6);
    }
  });

  test("rarity weighting spawns common cars far more often than rare exotics and hypercars", () => {
    const rng = seededRng(2027);
    const counts = new Map();
    const draws = 5000;
    for (let i = 0; i < draws; i++) {
      const picked = pickWeightedVehicle(rng, { pool: "traffic" });
      counts.set(picked.modelId, (counts.get(picked.modelId) || 0) + 1);
    }

    const common = (counts.get("redHatchback") || 0) + (counts.get("tanCompactSedan") || 0);
    const rare = (counts.get("bugattiHypercar") || 0) + (counts.get("orangeSupercar") || 0);

    expect(common).toBeGreaterThan(rare * 8);
    expect(counts.get("bugattiHypercar") || 0).toBeGreaterThan(0);
    expect(counts.get("bugattiHypercar") || 0).toBeLessThan(draws * 0.025);
  });

  test("VehicleSuspension tilts sideways on steering and pitches nose-down on braking", () => {
    const susp = new VehicleSuspension(VEHICLE_SPECS.brownSUV.suspension);

    // Accelerate from standstill -> positive pitch (squat back / nose up)
    let pose = { pitch: 0, roll: 0, bounceY: 0 };
    for (let i = 0; i < 12; i++) {
      pose = susp.update(0.03, { speed: i * 1.1, prevSpeed: Math.max(0, (i - 1) * 1.1), steer: 0, throttle: 1, brake: false });
    }
    expect(pose.pitch).toBeGreaterThan(0.02);

    // Hard left steer at speed -> positive body roll (leans right)
    for (let i = 0; i < 16; i++) {
      pose = susp.update(0.03, { speed: 16, prevSpeed: 16, steer: 1, throttle: 1, brake: false });
    }
    expect(pose.roll).toBeGreaterThan(0.05);

    // Hard brake -> negative pitch (nose dive)
    for (let i = 0; i < 12; i++) {
      pose = susp.update(0.03, { speed: Math.max(0, 16 - i * 1.4), prevSpeed: 16 - (i - 1) * 1.4, steer: 0, throttle: 0, brake: true });
    }
    expect(pose.pitch).toBeLessThan(-0.04);
  });
});
