import { makeUiTranslator } from "../shared/ui-locale.js";

export function editorDiagnosticsEnabled(search = globalThis.location?.search ?? "") {
  return new URLSearchParams(search).get("editorPerf") === "1";
}
const finite = n => typeof n === "number" && Number.isFinite(n);
const duration = (end,start) => finite(end)&&finite(start)&&end>=start ? end-start : null;
const stat = values => {
  const v=values.filter(n=>finite(n)&&n>=0).sort((a,b)=>a-b);
  if(!v.length)return {count:0,mean:null,p50:null,p95:null,max:null};
  const q=p=>v[Math.max(0,Math.ceil(p*v.length)-1)];
  return {count:v.length,mean:v.reduce((sum,n)=>sum+n,0)/v.length,p50:q(.5),p95:q(.95),max:v.at(-1)};
};
const observedRate = stats => stats.mean>0?1000/stats.mean:null;
const INFO_FIELDS=["calls","triangles","lines","points"];
function renderInfo(info) {
  const r={};
  for(const key of INFO_FIELDS)r[key]=finite(info?.[key])&&info[key]>=0?info[key]:null;
  return r;
}
function snapshotState(state={}){
  const options=state.options??{},systems={};
  for(const key of Object.keys(options).sort()){
    if(key!=="moving"&&key!=="fast"&&typeof options[key]==="boolean")systems[key]=options[key];
  }
  const result={
    regionId:typeof state.regionId==="string"?state.regionId:"",mode:typeof state.mode==="string"?state.mode:"",
    preset:typeof state.preset==="string"?state.preset:options.fast===true?"fast":options.fast===false?"detail":"",
    gesture:typeof state.gesture==="string"?state.gesture:"",
    active:Boolean(state.active),scale:finite(options.scale)?options.scale:null,systems,
  };
  const {active,...configuration}=result;
  result.key=JSON.stringify(configuration);
  return result;
}

