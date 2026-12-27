import { MOBILE_DRIVE_TUNING } from "../shared/mobile-drive-tuning.js";

const STORAGE_KEY = "turboVice.mobileDriving.v1";
const controls = {
  steering: ["mobileSteeringSensitivity", "mobileSteeringSensitivityValue"],
  acceleration: ["mobileAccelerationResponse", "mobileAccelerationResponseValue"],
};

export function normalizeMobileDriving(values) {
  return Object.fromEntries(Object.entries(MOBILE_DRIVE_TUNING).map(([key, spec]) => {
    const value = values?.[key];
    return [key, Number.isFinite(value)
      ? Math.max(spec.min, Math.min(spec.max, Math.round(value / spec.step) * spec.step))
      : spec.initial];
  }));
}

export function readMobileDriving(storage) {
  try { return normalizeMobileDriving(JSON.parse((storage ?? globalThis.localStorage).getItem(STORAGE_KEY))); }
  catch { return normalizeMobileDriving(); }
}

export function mountMobileDrivingSliders(panel, storage) {
  const values = readMobileDriving(storage);
  const render = () => {
    for (const [key, [id, output]] of Object.entries(controls)) {
      panel.querySelector("#" + id).value = String(values[key]);
      panel.querySelector("#" + output).value = values[key] + "%";
    }
  };
  const save = () => {
    try { (storage ?? globalThis.localStorage).setItem(STORAGE_KEY, JSON.stringify(values)); }
    catch { /* keep this session's settings */ }
  };
  for (const [key, [id]] of Object.entries(controls)) {
    const input = panel.querySelector("#" + id);
    const { min, max, step } = MOBILE_DRIVE_TUNING[key];
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.addEventListener("input", () => {
      Object.assign(values, normalizeMobileDriving({ ...values, [key]: input.valueAsNumber }));
      render();
      save();
    });
  }
  panel.querySelector("#resetMobileDrivingTuning").addEventListener("click", () => {
    Object.assign(values, normalizeMobileDriving());
    render();
    save();
  });
  render();
  return values;
}
