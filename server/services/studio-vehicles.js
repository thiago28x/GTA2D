import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import { missionCarName } from "../../shared/story-workshop.js";
import { DOCKSIDE_CAR_COLOR, DOCKSIDE_CAR_ID } from "../../shared/dockside-playtest.js";
import { DOCKSIDE_BIKE, DOCKSIDE_BIKE_PAINTS } from "../../shared/dockside-bikes.js";
import { DEPOT_CAB_PAINT } from "../../shared/room-taxi-depot.js";
import { ESCORT_CAR_MODEL, ESCORT_CAR_PAINT } from "../../shared/room-mission-escort.js";

// Project only the models in this story. Keep requirements separate from
// vehicles spawned alongside the player and from arbitrary checkpoint cars.
export function studioVehicles(missions) {
  const models = Object.create(null), jobs = Object.create(null);
  for (const mission of missions) {
    const steps = Object.create(null);
    const depot = mission.steps[0]?.modifiers?.depotCab;
    for (const step of mission.steps) {
      const mods = step.modifiers ?? {};
      const add = (id, role, ...paints) => {
        if (id && !models[id]) {
          const { name, category, price, maxSpeed, accel, maxHp } = VEHICLE_SPECS[id];
          models[id] = { name, category, price, maxSpeed, accel, maxHp };
        }
        (steps[step.id] ??= []).push({ id, role, paints: paints.filter(Boolean) });
      };
      if (mods.docksideStage && step.mode === "vehicle") {
        add(DOCKSIDE_CAR_ID, "Loaner", "#" + DOCKSIDE_CAR_COLOR.toString(16).padStart(6, "0"));
        if (mods.docksideStage === "delivery") add(DOCKSIDE_BIKE, "Pursuers", ...DOCKSIDE_BIKE_PAINTS);
      } else if (mods.repairedEscortCar) {
        add(ESCORT_CAR_MODEL, "Repaired car", ESCORT_CAR_PAINT);
      } else if (step.vehicleModel) {
        add(step.vehicleModel, depot ? "Assigned cab" : mods.travisStage === "return" ? "Repainted" : "Required",
          step.vehiclePaint ?? (depot ? DEPOT_CAB_PAINT : null));
      } else if (step.mode === "vehicle") {
        add(null, step.vehicleKind === "roadCar" ? "Any road car" : "Any vehicle");
      }
      if (mods.escort) add(ESCORT_CAR_MODEL, "Escort", ESCORT_CAR_PAINT);
    }
    jobs[mission.id] = { car: missionCarName(mission), steps };
  }
  return { models, jobs };
}
