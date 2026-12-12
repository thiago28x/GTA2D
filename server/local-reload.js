import { watch } from "node:fs";
import { join } from "node:path";

const reloadScript = `<script>
  (() => {
    const events = new EventSource("/__reload");
    let connected = false;
    events.onopen = () => {
      if (connected) location.reload();
      connected = true;
    };
    events.onmessage = () => location.reload();
  })();
</script>`;

export function createLocalReload(root) {
  const clients = new Set();
  const encoder = new TextEncoder();
  const directories = [".", "assets", "assets/buildings", "buildings3d",
    "buildings3d/archetypes", "cars3d", "npcs3d", "game3d", "shared"];
  let timer;
  const watchers = directories.flatMap((dir) => {
    try {
      return watch(join(root, dir), { persistent: false }, (_event, filename) => {
        if (!filename || filename.startsWith(".") || !/\.(html|js|css|png|jpg|json)$/i.test(filename)) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          const notice = encoder.encode("data: reload\n\n");
          for (const client of clients) {
            try {
              client.enqueue(notice);
            } catch {
              clients.delete(client);
            }
          }
        }, 100);
      });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return [];
    }
  });

  return {
    inject(html) {
      return html.includes("</body>") ? html.replace("</body>", `${reloadScript}</body>`) : html + reloadScript;
    },
    subscribe(signal) {
      let client;
      const remove = () => {
        signal.removeEventListener("abort", remove);
        clients.delete(client);
      };
      const stream = new ReadableStream({
        start(controller) {
          client = controller;
          clients.add(client);
          signal.addEventListener("abort", remove, { once: true });
          client.enqueue(encoder.encode(": connected\n\n"));
        },
        cancel: remove,
      });
      return new Response(stream, {
        headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" },
      });
    },
    close() {
      clearTimeout(timer);
      for (const watcher of watchers) watcher.close();
      for (const client of clients) client.close();
      clients.clear();
    },
  };
}
