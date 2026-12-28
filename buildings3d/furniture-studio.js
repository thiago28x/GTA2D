import {FURNITURE_CATALOG, FURNITURE_GROUPS, furnitureVariantLabel, matchesFurniture} from "./furniture-catalog.js";
import {buildFurniturePreview} from "./furniture-preview.js";

export function createFurnitureStudio({renderer, drawer, panel, title, setMenuOpen, tr}) {
  const list = document.getElementById("furnitureMenuList");
  const count = document.getElementById("furnitureMatchCount");
  const variants = document.getElementById("furnitureVariant");
  const name = document.getElementById("furnitureName");
  const size = document.getElementById("furnitureSize");
  const usage = document.getElementById("furnitureUsage");
  const buttons = new Map();
  const groups = new Map();
  let current, preview, variantIndex = "";
  let last = "sofa";
  let magnification = 1;

  for (const [category, items] of FURNITURE_GROUPS) {
    const section = document.createElement("section");
    section.className = "building-menu-category";
    const header = document.createElement("h3");
    header.textContent = category;
    const rows = document.createElement("div");
    rows.className = "building-menu-list";
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.furniture = item.type;
      button.textContent = item.label;
      button.onclick = () => {
        if (matchMedia("(max-width: 760px)").matches) setMenuOpen(false);
        if (location.hash === "#furniture:" + item.type) fit();
        else location.hash = "furniture:" + item.type;
      };
      rows.append(button);
      buttons.set(item.type, button);
    }
    section.append(header, rows);
    groups.set(category, section);
    list.append(section);
  }

  function fit() {
    if (!preview) return;
    const {clientWidth:w, clientHeight:h} = renderer.canvas;
    if (!w || !h) return;
    const hidden = document.body.classList.contains("ui-hidden");
    const compact = matchMedia("(max-width: 760px)").matches;
    const left = hidden || compact || drawer.classList.contains("hidden") ? 0 : drawer.getBoundingClientRect().right;
    const panelRect = panel.getBoundingClientRect();
    const right = hidden || compact ? w : panelRect.left;
    const top = compact && !hidden ? 56 : 0;
    const bottom = compact && !hidden ? panelRect.top : h;
    const frameWidth = Math.max(48, right - left - 24);
    const frameHeight = Math.max(48, bottom - top - 24);
    const {min,max} = preview.bounds, x = max.x - min.x, y = max.y - min.y, z = max.z - min.z;
    const a = renderer.azimuth, e = renderer.elevation;
    const hw = x*Math.abs(Math.cos(a))+z*Math.abs(Math.sin(a));
    const hh = y*Math.cos(e)+(x*Math.abs(Math.sin(a))+z*Math.abs(Math.cos(a)))*Math.sin(e);
    const zoom = Math.min(frameWidth/Math.max(.02,hw),frameHeight/Math.max(.02,hh))*11.6/h*.78*magnification;
    renderer.maxZoom = Math.max(3.5, zoom * 3);
    const dx = ((left + right - w) / 2) * 11.6 / (h * zoom);
    const dy = ((h - top - bottom) / 2) * 11.6 / (h * zoom);
    renderer.setView(zoom, (max.y + min.y)/2 - Math.cos(e)*dy,
      -Math.cos(a)*dx + Math.sin(a)*Math.sin(e)*dy,
      Math.sin(a)*dx + Math.cos(a)*Math.sin(e)*dy);
  }

  function draw() {
    const variant = variantIndex === "" ? undefined : current.variants[Number(variantIndex)];
    const spec = variant?.spec ?? current;
    const next = buildFurniturePreview(current, variant);
    preview?.dispose();
    preview = next;
    renderer.scene.add(preview.group);
    size.textContent = `${spec.w} × ${spec.d} × ${spec.h} m`;
    usage.textContent = variant?.roomId
      ? tr("Used in: ", "Usado em: ", "Se usa en: ") + variant.label
      : current.rooms.size
        ? tr("Used in ", "Usado em ", "Se usa en ") + current.rooms.size + tr(" interiors", " interiores", " interiores")
        : tr("Shared catalog · no known placement", "Catálogo compartilhado · sem posição conhecida", "Catálogo compartido · sin ubicación conocida");
    fit();
  }

  variants.onchange = () => { if (current) { variantIndex = variants.value; draw(); } };
  const magnify = (ratio) => {
    magnification = Math.max(.4, Math.min(2.5, magnification * ratio));
    fit();
  };
  document.getElementById("fitFurniture").onclick = () => { magnification = 1; fit(); };
  document.getElementById("zoomFurnitureIn").onclick = () => magnify(1.26);
  document.getElementById("zoomFurnitureOut").onclick = () => magnify(.8);

  return {
    get last() { return last; },
    show(type) {
      current = FURNITURE_CATALOG.get(type) ?? FURNITURE_CATALOG.get(last);
      last = current.type;
      magnification = 1;
      variantIndex = current.variants.length ? "0" : "";
      const labels = new Map();
      variants.replaceChildren(new Option(tr("Catalog default", "Padrão do catálogo", "Predeterminado del catálogo"), ""),
        ...current.variants.map((variant, i) => {
          const label = furnitureVariantLabel(variant, true);
          const n = (labels.get(label) ?? 0) + 1;
          labels.set(label, n);
          return new Option(n === 1 ? label : `${label} · #${n}`, i);
        }));
      variants.value = variantIndex;
      variants.disabled = !current.variants.length;
      name.textContent = title.textContent = current.label;
      for (const [type, button] of buttons) button.setAttribute("aria-current", String(type === last));
      draw();
    },
    hide() {
      preview?.dispose();
      preview = null;
      current = null;
      renderer.maxZoom = 3.5;
    },
    filter(query) {
      let total = 0;
      for (const [category, items] of FURNITURE_GROUPS) {
        let n = 0;
        for (const item of items) {
          const match = matchesFurniture(item, query);
          buttons.get(item.type).classList.toggle("hidden", !match);
          n += Number(match);
        }
        groups.get(category).classList.toggle("hidden", n === 0);
        total += n;
      }
      count.textContent = total ? `${total} / ${FURNITURE_CATALOG.size}` : tr("No matching furniture", "Nenhum móvel encontrado", "No se encontraron muebles");
    },
    fit,
  };
}
