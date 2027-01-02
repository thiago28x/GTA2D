import { watch } from "node:fs";
import { join } from "node:path";

const clientRoots = ["assets", "buildings3d", "cars3d", "css", "game3d", "js", "npcs3d", "shared", "data/island-maps"];
const clientRootFiles = new Set([
  "landing.html", "landing-i18n.js", "lobby.html", "lobby.js",
  "setup.html", "setup.js", "admin.html", "admin.js", "game.html", "map-editor.html", "attribution.js",
  "missions.html", "mission-studio.js", "mission-studio.css", "mission-studio-copy.js",
]);

function reloadScript(page) {
  return `<script>
  (() => {
    if (["landscapeGame", "missionStudioGame"].includes(window.frameElement?.id)) return;
    const page = ${JSON.stringify(page)};
    const protectedPage = ["/game.html", "/map-editor.html", "/cars.html", "/missions.html"].includes(page);
    let instanceId;
    function offerReload(message) {
      let button = document.getElementById("dev-update-ready");
      if (!button) {
        button = document.createElement("button");
        button.id = "dev-update-ready";
        button.type = "button";
        button.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647;border:1px solid #f8c63d;border-radius:5px;background:#152743;color:#fff4d1;padding:8px 12px;font:600 12px system-ui;cursor:pointer";
        button.onclick = () => location.reload();
        document.body.append(button);
      }
      button.textContent = message;
    }
    function handleReload({ data }) {
      const { files, serverId } = JSON.parse(data);
      if (serverId) {
        // An actual server restart shouldn't tear down the current scene or editor.
        if (instanceId && instanceId !== serverId && protectedPage) offerReload("Reload");
        instanceId = serverId;
        return;
      }
      const regionId = new URLSearchParams(location.search).get("regionId") || "vice-key-1";
      const applies = files.some((file) => {
        // Model Editor already applied its own furniture autosave; do not
        // interrupt another drag or reset the user's camera on every drop.
        if (page === "/models.html" && (file === "shared/interior-furniture-offsets-data.js" || file === "shared/exterior-furniture-offsets-data.js")) return false;
        if (file.startsWith("data/island-maps/")) {
          return page === "/map-editor.html" || (["/game.html", "/missions.html"].includes(page) && file === "data/island-maps/" + regionId + ".json");
        }
        if (file.startsWith("mission-studio")) return page === "/missions.html";
        if (file.endsWith(".html")) return "/" + file === page || (page === "/missions.html" && file === "game.html");
        if (file === "lobby.js" || file === "setup.js" || file === "admin.js") return "/" + file.replace(/\\.js$/, ".html") === page;
        if (file === "landing-i18n.js") return page === "/landing.html";
        if (file === "attribution.js" || file.startsWith("assets/") || file.startsWith("css/")) return true;
        return protectedPage || file === "game3d/auth.js" || file.startsWith("shared/");
      });
      if (!applies) return;
      if (protectedPage) offerReload("Reload");
      else location.reload();
    }
    // A persistent EventSource consumes an HTTP/1.1 socket per tab. Browsers
    // opening several editors can then queue even an ordinary lobby request.
    function connect() {
      const url = new URL("/__reload", location.href);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      const socket = new WebSocket(url);
      socket.onmessage = handleReload;
      socket.onclose = () => setTimeout(connect, 1500);
    }
    if (document.readyState === "complete") connect();
    else window.addEventListener("load", connect, { once: true });
  })();
</script>`;
}

export function createLocalReload(root) {
  const clients = new Set();
  const changed = new Set();
  const ready = JSON.stringify({ serverId: crypto.randomUUID() });
  let timer;
  const watchers = [".", ...clientRoots].flatMap((dir) => {
    try {
      return watch(join(root, dir), { persistent: false, recursive: dir !== "." }, (_event, filename) => {
        if (!filename) return;
        filename = filename.replaceAll("\\", "/");
        if (filename.split("/").some(part => part.startsWith("."))) return;
        if (dir === "." ? !clientRootFiles.has(filename) :
          !/\.(js|mjs|css|png|jpe?g|webp|svg|ico|json|woff2?|wav|ogg|mp3|glb|gltf)$/i.test(filename)) return;
        changed.add(dir === "." ? filename : `${dir}/${filename}`);
        clearTimeout(timer);
        timer = setTimeout(() => {
          const notice = JSON.stringify({ files: [...changed] });
          changed.clear();
          for (const client of clients) {
            try { client.send(notice); }
            catch { clients.delete(client); }
          }
        }, 125);
      });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return [];
    }
  });

  return {
    inject(html, path = "/landing.html") {
      const script = reloadScript(path);
      return html.includes("</body>") ? html.replace("</body>", `${script}</body>`) : html + script;
    },
    connect(client) {
      clients.add(client);
      client.send(ready);
    },
    disconnect(client) {
      clients.delete(client);
    },
    close() {
      clearTimeout(timer);
      for (const watcher of watchers) watcher.close();
      for (const client of clients) client.close(1001, "dev reload shutdown");
      clients.clear();
    },
  };
}
