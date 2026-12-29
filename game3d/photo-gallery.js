// Images never leave this origin's IndexedDB. Collection receipts stay server-owned.
export const GALLERY_LIMIT = 60;
const DB_NAME = "tv-local-photos-v1";
export function createPhotoStore(profileId, indexedDB = globalThis.indexedDB) {
  const owner = String(profileId || "guest");
  let database;
  function open() {
    if (!database) database = new Promise((resolve, reject) => {
      if (!indexedDB) return reject(new Error("Local photo storage unavailable"));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore("photos", { keyPath: "id" });
        store.createIndex("owner", "owner");
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Local photo storage blocked"));
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); database = undefined; };
        resolve(db);
      };
    }).catch(error => { database = undefined; throw error; });
    return database;
  }
  async function transact(mode, operation) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("photos", mode);
      let value;
      tx.oncomplete = () => resolve(value);
      tx.onabort = tx.onerror = () => reject(tx.error || new Error("Local photo storage failed"));
      operation(tx.objectStore("photos"), result => { value = result; });
    });
  }
  return {
    list: () => transact("readonly", (store, done) => {
      const request = store.index("owner").getAll(owner);
      request.onsuccess = () => done(request.result.sort((a, b) => b.takenAt - a.takenAt || b.id.localeCompare(a.id)));
    }),
    async save({ blob, itemId, takenAt = Date.now() }) {
      if (!(blob instanceof Blob) || !blob.size || blob.size > 1024 * 1024 || !/^image\/(jpeg|webp)$/.test(blob.type)) throw new Error("Invalid local photograph");
      const photo = { id: crypto.randomUUID(), owner, blob, itemId, takenAt };
      await transact("readwrite", store => {
        // Read and prune inside the write transaction, including concurrent tabs.
        store.add(photo);
        const request = store.index("owner").getAll(owner);
        request.onsuccess = () => {
          const rows = request.result.sort((a, b) => b.takenAt - a.takenAt || b.id.localeCompare(a.id));
          for (const row of rows.slice(GALLERY_LIMIT)) store.delete(row.id);
        };
      });
      return photo;
    },
  };
}

// Apply the camera mask after gameplay has decided visibility. Restore that
// decision after drawing so boarding, respawns and other views keep ownership.
export function renderCameraScene(renderer, playerGroup, cameraOpen, beforeRender = () => {}) {
  const visible = playerGroup.visible;
  if (cameraOpen) playerGroup.visible = false;
  try {
    beforeRender(); // Contact shadows must see the same hidden player.
    renderer.render();
  } finally {
    playerGroup.visible = visible;
  }
}

// Copy immediately after rendering: WebGL's default drawing buffer is discarded
// between frames. No preserveDrawingBuffer cost is added to normal gameplay.
export function captureGalleryImage(renderer) {
  renderer.render();
  const source = renderer.canvas;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 960 / Math.max(source.width, source.height));
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Photo capture failed")), "image/jpeg", .82));
}

export function createPhotoGallery({ store, el, button, ui, itemName }) {
  let host, generation = 0, urls = [];
  function unmount() {
    generation++;
    for (const url of urls) URL.revokeObjectURL(url);
    urls = []; host = null;
  }
  async function mount(parent) {
    unmount(); host = parent;
    const current = generation;
    parent.replaceChildren(el("p", "dockside-note", ui("Loading photos…")));
    try {
      const photos = await store.list();
      if (generation !== current || host !== parent) return;
      const note = el("details", "phone-gallery-storage");
      const summary = el("summary", "", ui("On this device · Latest 60"));
      summary.setAttribute("aria-label", ui("Photo storage details"));
      note.append(summary, el("p", "", ui("Saved on this device only. Clearing browser data removes photos. Latest 60 kept.")));
      const grid = el("div", "phone-gallery-grid");
      const detail = el("div", "phone-gallery-detail"); detail.hidden = true;
      parent.replaceChildren(note, grid, detail);
      if (!photos.length) grid.append(el("p", "dockside-empty", ui("No photos yet. Use Phone → Camera to take a photo.")));
      for (const photo of photos) {
        const url = URL.createObjectURL(photo.blob); urls.push(url);
        const name = photo.itemId ? itemName(photo.itemId) : ui("Photo");
        const tile = button("phone-gallery-tile", "");
        const image = el("img", ""); image.src = url; image.alt = name; image.loading = "lazy";
        tile.append(image, el("strong", "", name));
        tile.onclick = () => {
          const back = button("dockside-btn", ui("Back to gallery"));
          back.onclick = () => { detail.hidden = true; grid.hidden = false; tile.focus(); };
          const large = el("img", ""); large.src = url; large.alt = name;
          const date = el("time", "", new Date(photo.takenAt).toLocaleString());
          date.dateTime = new Date(photo.takenAt).toISOString();
          detail.replaceChildren(back, large, el("strong", "", name), date);
          grid.hidden = true; detail.hidden = false; back.focus();
        };
        grid.append(tile);
      }
    } catch {
      if (generation === current) parent.replaceChildren(el("p", "dockside-empty", ui("Local photo storage is unavailable in this browser.")));
    }
  }
  return { mount, unmount };
}