// Actual callbacks and CPU timings only. The editor renders on demand, so
// inactive/hidden/settled gaps never become an idle "FPS" measurement.
// No DOM, renderer, timers, telemetry, or browser dependency in the collector.
export class EditorPerformanceDiagnostics {
  constructor({rollingLimit=240,captureLimit=1200}={}){
    this.rollingLimit=Math.max(1,Math.floor(rollingLimit)||240);
    this.captureLimit=Math.max(this.rollingLimit,Math.floor(captureLimit)||1200);
    this.reset();
  }
  reset(){
    this.mode="rolling";this.samples=[];this.notes=Object.create(null);this.status="idle";
    this.truncated=false;this.current=null;this.previous=null;this.previousDraw=null;
    this.lastDraw=null;this.lastActiveDraw=null;this.lastState=null;this.lastCallbackEnd=null;this.lastContinuous=false;
  }
  startCapture(){this.reset();this.mode="capture";}
  stopCapture(){this.mode="frozen";this.status="frozen";this.previous=this.previousDraw=null;this.lastContinuous=false;}
  idle(reason="idle",timestamp){
    // The built-in meter's timer only observes scene draws. Don't call an
    // active recent 2D brush callback idle just because it submitted no GL draw.
    if(reason==="idle"&&this.lastState?.active&&(this.lastContinuous||
      finite(timestamp)&&finite(this.lastCallbackEnd)&&timestamp-this.lastCallbackEnd<240))return false;
    this.previous=this.previousDraw=null;this.lastContinuous=false;
    if(this.mode!=="frozen")this.status=reason;
    return true;
  }
  beginFrame(raf,start){
    if(this.mode==="frozen"){this.current=null;return;}
    this.current={raf,start,state:snapshotState(),drawStart:null,drawEnd:null,info:null,passes:[],passTotals:null};
  }
  state(state){if(this.current)this.current.state=snapshotState(state);}
  beginDraw(start){
    if(!this.current)return;
    this.current.drawStart=start;
    this.current.passTotals=Object.fromEntries(INFO_FIELDS.map(key=>[key,0]));
  }
  pass(name,info){
    const f=this.current;
    if(!f?.passTotals||typeof name!=="string"||!name||f.passes.length>=16)return;
    const total=renderInfo(info),delta={};
    for(const key of INFO_FIELDS){
      const prev=f.passTotals[key],next=total[key];
      // The editor uses autoReset=false and resets before the draw. If an
      // individual counter resets/disappears rather than accumulates, don't
      // invent a delta for that pass.
      delta[key]=finite(prev)&&finite(next)&&next>=prev?next-prev:null;
    }
    f.passTotals=total;
    f.passes.push({name,info:delta});
  }
  endDraw(end,info){
    if(!this.current)return;
    this.current.drawEnd=end;this.current.info=renderInfo(info);
  }
  note(label,count=1){
    if(this.mode==="frozen"||typeof label!=="string"||!label||!finite(count)||count<=0)return;
    if(Object.hasOwn(this.notes,label)||Object.keys(this.notes).length<32)this.notes[label]=(this.notes[label]??0)+count;
  }
  endFrame(end,{continuous=false,failed=false}={}){
    const frame=this.current;this.current=null;
    if(!frame||this.mode==="frozen")return;
    if(failed){this.idle("error");return;}
    const totalMs=duration(end,frame.start),state=frame.state;
    const rendered=frame.info!==null&&duration(frame.drawEnd,frame.drawStart)!==null;
    const row={
      raf:frame.raf,state,continuous:Boolean(continuous),rendered,
      totalMs,updateMs:rendered?duration(frame.drawStart,frame.start):totalMs,
      drawMs:rendered?duration(frame.drawEnd,frame.drawStart):null,
      afterMs:rendered?duration(end,frame.drawEnd):null,
      rafIntervalMs:null,drawIntervalMs:null,info:rendered?frame.info:null,passes:rendered?frame.passes:[],
    };
    this.lastState=state;this.lastCallbackEnd=end;this.lastContinuous=Boolean(continuous);
    if(rendered)this.lastDraw={info:row.info,totalMs,drawMs:row.drawMs,passes:row.passes};
    if(!state.active||!finite(frame.raf)||totalMs===null){
      this.previous=this.previousDraw=null;this.status="idle";return;
    }
    this.status="active";
    if(rendered)this.lastActiveDraw=this.lastDraw;
    const previous=this.previous;
    if(previous?.state.key===state.key){
      const delta=duration(frame.raf,previous.raf);
      if(delta>0)row.rafIntervalMs=delta;
    }
    if(rendered){
      const last=this.previousDraw;
      if(last?.state.key===state.key){
        const delta=duration(frame.raf,last.raf);
        if(delta>0)row.drawIntervalMs=delta;
      }
      this.previousDraw=row;
    }else if(this.previousDraw?.state.key!==state.key)this.previousDraw=null;
    this.previous=row;
    this.samples.push(row);
    if(this.mode==="rolling"&&this.samples.length>this.rollingLimit)this.samples.shift();
    else if(this.mode==="capture"&&this.samples.length>=this.captureLimit){
      this.truncated=true;this.stopCapture();
    }
  }
  report(){
    const rows=this.samples,draws=rows.filter(r=>r.rendered),raf=stat(rows.map(r=>r.rafIntervalMs)),drawIntervals=stat(draws.map(r=>r.drawIntervalMs));
    const configs=new Map();
    for(const r of rows){
      const {key,active,...config}=r.state;
      const entry=configs.get(key)??{...config,systems:{...config.systems},frames:0,draws:0};
      entry.frames++;if(r.rendered)entry.draws++;configs.set(key,entry);
    }
    const renderer={},passes=new Map();
    for(const key of INFO_FIELDS)renderer[key]=stat(draws.map(r=>r.info?.[key]));
    for(const r of draws){
      const names=new Map();
      for(const pass of r.passes){
        const total=names.get(pass.name)??Object.fromEntries(INFO_FIELDS.map(key=>[key,0]));
        for(const key of INFO_FIELDS)total[key]=finite(total[key])&&finite(pass.info[key])?total[key]+pass.info[key]:null;
        names.set(pass.name,total);
      }
      for(const [name,info] of names){
        const list=passes.get(name)??[];list.push(info);passes.set(name,list);
      }
    }
    const rendererPasses=Object.fromEntries([...passes].map(([name,rows])=>[name,Object.fromEntries(INFO_FIELDS.map(k=>[k,stat(rows.map(r=>r[k]))]))]));
    const last=rows.at(-1)?.state;
    const lastConfiguration=last?{regionId:last.regionId,mode:last.mode,preset:last.preset,gesture:last.gesture,scale:last.scale,systems:{...last.systems}}:null;
    const cloneDraw=d=>d?{...d,info:{...d.info},passes:d.passes.map(p=>({name:p.name,info:{...p.info}}))}:null;
    return {
      version:1,mode:this.mode,status:this.status,truncated:this.truncated,activeCallbacks:rows.length,
      renderedFrames:draws.length,continuousCallbacks:rows.filter(r=>r.continuous).length,
      mixedConfiguration:configs.size>1,configurations:[...configs.values()],lastConfiguration,
      rafIntervalMs:{...raf,observedRate:observedRate(raf)},
      drawIntervalMs:{...drawIntervals,observedRate:observedRate(drawIntervals)},
      cpuMs:{total:stat(rows.map(r=>r.totalMs)),update:stat(rows.map(r=>r.updateMs)),draw:stat(draws.map(r=>r.drawMs)),after:stat(draws.map(r=>r.afterMs))},
      rendererReported:renderer,rendererPasses,lastDraw:cloneDraw(this.lastDraw),lastActiveDraw:cloneDraw(this.lastActiveDraw),notes:{...this.notes},
    };
  }
}
const tr=makeUiTranslator([
  ["Editor performance capture","Captura de desempenho do editor","Captura de rendimiento del editor","Acquisizione prestazioni editor"],
  ["Start capture","Iniciar captura","Iniciar captura","Avvia acquisizione"],
  ["Stop capture","Parar captura","Detener captura","Ferma acquisizione"],
  ["Reset","Limpar","Reiniciar","Azzera"],
  ["Copy JSON","Copiar JSON","Copiar JSON","Copia JSON"],
  ["Copied","Copiado","Copiado","Copiato"],
  ["Select and copy JSON","Selecione e copie o JSON","Seleccione y copie el JSON","Seleziona e copia il JSON"],
  ["Active","Ativo","Activo","Attivo"],
  ["Idle / on demand","Ocioso / sob demanda","En reposo / bajo demanda","Inattivo / su richiesta"],
  ["Capture stopped","Captura encerrada","Captura detenida","Acquisizione terminata"],
  ["Paused or loading","Pausado ou carregando","Pausado o cargando","In pausa o caricamento"],
  ["Configuration changed; reset for a fair comparison.","A configuração mudou; limpe os dados para comparar.","La configuración cambió; reinicie para comparar.","Configurazione cambiata; azzera per confrontare."],
  ["Capture limit reached","Limite de captura atingido","Límite de captura alcanzado","Limite acquisizione raggiunto"],
  ["Active callbacks / draws","Callbacks ativos / desenhos","Callbacks activos / dibujos","Callback attivi / disegni"],
  ["rAF interval","Intervalo rAF","Intervalo rAF","Intervallo rAF"],
  ["Draw interval","Intervalo de desenho","Intervalo de dibujo","Intervallo disegno"],
  ["CPU total","CPU total","CPU total","CPU totale"],
  ["CPU update","CPU atualização","CPU actualización","CPU aggiornamento"],
  ["CPU draw","CPU desenho","CPU dibujo","CPU disegno"],
  ["Active draw calls / triangles","Chamadas / triângulos ativos","Llamadas / triángulos activos","Chiamate / triangoli attivi"],
  ["Last draw calls / triangles","Últimas chamadas / triângulos","Últimas llamadas / triángulos","Ultime chiamate / triangoli"],
  ["Three-reported totals · CPU submission only · not GPU presentation FPS","Totais informados pelo Three · envio da CPU · não é FPS da GPU","Totales de Three · envío de CPU · no son FPS de GPU","Totali Three · invio CPU · non FPS di presentazione GPU"],
]);
const fmt=n=>finite(n)?n.toFixed(1):"—";
const integer=n=>finite(n)?Math.round(n).toLocaleString("en-US"):"—";
export function formatEditorDiagnostics(report,language="en"){
  const t=text=>tr(text,language);
  const status=report.mode==="frozen"?"Capture stopped":report.status==="active"?"Active":report.status==="idle"?"Idle / on demand":"Paused or loading";
  const config=report.lastConfiguration,draw=report.lastActiveDraw??report.lastDraw,last=draw?.info??{};
  const lines=[t(status)+(report.truncated?" · "+t("Capture limit reached"):""),
    config?[config.regionId,config.preset,config.mode,config.gesture,config.scale==null?"":`×${config.scale}`].filter(Boolean).join(" · "):"",
    `${t("Active callbacks / draws")}: ${report.activeCallbacks} / ${report.renderedFrames}`,
    `${t("rAF interval")}: p50 ${fmt(report.rafIntervalMs.p50)} · p95 ${fmt(report.rafIntervalMs.p95)} ms · ${fmt(report.rafIntervalMs.observedRate)}/s`,
    `${t("Draw interval")}: p50 ${fmt(report.drawIntervalMs.p50)} · p95 ${fmt(report.drawIntervalMs.p95)} ms · ${fmt(report.drawIntervalMs.observedRate)}/s`,
    ...[["CPU total","total"],["CPU update","update"],["CPU draw","draw"]].map(([label,key])=>`${t(label)}: p50 ${fmt(report.cpuMs[key].p50)} · p95 ${fmt(report.cpuMs[key].p95)} ms`),
    `${t(report.lastActiveDraw?"Active draw calls / triangles":"Last draw calls / triangles")}: ${integer(last.calls)} / ${integer(last.triangles)} (p50 ${integer(report.rendererReported.calls.p50)} / ${integer(report.rendererReported.triangles.p50)})`,
    draw?.passes.map(p=>`${p.name}: ${integer(p.info.calls)}/${integer(p.info.triangles)}`).join(" · ")??"",
    config?Object.entries(config.systems).map(([k,v])=>`${k}:${v?"+":"−"}`).join(" "):"",
    report.mixedConfiguration?t("Configuration changed; reset for a fair comparison."):"",
    t("Three-reported totals · CPU submission only · not GPU presentation FPS")];
  return lines.filter(Boolean).join("\n");
}

