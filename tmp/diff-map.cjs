const fs = require("fs");
function readJson(p) {
  let raw = fs.readFileSync(p);
  const s = raw.toString("utf8").replace(/^\u00A0/, ""); // strip BOM
  return JSON.parse(s);
}
const pristine = readJson("C:\\Users\\thiag\\Documents\\2027\\GTA2D\\pristine-vice-key-1.json");
const current = readJson("C:\\Users\\thiag\\Documents\\2027\\GTA2D\\data\\island-maps\\vice-key-1.json");
console.log("current overrides count:", current.ground?.overrides?.length);
console.log("pristine overrides count:", pristine.ground?.overrides?.length);
