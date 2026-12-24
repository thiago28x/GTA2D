export const EDITOR_MAP_REVISION_HEADER = "x-editor-map-revision";
export const EDITOR_MAP_CHANGED = "map_source_changed";
export const editorMapSavePath = id => "/__save-map/" + encodeURIComponent(id);
export const isEditorMapRevision = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
