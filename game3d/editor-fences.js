import { Vector3 } from "three";
import { landHeight } from "../shared/island-math.js";
import { MAX_FENCE_LINES } from "../shared/island-map-schema.js";
import { resolveStandaloneFences } from "../shared/ground-resolver.js";
import { closestPointOnSegment2D } from "../shared/road-network.js";
import { sampleWalkway, validWalkway, isWidePromenade, DEFAULT_WALK_WIDTH, WIDE_PROMENADE_WIDTH, MAX_WALKWAYS, WALK_SURFACES, WALK_COLORS } from "../shared/island-walks.js";
import { createEditorProjectionFrame, sameProjectionValues, createEditorPointProjectionCache } from "./editor-projection-state.js";

const length = ({a, b}) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const $ = id => document.getElementById(id);
const END_SNAP_PX = 16;
const surfaceLabel = value => value ? value[0].toUpperCase()+value.slice(1) : "Path";
const PATH_PATTERNS = [
  ...Array.from(WALK_SURFACES, value => ({ value, surface: value, label: surfaceLabel(value) })),
  { value: "wide-promenade", surface: "promenade", width: WIDE_PROMENADE_WIDTH, label: "Wide promenade" },
];
const PATTERN_BY_VALUE = new Map(PATH_PATTERNS.map(entry => [entry.value, entry]));
const walkPattern = walk => isWidePromenade(walk) ? "wide-promenade" : walk.surface;
const patternLabel = value => PATTERN_BY_VALUE.get(value)?.label || surfaceLabel(value);
const walkLabel = walk => patternLabel(walkPattern(walk))+(walk.color ? " · "+walk.color : "");
const isHedgeKind = k => k === "hedge" || k === "box-hedge" || k === "bushy-hedge";
const HEDGE_COLORS = [
  ["", "Natural", "#468234"],
  ["deep", "Deep green", "#326129"],
  ["dark", "Dark forest", "#264a22"],
  ["olive", "Olive", "#4b6632"],
];

