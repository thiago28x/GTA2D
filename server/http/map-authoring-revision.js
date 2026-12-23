import { EDITOR_MAP_REVISION_HEADER, EDITOR_MAP_CHANGED, isEditorMapRevision } from "../../shared/editor-map-wire.js";

export function readMapAuthoringSource(state, headers) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  if (!state.ok || !isEditorMapRevision(state.authoringRevision)) {
    return Response.json({ ok: false, code: "map_unavailable", error: state.error?.message ?? "Map source unavailable." },
      { status: 422, headers: responseHeaders });
  }
  return Response.json({ ok: true, revision: state.authoringRevision, map: state.map }, { headers: responseHeaders });
}

export function mapAuthoringRevisionConflict(req, state, headers) {
  const expected = req.headers.get(EDITOR_MAP_REVISION_HEADER);
  // Older scripts and the explicit corrupt-file repair path are unchanged.
  if (expected === null || (state.ok && expected === state.authoringRevision)) return null;
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  return Response.json({ ok: false, code: EDITOR_MAP_CHANGED }, { status: 409, headers: responseHeaders });
}
