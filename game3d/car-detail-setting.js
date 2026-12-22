// Player setting: HD (detailed show) car models vs low-poly street models.
// On (default): the 12 cars with detailed models swap to HD up close, and
// dealer/respray previews use them. Off: low-poly models everywhere.
const KEY = "viceKeyHdCarsV1";
let enabled = true;
try { enabled = localStorage.getItem(KEY) !== "false"; } catch { /* storage blocked */ }

export function hdCarsEnabled() {
  return enabled;
}

export function setHdCarsEnabled(value) {
  enabled = Boolean(value);
  try { localStorage.setItem(KEY, String(enabled)); } catch { /* keep session setting */ }
  return enabled;
}
