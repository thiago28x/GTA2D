// Run from anywhere with Bun: bun auto-shop/export-local.mjs [output.html]
// Only emits a static file. No app server, account state, or network services.
import { fileURLToPath } from "node:url";
const url = name => fileURLToPath(new URL(name, import.meta.url));
const script = await Bun.build({
  entrypoints: [url("./ui.js")], target: "browser", format: "iife", minify: true,
  plugins: [{
    name: "use vendored Three.js",
    setup(builder) {
      builder.onResolve({ filter: /^three$/ }, () => ({ path: url("../game3d/vendor/three.module.min.js") }));
    },
  }],
});
if (!script.success) throw new Error(script.logs.join("\n"));
const inline = (await script.outputs[0].text()).replace(/<\/script/gi, "<\\/script");
const css = await Bun.file(url("./shop.css")).text();
const license = (await Bun.file(url("../game3d/vendor/three-LICENSE.txt")).text()).replaceAll("--", "—");
const html = (await Bun.file(url("./index.html")).text())
  .replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, "")
  .replace('<link rel="stylesheet" href="./shop.css">', () => "<style>" + css + "</style>")
  .replace('<script type="module" src="./ui.js"></script>', () => "<!-- Bundled Three.js license:\n" + license + "\n-->\n<script>" + inline + "</script>");
const output = Bun.argv[2] || "Afterhours-Customs.html";
await Bun.write(output, html);
console.log("Wrote " + output);
