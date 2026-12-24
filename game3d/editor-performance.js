import { makeUiTranslator } from "../shared/ui-locale.js";

const PRESETS = Object.freeze({ fast: 3, detail: 2 });
export const EDITOR_PERFORMANCE_KEY = "turboHeatMapEditor.performance.v1";
export const EDITOR_PERFORMANCE_LAYERS = [
  { id: "objectDetail", label: "Detailed objects", fast: false },
  { id: "roadDetail", label: "Detailed roads", fast: false },
  { id: "terrainDetail", label: "Detailed terrain", fast: false },
  { id: "shadows", label: "Shadows", fast: false },
  { id: "outlines", label: "Edge outlines", fast: false },
  { id: "waterDetail", label: "Detailed water", fast: false },
  { id: "signs", label: "Native-resolution signs", fast: false },
  { id: "buildings", label: "Buildings" },
  { id: "foliage", label: "Trees & foliage" },
  { id: "cars", label: "Parked cars" },
  { id: "props", label: "Props, fences & piers" },
  { id: "planters", label: "Roadside planters", fast: false },
  { id: "poles", label: "Utility poles & wires", fast: false, essential: ["poles"] },
  { id: "labels", label: "Map labels", pauseInFast: true },
  { id: "roadPlots", label: "Road lot preview", pauseInFast: true },
  { id: "traffic", label: "Traffic preview", pauseInFast: true },
  { id: "pedestrians", label: "Pedestrian preview", pauseInFast: true },
  { id: "flow", label: "Traffic flow overlay", pauseInFast: true },
];

const OWN = (obj, key) => obj && Object.hasOwn(obj, key) ? obj[key] : undefined;

export class EditorPerformance {
  #layers = new Map();
  #manual = { fast: Object.create(null), detail: Object.create(null) };
  #state = null;

  constructor(saved, legacy) {
    this.preset = saved?.preset === "detail" ? "detail" : "fast";
    for (const preset of Object.keys(PRESETS)) {
      const source = OWN(saved?.layers, preset) ?? (preset === "detail" ? legacy : null);
      for (const [id, value] of Object.entries(source ?? {})) {
        if (typeof value === "boolean") this.#manual[preset][id] = value;
      }
    }
    for (const layer of EDITOR_PERFORMANCE_LAYERS) this.register(layer);
  }

  register(layer) {
    if (!/^[a-z][a-zA-Z0-9]*$/.test(layer?.id ?? "") || ["mode", "fast", "moving", "scale", "constructor"].includes(layer.id) || this.#layers.has(layer.id)) {
      throw new Error("Invalid or duplicate editor layer");
    }
    this.#layers.set(layer.id, { fast: true, detail: true, ...layer });
    this.#state = null;
  }

  layers() { return this.#layers.values(); }

  select(preset) {
    if (!Object.hasOwn(PRESETS, preset) || preset === this.preset) return false;
    this.preset = preset;
    this.#state = null;
    return true;
  }

  checked(id) { return this.#manual[this.preset][id] ?? this.#layers.get(id)?.[this.preset] ?? false; }

  set(id, enabled) {
    if (!this.#layers.has(id) || typeof enabled !== "boolean" || enabled === this.checked(id)) return false;
    this.#manual[this.preset][id] = enabled;
    this.#state = null;
    return true;
  }

  state(mode, moving) {
    const fast = this.preset === "fast";
    // Only Fast temporarily suspends optional previews during motion.
    moving = fast && Boolean(moving);
    const previous = this.#state;
    if (previous?.mode === mode && previous.moving === moving) return previous;
    const state = { mode, fast, moving, scale: PRESETS[this.preset] };
    for (const layer of this.#layers.values()) {
      state[layer.id] = Boolean(layer.essential?.includes(mode) ||
        this.checked(layer.id) && !(moving && layer.pauseInFast));
    }
    return this.#state = Object.freeze(state);
  }

  snapshot() {
    return { preset: this.preset, layers: { fast: { ...this.#manual.fast }, detail: { ...this.#manual.detail } } };
  }
}

export const editorPerformanceText = makeUiTranslator([
  ["Editor performance", "Desempenho do editor", "Rendimiento del editor", "Prestazioni dell’editor"],
  ["Close performance settings", "Fechar ajustes de desempenho", "Cerrar ajustes de rendimiento", "Chiudi impostazioni prestazioni"],
  ["Fast", "Rápido", "Rápido", "Veloce"],
  ["Detail", "Detalhado", "Detallado", "Dettaglio"],
  ["These settings only change the editor view. Selected objects and active tools stay precise.", "Estes ajustes só mudam a visualização do editor. A seleção e as ferramentas ativas continuam precisas.", "Estos ajustes solo cambian la vista del editor. La selección y las herramientas activas mantienen su precisión.", "Queste impostazioni cambiano solo la vista dell’editor. La selezione e gli strumenti attivi restano precisi."],
  ["Fast simplifies scenery and pauses optional previews while you move.", "Rápido simplifica o cenário e pausa as prévias opcionais durante o movimento.", "Rápido simplifica el escenario y pausa las vistas previas opcionales mientras te mueves.", "Veloce semplifica lo scenario e sospende le anteprime facoltative durante il movimento."],
  ["Detailed objects", "Objetos detalhados", "Objetos detallados", "Oggetti dettagliati"],
  ["Detailed roads", "Vias detalhadas", "Vías detalladas", "Strade dettagliate"],
  ["Detailed terrain", "Terreno detalhado", "Terreno detallado", "Terreno dettagliato"],
  ["Shadows", "Sombras", "Sombras", "Ombre"],
  ["Edge outlines", "Contornos", "Contornos", "Contorni"],
  ["Detailed water", "Água detalhada", "Agua detallada", "Acqua dettagliata"],
  ["Native-resolution signs", "Placas em resolução nativa", "Letreros en resolución nativa", "Insegne a risoluzione nativa"],
  ["Buildings", "Edifícios", "Edificios", "Edifici"],
  ["Trees & foliage", "Árvores e vegetação", "Árboles y vegetación", "Alberi e vegetazione"],
  ["Parked cars", "Carros estacionados", "Coches aparcados", "Auto parcheggiate"],
  ["Props, fences & piers", "Objetos, cercas e píeres", "Objetos, cercas y muelles", "Oggetti, recinzioni e moli"],
  ["Roadside planters", "Jardineiras nas vias", "Jardineras en las vías", "Fioriere a bordo strada"],
  ["Utility poles & wires", "Postes e fios", "Postes y cables", "Pali e cavi"],
  ["Map labels", "Rótulos do mapa", "Etiquetas del mapa", "Etichette della mappa"],
  ["Road lot preview", "Prévia de lotes na via", "Vista previa de lotes junto a la vía", "Anteprima dei lotti lungo la strada"],
  ["Traffic preview", "Prévia do trânsito", "Vista previa del tráfico", "Anteprima del traffico"],
  ["Pedestrian preview", "Prévia de pedestres", "Vista previa de peatones", "Anteprima dei pedoni"],
  ["Traffic flow overlay", "Camada de fluxo do trânsito", "Capa de flujo del tráfico", "Livello del flusso di traffico"],
]);
