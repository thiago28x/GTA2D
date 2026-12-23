import { fetchRegionMap } from "../shared/island-map-schema.js";
import { makeUiTranslator } from "../shared/ui-locale.js";
import {
  EDITOR_MAP_REVISION_HEADER, EDITOR_MAP_CHANGED, editorMapSavePath, isEditorMapRevision,
} from "../shared/editor-map-wire.js";

export const editorMapAuthoringText = makeUiTranslator([
  ["Map file changed on disk", "O arquivo do mapa mudou no disco", "El archivo del mapa cambió en el disco", "Il file della mappa è cambiato sul disco"],
  ["This island changed on disk. Your edits are still here. Export JSON before reloading the file.", "Esta ilha mudou no disco. Suas alterações continuam aqui. Exporte o JSON antes de recarregar o arquivo.", "Esta isla cambió en el disco. Tus cambios siguen aquí. Exporta el JSON antes de recargar el archivo.", "Quest'isola è cambiata sul disco. Le tue modifiche sono ancora qui. Esporta il JSON prima di ricaricare il file."],
  ["Disk version loaded. Your conflict draft is available. Review it before using Save File.", "Versão do disco carregada. Seu rascunho do conflito está disponível. Revise antes de salvar o arquivo.", "Se cargó la versión del disco. Tu borrador del conflicto está disponible. Revísalo antes de guardar el archivo.", "Versione su disco caricata. La bozza in conflitto è disponibile. Controllala prima di salvare il file."],
]);

export class EditorMapSourceChanged extends Error {
  constructor() {
    super("The map changed on disk or the write receipt was incomplete.");
    this.code = EDITOR_MAP_CHANGED;
  }
}

// Revisions belong to committed file loads and acknowledged writes, not
// in-flight reads or browser drafts. EditorMapSession serializes send order.
export class EditorMapAuthoring {
  #revisions = new Map();
  #blocked = new Set();
  #manual = new Set();

  constructor({ request = (...args) => globalThis.fetch(...args), readMap = fetchRegionMap } = {}) {
    this.request = request;
    this.readMap = readMap;
  }

  async read(mapId, { readOnly = false } = {}) {
    if (!readOnly) {
      const response = await this.request(editorMapSavePath(mapId), { cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (response.status !== 404 && response.status !== 405) {
        const source = await response.json();
        if (!response.ok || source.ok !== true || !isEditorMapRevision(source.revision)) {
          throw Error(source.error || "Map source unavailable.");
        }
        return { map: await this.readMap(mapId, { strict: true, request: Promise.resolve(source.map) }), revision: source.revision };
      }
    }
    // A static/read-only or older local editor can still load. New local
    // servers always supply a revision before making guarded authoring writes.
    return { map: await this.readMap(mapId, { strict: true }), revision: null };
  }

  commitRead(mapId, snapshot) {
    this.#revisions.set(mapId, snapshot.revision);
    this.#blocked.delete(mapId);
  }

  blocked(mapId) { return this.#blocked.has(mapId); }
  canAutoSave(mapId) { return !this.#blocked.has(mapId) && !this.#manual.has(mapId); }
  requireManualSave(mapId) { this.#manual.add(mapId); }
  finishManualSave(mapId) { this.#manual.delete(mapId); }

  async write(mapId, json) {
    if (this.blocked(mapId)) throw new EditorMapSourceChanged();
    const revision = this.#revisions.get(mapId);
    const headers = { "Content-Type": "application/json" };
    if (revision) headers[EDITOR_MAP_REVISION_HEADER] = revision;
    const response = await this.request(editorMapSavePath(mapId), { method: "PUT", headers, body: json });
    const body = await response.json().catch(() => ({}));
    if (response.status === 409 || response.ok && body.ok === true && revision && !isEditorMapRevision(body.revision)) {
      this.#blocked.add(mapId);
      this.requireManualSave(mapId);
      throw new EditorMapSourceChanged();
    }
    if (!response.ok || !body.ok) {
      throw new Error(body.message || body.error || (body.errors && body.errors.join("; ")) || `HTTP ${response.status}`);
    }
    if (isEditorMapRevision(body.revision)) this.#revisions.set(mapId, body.revision);
    return body;
  }
}