// URL-enabled only; disabled callers get null without any panel, timers,
// callbacks, allocations per frame, or network/telemetry. The existing small
// FPS meter stays separate. The capture panel is local, bounded and copyable.
export function createEditorPerformanceDiagnostics({enabled=editorDiagnosticsEnabled(),language="en",mount,now=()=>performance.now()}={}){
  if(!enabled)return null;
  const collector=new EditorPerformanceDiagnostics();
  const doc=mount?.ownerDocument??globalThis.document;
  const panel=doc.createElement("aside");
  panel.setAttribute("aria-label",tr("Editor performance capture",language));
  panel.style.cssText="position:fixed;right:10px;bottom:12px;z-index:10000;width:min(420px,calc(100vw - 20px));max-height:48vh;overflow:auto;padding:8px;background:#141421e8;color:#fff7e4;border:1px solid #69718a;font:11px/1.35 monospace;box-shadow:0 2px 8px #0008";
  const title=doc.createElement("strong");title.textContent=tr("Editor performance capture",language);
  const controls=doc.createElement("div");controls.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0";
  const pre=doc.createElement("pre");pre.style.cssText="margin:0;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text";
  const button=label=>{const el=doc.createElement("button");el.type="button";el.textContent=tr(label,language);el.style.cssText="font:inherit;cursor:pointer;padding:4px 6px";controls.append(el);return el;};
  const capture=button("Start capture"),reset=button("Reset"),copy=button("Copy JSON");
  panel.append(title,controls,pre);(mount??doc.body).append(panel);
  let lastPaint=-Infinity,showingJson=false,idleTimer=null;
  function paint(force=false){
    const t=now();if(!force&&t-lastPaint<300)return;
    lastPaint=t;
    if(!showingJson)pre.textContent=formatEditorDiagnostics(collector.report(),language);
    capture.textContent=tr(collector.mode==="capture"?"Stop capture":"Start capture",language);
    if(!showingJson)copy.textContent=tr("Copy JSON",language);
  }
  function stopIdleCheck(){
    if(idleTimer!==null){clearTimeout(idleTimer);idleTimer=null;}
  }
  // Overlay-only paint can have active callbacks without a scene draw, so
  // the existing draw-idle meter need not rearm. One enabled-only delayed
  // check follows the actual callback instead. Continuously scheduled
  // frames keep their long stalls in the interval sample.
  function armIdleCheck(){
    if(collector.mode==="frozen"||collector.lastContinuous||!collector.lastState?.active||collector.status!=="active"){
      stopIdleCheck();return;
    }
    if(idleTimer!==null)return;
    idleTimer=setTimeout(()=>{
      idleTimer=null;
      if(collector.idle("idle",now()))paint(true);
      else armIdleCheck();
    },Math.max(1,250-(now()-collector.lastCallbackEnd)));
  }
  capture.onclick=()=>{showingJson=false;stopIdleCheck();if(collector.mode==="capture")collector.stopCapture();else collector.startCapture();paint(true);};
  reset.onclick=()=>{showingJson=false;stopIdleCheck();collector.reset();paint(true);};
  copy.onclick=async()=>{
    const json=JSON.stringify(collector.report(),null,2);
    try{
      if(!globalThis.navigator?.clipboard?.writeText)throw Error("clipboard unavailable");
      await globalThis.navigator.clipboard.writeText(json);copy.textContent=tr("Copied",language);
    }catch{
      collector.stopCapture();stopIdleCheck();showingJson=true;pre.textContent=json;copy.textContent=tr("Select and copy JSON",language);
      const selection=doc.getSelection?.(),range=doc.createRange?.();
      if(selection&&range){range.selectNodeContents(pre);selection.removeAllRanges();selection.addRange(range);}
    }
  };
  paint(true);
  return {
    frame(raf,step){
      if(collector.mode==="frozen")return step();
      collector.beginFrame(raf,now());let result,failed=true;
      try{result=step();failed=false;return result;}
      finally{collector.endFrame(now(),{continuous:result?.continuous,failed});paint();armIdleCheck();}
    },
    state:value=>collector.state(value),
    beginDraw:start=>collector.beginDraw(start),
    pass:(name,info)=>collector.pass(name,info),
    endDraw:(end,info)=>collector.endDraw(end,info),
    note:(label,count)=>collector.note(label,count),
    idle:(reason="idle")=>{if(collector.idle(reason,now()))stopIdleCheck();else armIdleCheck();paint(true);},
    report:()=>collector.report(),
    dispose:()=>{stopIdleCheck();panel.remove();},
  };
}
