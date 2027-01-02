import * as THREE from "three";
import {
  EMPTY_EXTERIOR_OFFSET,
  collectExteriorProps,
  exteriorBaseId,
  exteriorOffset,
  exteriorPropLabel,
  exteriorRotY,
  nextExteriorDupId,
  normalizeExteriorOffset,
  parseExteriorDupId,
  roundExteriorCm,
  sameExteriorOffset,
  validExteriorKey,
} from "../shared/exterior-furniture-layout.js";
import { createExteriorFurnitureSaves } from "./exterior-furniture-saves.js";

export function createExteriorFurnitureEditor({ canvas, renderer, topView, tr }) {
  const panel = document.getElementById("exteriorFurnitureEditor");
  const toggle = document.getElementById("editExteriorFurniture");
  const controls = document.getElementById("exteriorFurnitureControls");
  const list = document.getElementById("exteriorFurnitureSelection");
  const reset = document.getElementById("resetExteriorFurniture");
  const undo = document.getElementById("undoExteriorFurniture");
  const redo = document.getElementById("redoExteriorFurniture");
  const top = document.getElementById("topExteriorFurniture");
  const retry = document.getElementById("retryExteriorFurniture");
  const discard = document.getElementById("discardExteriorFurniture");
  const status = document.getElementById("exteriorFurnitureStatus");
  const hint = document.getElementById("exteriorFurnitureHint");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const labels = {
    edit: tr("Move furniture", "Mover mobília", "Mover muebles"),
    done: tr("Done moving furniture", "Concluir edição", "Terminar de mover"),
    pick: tr("Select piece", "Selecione a peça", "Selecciona una pieza"),
    saving: tr("Saving…", "Salvando…", "Guardando…"),
    saved: tr("Saved as the game model.", "Salvo como modelo do jogo.", "Guardado como modelo del juego."),
    failed: tr("Unsaved moves in this tab.", "Movimentos não salvos nesta aba.", "Cambios sin guardar en esta pestaña."),
    conflict: tr("Another tab moved this piece.", "Outra aba moveu esta peça.", "Otra pestaña movió esta pieza."),
    invalid: tr("Could not save that position.", "Não foi possível salvar essa posição.", "No se pudo guardar esa posición."),
  };
  top.textContent = tr("Top view", "Vista superior", "Vista superior");
  top.onclick = topView;
  reset.textContent = tr("Reset piece", "Restaurar peça", "Restaurar mueble");
  reset.title = tr("Restore built-in placement", "Restaurar posição inicial", "Restaurar posición inicial");
  undo.textContent = tr("Undo", "Desfazer", "Deshacer");
  redo.textContent = tr("Redo", "Refazer", "Rehacer");
  retry.textContent = tr("Retry save", "Tentar salvar de novo", "Volver a guardar");
  discard.textContent = tr("Use saved position", "Usar posição salva", "Usar posición guardada");
  list.setAttribute("aria-label", labels.pick);
  hint.textContent = tr(
    "M moves. R rotates. Q/R turn selected 15° (Shift 5°). D duplicates. Drag to save. Esc cancels.",
    "M move. R gira. Q/R giram seleção 15° (Shift 5°). D duplica. Arraste para salvar. Esc cancela.",
    "M mueve. R gira. Q/R giran selección 15° (Mayús 5°). D duplica. Arrastra para guardar. Esc cancela.",
  );

  let ready = false, group = null, modelKey = null, model = null, active = false, tool = "move";
  let drag = null, selected = null, selectionBox = null;
  const props = new Map(); // id -> { base: [x,z], parts: [{ part, x, z }], nodeSet }
  const partToId = new Map(); // Object3D -> id
  const ray = new THREE.Raycaster(), cursor = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const selectionBounds = new THREE.Box3();
  const partBounds = new THREE.Box3();

  const at = id => exteriorOffset(model.key, id, model.offsets);

  const saves = createExteriorFurnitureSaves((changed, refresh) => {
    if (changed !== model) return;
    if (refresh) {
      cancelDrag();
      for (const id of props.keys()) moveProp(id, at(id));
    }
    sync();
  });

  const toolColor = () => (tool === "rotate" ? 0xffd27a : 0x76eab1);

  function sync() {
    const available = local && validExteriorKey(modelKey) && props.size > 0;
    panel.hidden = !available;
    controls.hidden = !active;
    toggle.textContent = !active ? labels.edit : tool === "rotate"
      ? tr("Done rotating (R)", "Concluir rotação (R)", "Terminar giro (R)")
      : labels.done;
    toggle.setAttribute("aria-pressed", String(active));
    toggle.disabled = !ready || !available;
    if (selectionBox) selectionBox.material.color.setHex(toolColor());
    if (!model) {
      status.textContent = "";
      retry.hidden = discard.hidden = true;
      return;
    }
    reset.disabled = !selected || sameExteriorOffset(at(selected), EMPTY_EXTERIOR_OFFSET);
    reset.textContent = selected && parseExteriorDupId(selected)
      ? tr("Delete copy", "Excluir cópia", "Eliminar copia")
      : tr("Reset piece", "Restaurar peça", "Restaurar mueble");
    undo.disabled = !model.history.length;
    redo.disabled = !model.redo.length;
    retry.hidden = !model.error || model.error === 409 || model.error === 400;
    discard.hidden = !model.error;
    retry.disabled = discard.disabled = model.busy;
    list.value = selected ?? "";
    const problem = model.error === 409 ? labels.conflict : model.error === 400 ? labels.invalid : labels.failed;
    status.dataset.error = String(Boolean(model.error));
    status.textContent = model.error ? problem + " " + model.queue[0].id :
      model.queue.length ? labels.saving : model.savedOnce ? labels.saved : "";
  }

  function clearBox() {
    if (!selectionBox) return;
    selectionBox.removeFromParent();
    selectionBox.geometry.dispose();
    selectionBox.material.dispose();
    selectionBox = null;
  }

  function updateBox() {
    if (!selected || !props.has(selected)) return;
    selectionBounds.makeEmpty();
    for (const { part } of props.get(selected).parts) {
      part.updateMatrixWorld(true);
      partBounds.setFromObject(part);
      if (!partBounds.isEmpty()) selectionBounds.union(partBounds);
    }
    if (selectionBounds.isEmpty()) {
      clearBox();
      return;
    }
    if (!selectionBox) {
      selectionBox = new THREE.Box3Helper(selectionBounds, toolColor());
      selectionBox.name = "Exterior furniture selection";
      selectionBox.material.depthTest = false;
      selectionBox.renderOrder = 80;
      renderer.scene.add(selectionBox);
    } else {
      selectionBox.box.copy(selectionBounds);
      selectionBox.material.color.setHex(toolColor());
      selectionBox.updateMatrixWorld(true);
    }
  }

  function select(id) {
    selected = props.has(id) ? id : null;
    if (selected) updateBox();
    else clearBox();
    sync();
    renderer.render();
  }

  function moveProp(id, offset) {
    const entry = props.get(id);
    if (!entry) return;
    const dx = offset[0] - entry.base[0];
    const dz = offset[1] - entry.base[1];
    const dr = exteriorRotY(offset) - exteriorRotY(entry.base);
    for (const { part, x, z, ry } of entry.parts) {
      part.position.x = x + dx;
      part.position.z = z + dz;
      part.rotation.y = ry + dr;
    }
    if (selected === id) updateBox();
    renderer.render();
  }

  function captureRay(event) {
    const r = canvas.getBoundingClientRect();
    cursor.set((event.clientX - r.left) * 2 / r.width - 1, 1 - (event.clientY - r.top) * 2 / r.height);
    renderer.camera.updateMatrixWorld();
    ray.setFromCamera(cursor, renderer.camera);
  }

  function consume(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function cancelDrag() {
    if (!drag) return;
    const { id, pointer } = drag;
    drag = null;
    if (selectionBox) selectionBox.material.color.setHex(toolColor());
    moveProp(id, at(id));
    if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
  }

  function commit(id, offset, keyEvent = null) {
    const expected = at(id);
    if (sameExteriorOffset(offset, expected)) return;
    const last = model.history.at(-1);
    if (keyEvent?.repeat && last?.id === id) last.offset = offset;
    else model.history.push({ id, expected, offset });
    if (model.history.length > 100) model.history.shift();
    model.redo.length = 0;
    moveProp(id, offset);
    saves.enqueue(model, id, offset, Boolean(keyEvent));
  }

  function registerParts(id, parts, baseOffset) {
    props.set(id, {
      base: [...baseOffset],
      parts: parts.map(part => ({ part, x: part.position.x, z: part.position.z, ry: part.rotation.y })),
    });
    for (const part of parts) {
      part.traverse(node => {
        if (!partToId.has(node)) partToId.set(node, id);
      });
    }
  }

  function removeClone(id) {
    const entry = props.get(id);
    if (!entry) return;
    for (const { part } of entry.parts) {
      part.traverse(node => partToId.delete(node));
      part.removeFromParent();
    }
    props.delete(id);
    const opt = [...list.options].find(o => o.value === id);
    opt?.remove();
    if (selected === id) select(null);
    renderer.render();
  }

  function ensureClone(id) {
    if (props.has(id)) return true;
    const dup = parseExteriorDupId(id);
    if (!dup) return false;
    const sourceEntry = props.get(dup.sourceId);
    if (!sourceEntry) return false;
    const clones = [];
    for (const src of sourceEntry.parts) {
      const parent = src.part.parent;
      if (!parent) continue;
      const clone = src.part.clone(true);
      clone.traverse(node => {
        if (node !== clone && node.userData?.buildingProp) delete node.userData.buildingProp;
      });
      clone.userData.buildingProp = id;
      clone.name = (src.part.name || dup.sourceId) + " copy";
      // Base un-offset coordinates matching generator.js
      clone.position.x = src.x - sourceEntry.base[0];
      clone.position.z = src.z - sourceEntry.base[1];
      clone.rotation.y = src.ry - exteriorRotY(sourceEntry.base);
      parent.add(clone);
      clones.push(clone);
    }
    if (!clones.length) return false;
    registerParts(id, clones, EMPTY_EXTERIOR_OFFSET);
    list.append(new Option(exteriorPropLabel(dup.sourceId, sourceEntry.parts.map(p => p.part)) + " #" + dup.index, id));
    return true;
  }

  function duplicateSelected() {
    if (!active || drag || !model || !selected) return;
    const sourceId = exteriorBaseId(selected);
    if (!props.has(sourceId)) return;
    const current = at(selected);
    const target = normalizeExteriorOffset(current[0] + 0.5, current[1] + 0.5, exteriorRotY(current));
    const existingIds = new Set([...props.keys(), ...Object.keys(model.offsets)]);
    const newId = nextExteriorDupId(sourceId, existingIds);
    if (!ensureClone(newId)) return;
    model.history.push({ id: newId, expected: EMPTY_EXTERIOR_OFFSET, offset: target });
    if (model.history.length > 100) model.history.shift();
    model.redo.length = 0;
    moveProp(newId, target);
    select(newId);
    saves.enqueue(model, newId, target);
  }

  function replay(forward) {
    if (!active || drag || !model) return;
    const from = forward ? model.redo : model.history;
    const to = forward ? model.history : model.redo;
    const move = from.at(-1);
    if (!move) return;
    const { id } = move;
    const offset = forward ? move.offset : move.expected;
    to.push(from.pop());
    if (parseExteriorDupId(id) && sameExteriorOffset(offset, EMPTY_EXTERIOR_OFFSET)) {
      removeClone(id);
    } else {
      ensureClone(id);
      moveProp(id, offset);
      select(id);
    }
    saves.enqueue(model, id, offset);
  }

  function leave() {
    cancelDrag();
    clearBox();
    selected = null;
    active = false;
    canvas.classList.remove("moving-exterior-furniture");
    sync();
    renderer.render();
  }

  function populateProps() {
    props.clear();
    partToId.clear();
    if (!group || !validExteriorKey(modelKey)) {
      model = null;
      list.replaceChildren();
      return;
    }
    const collected = collectExteriorProps(group);
    if (!collected.size) {
      model = null;
      list.replaceChildren();
      return;
    }
    model = saves.open(modelKey, new Set(collected.keys()));
    const options = [new Option(labels.pick, "")];
    for (const [id, parts] of collected) {
      const base = [...at(id)];
      registerParts(id, parts, base);
      const dup = parseExteriorDupId(id);
      const label = dup
        ? exteriorPropLabel(dup.sourceId, collected.get(dup.sourceId) ?? parts) + " #" + dup.index
        : exteriorPropLabel(id, parts);
      options.push(new Option(label, id));
    }
    list.replaceChildren(...options);
  }

  toggle.onclick = () => {
    if (!ready || !model || !props.size) return;
    if (active) return leave();
    active = true;
    canvas.classList.add("moving-exterior-furniture");
    sync();
  };
  list.onchange = () => { select(list.value); list.blur(); };
  retry.onclick = () => void saves.recover(model, false);
  discard.onclick = () => void saves.recover(model, true);
  reset.onclick = () => {
    if (!selected || drag) return;
    const id = selected;
    commit(id, EMPTY_EXTERIOR_OFFSET);
    if (parseExteriorDupId(id)) removeClone(id);
  };
  undo.onclick = () => replay(false);
  redo.onclick = () => replay(true);

  canvas.addEventListener("pointerdown", event => {
    if (!active || event.button !== 0 || event.shiftKey || drag || !group) return;
    captureRay(event);
    const hits = ray.intersectObject(group, true);
    let picked = null;
    for (const h of hits) {
      const id = partToId.get(h.object);
      if (id) { picked = { id, point: h.point }; break; }
    }
    if (!picked) {
      if (tool === "rotate" && selected) {
        const entry = props.get(selected);
        const current = at(selected);
        consume(event);
        list.blur();
        drag = {
          id: selected,
          pointer: event.pointerId,
          mode: "rotate",
          startX: event.clientX,
          parent: entry.parts[0].part.parent,
          localStart: null,
          offset: current,
          candidate: current,
        };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      select(null);
      return;
    }
    const entry = props.get(picked.id);
    const parent = entry.parts[0].part.parent;
    consume(event);
    list.blur();
    select(picked.id);
    plane.constant = -picked.point.y;
    const localStart = parent.worldToLocal(picked.point.clone());
    const current = at(picked.id);
    drag = {
      id: picked.id,
      pointer: event.pointerId,
      mode: tool,
      startX: event.clientX,
      parent,
      localStart,
      offset: current,
      candidate: current,
    };
    canvas.setPointerCapture(event.pointerId);
  }, true);

  canvas.addEventListener("pointermove", event => {
    if (drag?.pointer !== event.pointerId) return;
    consume(event);
    let target;
    if (drag.mode === "rotate") {
      let rot = exteriorRotY(drag.offset) + (event.clientX - drag.startX) * 0.01;
      if (event.shiftKey) {
        const snap = Math.PI / 12;
        rot = Math.round(rot / snap) * snap;
      }
      target = normalizeExteriorOffset(drag.offset[0], drag.offset[1], rot);
    } else {
      captureRay(event);
      if (!ray.ray.intersectPlane(plane, hit)) return;
      const localHit = drag.parent.worldToLocal(hit.clone());
      const dx = localHit.x - drag.localStart.x;
      const dz = localHit.z - drag.localStart.z;
      target = normalizeExteriorOffset(drag.offset[0] + dx, drag.offset[1] + dz, exteriorRotY(drag.offset));
    }
    drag.candidate = target;
    moveProp(drag.id, target);
  }, true);

  canvas.addEventListener("pointerup", event => {
    if (drag?.pointer !== event.pointerId) return;
    consume(event);
    const { id, candidate } = drag;
    drag = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    commit(id, candidate);
  }, true);

  for (const name of ["pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(name, event => {
      if (drag?.pointer === event.pointerId) cancelDrag();
    }, true);
  }
  window.addEventListener("blur", cancelDrag);

  const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  function setTool(nextTool) {
    if (!ready || !model || !props.size) return;
    if (!active) {
      active = true;
      tool = nextTool;
      canvas.classList.add("moving-exterior-furniture");
      sync();
      renderer.render();
      return;
    }
    if (tool === nextTool) { leave(); return; }
    tool = nextTool;
    sync();
    renderer.render();
  }

  function rotateSelected(dir, keyEvent) {
    if (!selected) return;
    const current = at(selected);
    const step = keyEvent?.shiftKey ? Math.PI / 36 : Math.PI / 12;
    commit(selected, normalizeExteriorOffset(current[0], current[1], exteriorRotY(current) + dir * step), keyEvent);
  }

  window.addEventListener("keydown", e => {
    const typing = e.target.isContentEditable || e.target.matches?.("input,textarea,select");
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && !panel.hidden && !toggle.disabled) {
      if (!e.repeat && e.code === "KeyM") { consume(e); setTool("move"); return; }
      if (e.code === "KeyR" && (!active || !selected)) {
        if (!e.repeat) { consume(e); setTool("rotate"); }
        return;
      }
    }
    if (!active) return;
    if (e.code === "Escape" && drag) { consume(e); cancelDrag(); return; }
    if (drag || e.altKey || typing) return;
    if (e.ctrlKey || e.metaKey) {
      if (e.code === "KeyZ" || e.code === "KeyY") { consume(e); replay(e.shiftKey || e.code === "KeyY"); }
      return;
    }
    if (selected && (e.code === "KeyQ" || e.code === "KeyR")) {
      consume(e);
      if (tool !== "rotate") { tool = "rotate"; sync(); }
      rotateSelected(e.code === "KeyQ" ? -1 : 1, e);
      return;
    }
    if (e.code === "KeyD" && !e.repeat && selected) {
      consume(e);
      duplicateSelected();
      return;
    }
    if (!selected || !arrows[e.code]) return;
    consume(e);
    const current = at(selected);
    if (tool === "rotate") {
      const [x] = arrows[e.code];
      if (!x) return;
      const step = e.shiftKey ? Math.PI / 12 : Math.PI / 36;
      commit(selected, normalizeExteriorOffset(current[0], current[1], exteriorRotY(current) + x * step), e);
      return;
    }
    const [x, z] = arrows[e.code], step = e.shiftKey ? 0.1 : 0.01;
    const c = Math.cos(renderer.azimuth), s = Math.sin(renderer.azimuth);
    commit(selected, normalizeExteriorOffset(current[0] + step * (x * c + z * s), current[1] + step * (z * c - x * s), exteriorRotY(current)), e);
  }, true);

  window.addEventListener("beforeunload", e => {
    if (saves.pending()) { e.preventDefault(); e.returnValue = ""; }
  });

  if (local) {
    void saves.load().then(() => {
      ready = true;
      if (group && validExteriorKey(modelKey)) {
        const previousBase = new Map([...props].map(([id, entry]) => [id, entry.base]));
        populateProps();
        if (model) {
          for (const [id, entry] of props) {
            const prev = previousBase.get(id) ?? EMPTY_EXTERIOR_OFFSET;
            const curr = at(id);
            if (!sameExteriorOffset(prev, curr)) {
              for (const p of entry.parts) {
                p.part.position.x = p.x + curr[0] - prev[0];
                p.part.position.z = p.z + curr[1] - prev[1];
                p.x = p.part.position.x;
                p.z = p.part.position.z;
              }
            }
          }
          renderer.render();
        }
      }
      sync();
    });
  }

  sync();

  return {
    configure(nextGroup, nextKey) {
      if (active) leave();
      group = nextGroup ?? null;
      modelKey = validExteriorKey(nextKey) ? nextKey : null;
      populateProps();
      sync();
    },
    get active() { return active; },
  };
}