export function createFenceEditor({ canvas, camera, groundPoint, snapValue, records, readMap, readGround, commit, commitPaths }) {
  const overlay = $("fenceOverlay"), ctx = overlay.getContext("2d");
  const styles = $("fenceInspector").querySelectorAll("[data-fence]");
  let active = false, drawing = false, kind = "picket", hedgeColor = "";
  let path = false, pattern = "brick", color = "", handle = null;
  let selected, hover, anchor, preview, press, snapPoint;
  let ground, runs, hits = [], labelHits = [];
  const projectionFrame=createEditorProjectionFrame(),pointCache=createEditorPointProjectionCache();
  let projectionContext=null,drawStamp=null,previewStamp=null;

  // Palette fences are still normal objects until explicitly converted.
  function loadRuns() {
    ground = readGround() || resolveStandaloneFences(readMap());
    runs = [...ground.fenceRuns];
    const authored = new Map(ground.authoredFences.map(f => [f.id, f]));
    for (const rec of records.values()) {
      if (rec.deleted || !["fence", "hedge"].includes(rec.assetType)) continue;
      const {position: {x,z}, rotation, scale} = rec.obj;
      const half = (rec.assetType === "hedge" ? 1.5 : 1.6) * scale.x;
      const dx = half * Math.cos(rotation.y), dz = -half * Math.sin(rotation.y);
      const a = [x-dx,z-dz], b = [x+dx,z+dz];
      runs.push({ a, b, objectId: rec.id, kind: rec.assetType === "hedge" ? "hedge" : "picket",
        segments: authored.get(rec.id)?.segments ?? [{a,b}] });
    }
    for (const walk of readMap().terrain.walkways || []) runs.push(pathRun(walk));
  }

  function pathRun(walk) {
    const samples = sampleWalkway(walk.points);
    const segments = samples.slice(1).map((b,i) => ({a:samples[i], b}));
    return {walk, a:walk.points[0], b:walk.points.at(-1), segments};
  }

  function curvedPoints(points) {
    const a = points[0], b = points.at(-1);
    const dx = b[0]-a[0], dz = b[1]-a[1], span = Math.hypot(dx,dz);
    if (points.length > 2 && points.some(p => Math.abs(dx*(p[1]-a[1])-dz*(p[0]-a[0])) > .02*span)) return points;
    const bend = Math.min(.19, 5 / (span || 1));
    return [a, [(a[0]+b[0])/2-dz*bend, (a[1]+b[1])/2+dx*bend], b];
  }

  function update(message) {
    const line = preview || selected;
    const label = drawing ? selected ? "Redraw" : path ? "New "+patternLabel(pattern).toLowerCase()+" path" : "New fence"
      : selected?.walk ? `${selected.walk.name} · ${walkLabel(selected.walk)}` : (selected?.key ? "Automatic" : selected?.objectId ? "Placed object" : selected ? "Drawn line" : "Select a fence or path");
    const meters = line?.walk ? line.segments.reduce((sum,s) => sum+length(s),0) : line && length(line);
    $("fenceInfo").textContent = label + (line ? " · " + meters.toFixed(1) + " m" : "");
    $("fenceHint").textContent = message || (drawing
      ? (anchor ? "Click the end point." : "Drag or click two points.") + (path ? " Drag the middle handle afterward to adjust the curve." : "") + " Esc cancels."
      : path ? "Drag a handle to reshape the path. Pattern and color apply immediately."
      : selected ? "Drag an end to reshape, change the style, or redraw with two new points."
      : "Click a path, fence, hedge or wall on the map.");
    $("fenceSelect").classList.toggle("active", !drawing);
    $("fenceDraw").classList.toggle("active", drawing && !selected && !path);
    $("pathDraw").classList.toggle("active", drawing && !selected && path);
    $("fenceRedraw").classList.toggle("active", drawing && !!selected);
    $("fenceRedraw").disabled = $("fenceDelete").disabled = !selected;
    $("pathStyles").hidden = !path;
    $("fenceStyles").hidden = path;
    $("hedgeColorWrap").hidden = path || !isHedgeKind(kind);
    for (const btn of styles) btn.classList.toggle("active", btn.dataset.fence === kind);
    for (const btn of $("hedgeColors").children) btn.classList.toggle("active", btn.value === hedgeColor);
    for (const btn of $("pathPatterns").children) btn.classList.toggle("active", btn.value === pattern);
    for (const btn of $("pathColors").children) btn.classList.toggle("active", btn.value === color);
    canvas.classList.toggle("placing", drawing);
  }

  function select(run = null, draw = false, isPath = !!run?.walk) {
    selected = run;
    path = isPath;
    if (run?.walk) {
      pattern = walkPattern(run.walk);
      color = run.walk.color || "";
    } else if (run) {
      kind = run.kind;
      hedgeColor = run.color || "";
    }
    drawing = draw;
    hover = anchor = preview = press = handle = previewStamp = snapPoint = null;
    canvas.style.cursor = "";
    update();
  }

  function reset() {
    runs = ground = null;
    hits = []; labelHits = [];
    pointCache.clear();drawStamp=null;
    if (active) select();
  }

  function setActive(on) {
    if (active) select();
    active = on;
    $("fenceInspector").hidden = overlay.hidden = !on;
    reset();
  }

  function savePath(line, keepDrawing) {
    const walks = [...(readMap().terrain.walkways || [])];
    const old = selected?.walk;
    const index = old ? walks.findIndex(w => w.id === old.id) : walks.length;
    if (!line) {
      if (index < 0) return select();
      walks.splice(index,1);
      commitPaths(walks);
      loadRuns();
      return select();
    }
    if (index >= MAX_WALKWAYS) return update("Path limit reached.");
    const spec = PATTERN_BY_VALUE.get(pattern) || { surface: pattern };
    const oldPattern = old ? walkPattern(old) : null;
    const width = !old
      ? (spec.width ?? DEFAULT_WALK_WIDTH)
      : pattern === oldPattern
        ? old.width
        : (spec.width ?? (oldPattern === "wide-promenade" ? DEFAULT_WALK_WIDTH : old.width));
    const walk = {...(old || {id:"path-"+Date.now().toString(36), name:"Footpath"}),
      width, surface: spec.surface, points:line.walk.points.map(p => p.map(n => Math.round(n*1000)/1000))};
    if (color) walk.color = color;
    else delete walk.color;
    if (!validWalkway(walk)) return update("Keep handles at least 0.4 m apart and inside the map.");
    walks[index] = walk;
    commitPaths(walks);
    loadRuns();
    select(keepDrawing ? null : runs.find(r => r.walk?.id === walk.id),keepDrawing,true);
    if (keepDrawing) { anchor = walk.points.at(-1); update(); }
  }

  function save(line, continueDrawing = false) {
    if (path) return savePath(line,continueDrawing);
    const settings = readMap().ground;
    const lines = [...(settings?.fenceLines || [])];
    const hidden = [...(settings?.hiddenFences || [])];
    const index = selected?.index ?? lines.length;
    if (line) {
      if (index >= MAX_FENCE_LINES) return update("Line limit reached. Delete a line before drawing another.");
      if (length(line) < .5 || !line.segments.length) return update("Draw at least 0.5 m on open land.");
      if ([...line.a, ...line.b].some(n => Math.abs(n) > 500)) return update("Keep both ends inside the map bounds.");
      const entry = { a: line.a, b: line.b, kind };
      if (isHedgeKind(kind) && hedgeColor) entry.color = hedgeColor;
      lines[index] = entry;
    } else if (selected?.index != null) lines.splice(index, 1);
    if (selected?.key) hidden.push(selected.key);
    commit({ ...settings, fenceLines: lines, hiddenFences: hidden }, selected?.objectId);
    loadRuns();
    select(!continueDrawing && line ? runs.find(r => r.index === index) : null, continueDrawing);
    if (continueDrawing) {
      anchor = line.b;
      update();
    }
  }

  function remove() { if (selected) save(null); }
  function cancel() { select(drawing || press ? selected : null); }
  $("fenceSelect").onclick = () => select();
  $("fenceDraw").onclick = () => select(null, true);
  $("pathDraw").onclick = () => select(null,true,true);
  function addOption(group,value,label,tint) {
    const btn = document.createElement("button");
    btn.value = value;
    btn.textContent = label;
    if (tint) {
      const swatch = document.createElement("span");
      swatch.style.background = tint;
      btn.prepend(swatch);
    }
    btn.onclick = () => {
      if (btn.classList.contains("active")) return;
      if (group === "pathColors") color = value;
      else if (group === "hedgeColors") hedgeColor = value;
      else pattern = value;
      if (selected && !drawing) save(selected);
      else update();
    };
    $(group).append(btn);
  }
  for (const {value, label} of PATH_PATTERNS) addOption("pathPatterns",value,label);
  addOption("pathColors","","Natural");
  for (const [name,tint] of Object.entries(WALK_COLORS)) addOption("pathColors",name,name,tint);
  for (const [val,label,tint] of HEDGE_COLORS) addOption("hedgeColors",val,label,tint);
  $("fenceRedraw").onclick = () => select(selected, true);
  $("fenceDelete").onclick = remove;
  for (const btn of styles) btn.onclick = () => {
    if (kind === btn.dataset.fence) return;
    kind = btn.dataset.fence;
    if (selected && !drawing) save(selected);
    else update();
  };

  const point = new Vector3();
  function project(worldPoint,height=0){
    const {map,width,height:viewportHeight,epoch}=projectionContext;
    return pointCache.read(worldPoint,height,epoch,map.terrain,(x,z,h)=>{
      point.set(x,landHeight(x,z,map)+h,z).project(camera);
      return [(1+point.x)*width/2,(1-point.y)*viewportHeight/2];
    });
  }

  function pick(e) {
    // A click may arrive before the next editor RAF after a camera change.
    // Refresh stale hit projections; stationary input is a no-op redraw.
    render();
    if (!runs) return { run: null };
    if (selected) {
      for (const [end,p] of handles(selected).entries()) {
        const [x,y] = project(p);
        if (Math.hypot(e.clientX-x, e.clientY-y) <= 10) return {run: selected, end};
      }
    }
    // Labels are drawn on the noninteractive canvas overlay, but their boxes
    // are also selectable, just like the visible path itself.
    for (let i=labelHits.length-1;i>=0;i--) {
      const {run,x,y,w,h}=labelHits[i];
      if (e.clientX>=x && e.clientX<=x+w && e.clientY>=y && e.clientY<=y+h) return {run};
    }
    let best = 8, run = null;
    for (const hit of hits) {
      const {dist} = closestPointOnSegment2D(e.clientX, e.clientY, ...hit.a, ...hit.b);
      if (dist <= best) { best = dist; run = hit.run; }
    }
    if (!run) {
      const p = groundPoint(e);
      if (p) for (const candidate of runs) {
        if (!candidate.walk) continue;
        if (candidate.segments.some(s => closestPointOnSegment2D(p.x,p.z,...s.a,...s.b).dist <= candidate.walk.width/2+.36)) {
          return {run:candidate};
        }
      }
    }
    return {run};
  }

  function handles(line) {
    if (!line.walk) return [line.a,line.b];
    if (line.walk.points.length > 2) return line.walk.points;
    return [line.a, line.a.map((n,i) => (n+line.b[i])/2), line.b];
  }

  function endpoints(run) {
    if (run.walk) return [run.walk.points[0], run.walk.points.at(-1)];
    return run.segments?.length ? run.segments.flatMap(s => [s.a, s.b]) : [run.a, run.b];
  }

  // Magnetically join a new or reshaped end onto an existing fence/path end.
  function snapEndpoint(e, anchor) {
    if (!runs || !projectionContext) return null;
    let best = END_SNAP_PX, point = null;
    for (const run of runs) {
      for (const end of endpoints(run)) {
        if (!end) continue;
        if (anchor && Math.hypot(end[0] - anchor[0], end[1] - anchor[1]) < 0.05) continue;
        const [x, y] = project(end);
        const dist = Math.hypot(e.clientX - x, e.clientY - y);
        if (dist < best) { best = dist; point = end; }
      }
    }
    return point && point.map(n => Math.round(n * 1000) / 1000);
  }

  function snapped(e, anchor) {
    const p = groundPoint(e);
    if (!p) return snapPoint = null;
    snapPoint = snapEndpoint(e, anchor);
    return snapPoint || [snapValue(p.x), snapValue(p.z)];
  }

  function down(e) {
    if (press) return;
    if (!runs) render();
    if (!drawing) {
      const {run, end} = pick(e);
      select(run);
      if (end == null) return;
      handle = end;
      anchor = run[end === 0 ? "b" : "a"];
    }
    const first = !anchor;
    anchor ??= snapped(e, null);
    if (!anchor) return;
    press = {id:e.pointerId, pointerId:e.pointerId, x:e.clientX, y:e.clientY, first};
    update();
  }

  function move(e) {
    if (press && press.id !== e.pointerId) return false;
    if (!anchor) {
      if (drawing) return false;
      const {run, end} = pick(e);
      const changed = hover !== run;
      hover = run;
      const cursor = end != null ? "grab" : run ? "pointer" : "";
      if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
      return changed;
    }
    const b = snapped(e, anchor);
    const valid = Boolean(b && ![...anchor, ...b].some(n => Math.abs(n) > 500));
    const stamp = [anchor, path, handle, selected, ground, valid, valid ? b[0] : null, valid ? b[1] : null];
    if (sameProjectionValues(previewStamp,stamp)) return false;
    previewStamp = stamp;
    if (!valid) {
      preview = null;
      update("Keep both ends inside the map bounds.");
      return true;
    }
    if (path) {
      const points = drawing ? [anchor,b] : handles(selected).map((p,i) => i === handle ? b : p);
      preview = pathRun({ ...selected?.walk, points:curvedPoints(points) });
    } else preview = {a:anchor, b, segments:ground.clipFenceLine(anchor,b)};
    update();
    return true;
  }

  function leave() {
    if (press || anchor || !hover) return false;
    hover = null;
    canvas.style.cursor = "";
    return true;
  }

  function up(e) {
    if (press?.id !== e.pointerId) return;
    const click = Math.hypot(e.clientX-press.x, e.clientY-press.y) < 4;
    const first = press.first;
    press = null;
    if (click && first) return;
    if (click && !drawing) return select(selected);
    move(e);
    const line = preview;
    if (!drawing) anchor = preview = null;
    if (line) save(line, drawing && e.shiftKey);
  }
  function cancelPress(pointerId) {
    if (!press || pointerId != null && press.id !== pointerId) return false;
    cancel();
    return true;
  }

  function stroke(a, b, color, width) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  // Center each badge on the sampled curve, not the straight line between
  // its endpoints. If the midpoint is offscreen, use a visible stretch.
  function labelAnchor(run,width,height) {
    const segments=run.segments;
    if (!segments.length) return null;
    const total=segments.reduce((sum,s)=>sum+length(s),0);
    let remaining=total/2, mid;
    for (const s of segments) {
      const len=length(s);
      if (remaining<=len) {
        const t=len ? remaining/len : 0;
        mid=project([s.a[0]+(s.b[0]-s.a[0])*t,s.a[1]+(s.b[1]-s.a[1])*t],.041);
        break;
      }
      remaining-=len;
    }
    const visible=([x,y])=>x>=0&&x<=width&&y>=0&&y<=height;
    if (mid && visible(mid)) return mid;
    let best=null, distance=Infinity;
    for (const s of segments) {
      const a=project(s.a,.041),b=project(s.b,.041), p=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      if (!visible(p)) continue;
      const d=mid ? Math.hypot(p[0]-mid[0],p[1]-mid[1]) : 0;
      if (d<distance) { best=p; distance=d; }
    }
    return best;
  }

  function drawPathLabels(width,height) {
    labelHits=[];
    ctx.font="600 11px system-ui, sans-serif";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    const candidates=runs.filter(run=>run.walk).sort((a,b)=>(b===selected||b===hover)-(a===selected||a===hover));
    const intersects=(a,b)=>a.x<b.x+b.w+3&&a.x+a.w+3>b.x&&a.y<b.y+b.h+3&&a.y+a.h+3>b.y;
    for (const run of candidates) {
      const anchor=labelAnchor(run,width,height);
      if (!anchor) continue;
      const [ax,ay]=anchor,text=walkLabel(run.walk),w=Math.ceil(ctx.measureText(text).width)+12,h=18;
      // Prefer just above the path, then nearby spots for adjacent paths.
      const positions=[[0,-13],[0,13],[0,-34],[0,34],[-w*.62,-13],[w*.62,-13]];
      const boxes=positions.map(([dx,dy])=>({run,text,w,h,
        x:Math.max(1,Math.min(width-w-1,ax+dx-w/2)),
        y:Math.max(1,Math.min(height-h-1,ay+dy-h/2))}));
      const box=boxes.find(a=>!labelHits.some(b=>intersects(a,b)))??boxes[0];
      labelHits.push(box);
    }
    // The selected/hovered labels remain legible even at a crowded overview.
    labelHits.reverse();
    for (const {run,text,x,y,w,h} of labelHits) {
      const highlight=run===selected, hot=run===hover;
      ctx.fillStyle=highlight?"#ffd15a":hot?"#fff1d0":"#192531e8";
      ctx.strokeStyle=highlight?"#192531":"#87eaffb0";
      ctx.lineWidth=1;
      ctx.fillRect(x,y,w,h);
      ctx.strokeRect(x+.5,y+.5,w-1,h-1);
      ctx.fillStyle=highlight||hot?"#192531":"#f5f5f0";
      ctx.fillText(text,x+w/2,y+h/2);
    }
  }

  function render() {
    if (!runs) loadRuns();
    camera.updateMatrixWorld();
    const map=readMap(),width=canvas.clientWidth,height=canvas.clientHeight;
    const epoch=projectionFrame.update(camera,width,height);
    projectionContext={map,width,height,epoch};
    const stamp=[epoch,map.regionId,map.terrain,runs,hover,selected,preview,anchor,snapPoint];
    const resized=overlay.width!==width||overlay.height!==height;
    if(!resized&&sameProjectionValues(drawStamp,stamp))return;
    drawStamp=stamp;
    if(overlay.width!==width)overlay.width=width;
    if(overlay.height!==height)overlay.height=height;
    ctx.clearRect(0,0,overlay.width,overlay.height);
    ctx.lineCap = "round";
    hits = [];
    for (const run of runs) {
      if (!run.segments.length) ctx.setLineDash([4,5]);
      for (const segment of run.segments.length ? run.segments : [run]) {
        const height = run.walk ? .041 : .5;
        const a = project(segment.a,height), b = project(segment.b,height);
        hits.push({run,a,b});
        stroke(a,b,run === hover ? "#fff" : run.segments.length ? "#87eaff99" : "#ff856e", run === hover ? 4 : 2);
      }
      ctx.setLineDash([]);
    }
    const line = preview || selected;
    if (line) {
      // Guide the dashed line along the clipped segments only: showing the
      // unclipped a -> b span implies fencing across openings where none builds.
      if (!line.walk) ctx.setLineDash([4,5]);
      for (const segment of line.segments) {
        const a = project(segment.a), b = project(segment.b);
        if (!line.walk) stroke(a,b,"#ff856e",3);
        stroke(a,b,"#192531",6);
        stroke(a,b,"#ffd15a",3);
      }
      ctx.setLineDash([]);
    }
    for (const end of line ? handles(line) : anchor ? [anchor] : []) {
      ctx.beginPath();
      ctx.arc(...project(end),6,0,Math.PI*2);
      ctx.fillStyle = "#ffd15a";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#192531";
      ctx.stroke();
    }
    drawPathLabels(width,height);
    if (snapPoint) {
      ctx.beginPath();
      ctx.arc(...project(snapPoint),10,0,Math.PI*2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#87eaff";
      ctx.stroke();
    }
  }
  return {setActive, reset, down, move, up, leave, cancel, cancelPress, remove, render, get dragging() { return press; }};
}
