const fs = require("fs");
const path = require("path");
const htmlPath = "C:\\Users\\thiag\\Documents\\2027\\GTA2D\\map-editor.html";
const html = fs.readFileSync(htmlPath, "utf8");
const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
if (!match) {
  console.error("module script not found");
  process.exit(1);
}
const outPath = "C:\\Users\\thiag\\Documents\\2027\\GTA2D\\tmp\\editor-module.mjs";
fs.mkdirSync("C:\\Users\\thiag\\Documents\\2027\\GTA2D\\tmp", { recursive: true });
fs.writeFileSync(outPath, match[1]);
console.log("extracted", match[1].length, "chars");
