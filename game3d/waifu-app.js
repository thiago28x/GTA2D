import { waifuText } from "./waifu-copy.js";
import { portraitElement } from "./npc-ui.js";
import { gamePage } from "./mobile-orientation.js";

export function createWaifuApp({apiUrl,getToken,onStatus,onAlert,getPortrait,el,button}) {
  let status=null, body=null, pane="inbox", current=null, locale="en", problem=null, loading=false;
  let hasLoaded=false, fetching=null, registration=null, pushLocal=false, initialized=false;
  const histories=new Map(), drafts=new Map(), pending=new Map(), versions=new Map();
  let earnedContacts=[];
  const W=(key,vars)=>waifuText(locale,key,vars);
  const accountLanguage=()=>locale==="pt"?"pt-BR":locale || "en";
  const tz=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
  const configBody=fields=>({locale:accountLanguage(),timeZone:tz(),...fields});
  const pushSupported=()=>window.isSecureContext && "serviceWorker" in navigator &&
    "PushManager" in window && "Notification" in window;
  async function api(path,payload) {
    const token=getToken();
    if (!token) throw new Error("UNAUTHORIZED");
    const res=await fetch(apiUrl.replace(/\/$/,"")+"/api/waifus/"+path,{
      method:payload ? "POST" : "GET",cache:"no-store",
      headers:{Authorization:"Bearer "+token,...(payload?{"Content-Type":"application/json"}:{})},
      ...(payload?{body:JSON.stringify(payload)}:{}),signal:AbortSignal.timeout(23000),
    });
    const result=await res.json();
    if (!res.ok || result.error) throw new Error(result.error??"WAIFU_UNAVAILABLE");
    return result;
  }
  const settings=fields=>api("settings",configBody(fields));
  const bar=text=>el("p","dockside-note",text);
  const authorized=npc=>status?.enabled && status.threads.some(t=>t.id===npc);
  const threads=()=>{
    const confirmed=status?.threads??[];
    const seen=new Set(confirmed.map(thread=>thread.id));
    return [...confirmed,...earnedContacts.filter(contact=>!seen.has(contact.id)).map(contact=>({
      ...contact,presetId:contact.bodyPreset,localOnly:true,
    }))];
  };
  const selected=()=>threads().find(x=>x.id===current);
  function report(error) {
    problem=error?.name==="TimeoutError" || error instanceof TypeError ? "WAIFU_UNAVAILABLE" : error.message;
    render();
  }
  async function refresh(bill=false) {
    if (fetching) return fetching;
    fetching=(async()=>{
      try {
        const next=await api("status"+(bill?"?billing=1":""));
        const prev=status;
        status=next;
        onStatus?.(prev,next);
        if (prev?.enabled && next.enabled && !next.mutedAlerts) {
          const old=new Map(prev.threads.map(t=>[t.id,t]));
          const fresh=next.threads.find(t=>t.unread && !t.muted && t.lastKind==="checkin" &&
            old.get(t.id)?.lastId!==t.lastId && (current!==t.id || !body));
          if (fresh) onAlert?.(fresh.id,W("alert"));
        }
        if (body && current && authorized(current) && !pending.has(current)) {
          const previous=prev?.threads?.find(t=>t.id===current);
          if(!previous || previous.lastId!==selected().lastId) {
            problem=null;
            void loadThread(current);
          }
        }
        if (body && (!prev || JSON.stringify(prev)!==JSON.stringify(next))) render();
      } catch (error) {
        if (body && !status) report(error);
      }
      finally { hasLoaded=true; fetching=null; if(body && !status) render(); }
      return status;
    })();
    return fetching;
  }
  async function loadThread(npc, older=false) {
    if (!authorized(npc)) return;
    const last=histories.get(npc);
    const version=(versions.get(npc)??0)+1;
    versions.set(npc,version);
    if (!last && current===npc) { loading=true; render(); }
    try {
      const before=older && last?.messages[0]?.id;
      const page=await api("history?npc="+encodeURIComponent(npc)+(before?"&before="+before:""));
      if (version!==versions.get(npc)) return;
      if (before) histories.set(npc,{messages:[...page.messages,...last.messages],more:page.more});
      else histories.set(npc,page);
      if (body && current===npc && !document.hidden && page.messages.length && !before) {
        const newest=page.messages.at(-1).id;
        void api("thread",{op:"read",npc,readThrough:newest}).then(()=>{
          const thread=selected();
          if (thread && thread.lastId===newest && current===npc) {
            thread.unread=false; onStatus?.(status,status);
          }
        }).catch(()=>{});
      }
    } catch(error) { if (current===npc && version===versions.get(npc)) report(error); }
    finally {
      if (current===npc && version===versions.get(npc)) { loading=false; render(!older); }
    }
  }
  function enter(npc=null) {
    problem=null; current=npc; pane=npc?"thread":"inbox"; loading=false; render();
    if (authorized(npc)) void loadThread(npc);
  }
  async function action(work) {
    problem=null;
    try { await work(); await refresh(); }
    catch(error) { report(error); }
    render();
  }
  async function send() {
    const npc=current, text=(drafts.get(npc)??"").trim();
    if (!authorized(npc) || !text || pending.has(npc) || !status?.consent || !status.aiReady ||
        (!status.paid && status.remaining===0)) return;
    const prior=histories.get(npc)?.sendAttempt;
    const id=prior?.text===text ? prior.id : crypto.randomUUID();
    const history=histories.get(npc)??{messages:[],more:false};
    histories.set(npc,{...history,sendAttempt:{id,text}});
    problem=null; pending.set(npc,text); render(true);
    try {
      await api("send",{npc,id,text,locale:accountLanguage()});
      if (drafts.get(npc)?.trim()===text) drafts.delete(npc);
      await loadThread(npc);
    } catch (error) {
      // Preserve idempotency after network loss or an in-flight response.
      // An explicit server rejection can start a fresh attempt on next send.
      if (!(error instanceof TypeError) && error.name!=="TimeoutError" && error.message!=="WAIFU_PENDING") {
        const prior=histories.get(npc);
        if (prior) delete prior.sendAttempt;
      }
      if (current===npc) report(error);
    } finally {
      pending.delete(npc);
      await refresh();
      if (current===npc) render(true);
    }
  }
  function preparePush() {
    if (!status?.consent || !status?.pushKey || !pushSupported() || registration) return;
    registration=navigator.serviceWorker.register("/game3d/waifu-sw.js",{updateViaCache:"none"}).then(async reg=>{
      if (!reg.active && reg.installing) await new Promise(resolve=>{
        const timer=setTimeout(resolve,5000);
        reg.installing.addEventListener("statechange",function done() {
          if (["activated","redundant"].includes(this.state)) { clearTimeout(timer); resolve(); }
        });
      });
      pushLocal=Boolean(await reg.pushManager.getSubscription()) && status.deviceCount>0;
      if (body && pane==="settings") render();
      return reg;
    }).catch(()=>{ registration=null; return null; });
  }
  async function togglePush() {
    if (!pushSupported() || !status?.pushKey) throw new Error("WAIFU_PUSH_UNAVAILABLE");
    // Permission must come straight from this settings button click.
    const allowed=pushLocal ? "granted" : await Notification.requestPermission();
    if (allowed!=="granted") throw new Error("WAIFU_PUSH_UNAVAILABLE");
    preparePush();
    const reg=await registration;
    if (!reg?.active) throw new Error("WAIFU_PUSH_UNAVAILABLE");
    let sub=await reg.pushManager.getSubscription();
    if (pushLocal && sub) {
      await api("push/off",{endpoint:sub.endpoint});
      await sub.unsubscribe();
      pushLocal=false;
      return;
    }
    const key=Uint8Array.from(atob(status.pushKey.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
    if (!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    try { await api("push/on",sub.toJSON()); }
    catch (error) { await sub.unsubscribe().catch(()=>{}); throw error; }
    pushLocal=true;
  }
  async function goBilling(kind) {
    const data=await api(kind,{});
    if (data.url) {
      let url;
      try { url=new URL(data.url); } catch { throw new Error("WAIFU_BILLING_UNAVAILABLE"); }
      if (url.protocol!=="https:" || !["checkout.stripe.com","billing.stripe.com"].includes(url.hostname))
        throw new Error("WAIFU_BILLING_UNAVAILABLE");
      gamePage().location.assign(url.href);
    }
  }
  function settingCheckbox(label,checked,enabled,change) {
    const wrap=el("label","waifu-setting");
    const input=el("input","");
    input.type="checkbox"; input.checked=checked; input.disabled=!enabled;
    input.onchange=()=>{ input.disabled=true; void action(()=>change(input.checked)); };
    wrap.append(input,el("span","",W(label)));
    return wrap;
  }
  function control(key,click,classes="") {
    const b=button(classes,W(key));
    b.onclick=click;
    return b;
  }
  function consentBlock(root) {
    root.append(bar(W("consent")));
    if (!status.consent) root.append(control("enable",()=>void action(()=>settings({consent:true})),"is-primary"));
  }
  function plan(root) {
    root.append(bar(status.paid?W("unlimited"):W("remaining",{n:status.remaining})));
    const actions=el("div","dockside-actions");
    if (status.billingReady) {
      if (!status.paid) {
        root.append(bar(W("pay")),bar(W("renew")));
        if (status.consent && status.aiReady) actions.append(control("subscribe",()=>void action(()=>goBilling("checkout")),"is-primary"));
      }
      if (status.checkoutCustomer) actions.append(control("manage",()=>void action(()=>goBilling("portal"))),
        control("refresh",()=>void action(()=>refresh(true))));
    }
    root.append(actions);
  }
  function render(scroll=false) {
    if (!body) return;
    const active=body.querySelector(".waifu-draft");
    const wasFocused=active && document.activeElement===active;
    const selection=wasFocused ? [active.selectionStart,active.selectionEnd] : null;
    const oldScroll=body.querySelector(".waifu-messages")?.scrollTop??0;
    const root=el("div","waifu-app");
    const top=el("div","waifu-nav");
    if (pane!=="inbox") top.append(control("back",()=>enter()));
    if (pane!=="settings") top.append(control("settings",()=>{pane="settings";current=null;problem=null;preparePush();render();}));
    root.append(top);
    if (problem) {
      const note=bar(W(problem)); note.setAttribute("role","status");
      root.append(note);
    }
    if (!status?.enabled) {
      root.append(bar(W(hasLoaded?"WAIFU_UNAVAILABLE":"loading")),
        control("retry",()=>void refresh(true)));
    } else if (pane==="settings") {
      consentBlock(root);
      plan(root);
      if (status.consent) {
        root.append(settingCheckbox("checkins",status.proactive,status.paid,next=>settings({proactive:next})),
          bar(W("quiet")),settingCheckbox("muteAll",status.mutedAlerts,true,next=>settings({mutedAlerts:next})),
          bar(W("pushDetail")));
        if (status.pushKey && pushSupported()) root.append(control(pushLocal?"pushOff":"pushOn",()=>void action(togglePush)));
        if (status.deviceCount) root.append(control("pushAllOff",()=>void action(async()=>{
          await api("push/off",{});
          const local=await (await registration)?.pushManager.getSubscription();
          await local?.unsubscribe();
          pushLocal=false;
        })));
        root.append(control("disable",()=>void action(()=>settings({consent:false}))));
      }
    } else if (pane==="thread") {
      const thread=selected();
      if (!thread) root.append(bar(W(threads().length?"WAIFU_CONTACT_LOCKED":"empty")));
      else if(thread.localOnly) {
        root.append(el("strong","",thread.name),bar(W("contactSync")),control("retry",()=>void refresh()));
      } else {
        const header=el("div","dockside-from");
        const profile=el("div","");
        profile.append(el("strong","",thread.name),el("small","",W("fiction")));
        header.append(portraitElement(thread,"npc-portrait-sm",null,()=>getPortrait?.(thread.presetId)),profile);
        root.append(header);
        const page=histories.get(current);
        const messages=el("div","waifu-messages");
        messages.setAttribute("role","log");
        if (page?.more) messages.append(control("older",()=>void loadThread(thread.id,true)));
        for (const msg of page?.messages??[]) {
          messages.append(el("p","waifu-message "+(msg.kind==="player"?"is-player":""),msg.text));
        }
        if (loading || !page?.messages.length) messages.append(bar(W(loading?"loading":"noMessages")));
        if (pending.has(current)) messages.append(el("p","waifu-message is-player",pending.get(current)),bar(W("thinking")));
        root.append(messages);
        if (!status.consent) consentBlock(root);
        else if (status.aiReady && (status.paid || status.remaining>0)) {
          const compose=el("form","waifu-compose");
          const input=el("textarea","waifu-draft");
          input.maxLength=500; input.rows=2; input.value=drafts.get(current)??"";
          input.placeholder=W("draft"); input.setAttribute("aria-label",W("draft"));
          const submit=control("send",null,"is-primary");
          submit.type="submit"; submit.disabled=!input.value.trim() || pending.has(current);
          compose.onsubmit=event=>{event.preventDefault();void send();};
          input.oninput=()=>{drafts.set(thread.id,input.value);submit.disabled=!input.value.trim()||pending.has(thread.id);};
          input.onkeydown=event=>{
            if (event.key==="Enter" && !event.shiftKey && !event.isComposing) {
              event.preventDefault();event.stopPropagation();
              if (!submit.disabled) void send();
            }
          };
          compose.append(input,submit); root.append(compose,bar(status.paid?W("unlimited"):W("remaining",{n:status.remaining})));
        } else {
          root.append(bar(W(status.aiReady?(status.billingReady?"WAIFU_DEMO_USED":"WAIFU_DEMO_BILLING_OFF"):"WAIFU_UNAVAILABLE")));
          plan(root);
        }
        const actions=el("div","waifu-nav");
        actions.append(control(thread.muted?"unmute":"mute",()=>void action(()=>api("thread",{op:"mute",npc:thread.id,muted:!thread.muted}))),
          control("delete",()=>{if (window.confirm(W("confirmDelete"))) void action(async()=>{
            await api("thread",{op:"delete",npc:thread.id});
            histories.delete(thread.id);drafts.delete(thread.id);await loadThread(thread.id);
          });}));
        root.append(actions);
      }
    } else {
      plan(root);
      const roster=threads();
      if (!roster.length) root.append(bar(W("empty")));
      const list=el("div","dockside-list");
      for (const thread of roster) {
        const row=button("dockside-list-row","");
        row.append(portraitElement(thread,"npc-portrait-sm",null,()=>getPortrait?.(thread.presetId)),
          el("strong","dockside-row-copy",thread.name));
        if (thread.unread) row.append(el("small","dockside-row-meta is-unread",W("new")));
        row.onclick=()=>enter(thread.id);
        list.append(row);
      }
      root.append(list);
    }
    body.replaceChildren(root);
    const log=root.querySelector(".waifu-messages");
    if (log) log.scrollTop=scroll?log.scrollHeight:oldScroll;
    const next=root.querySelector(".waifu-draft");
    if (selection && next) {
      next.focus({preventScroll:true}); next.setSelectionRange(...selection);
    }
  }
  const poll=async()=>{
    if (document.hidden || status?.enabled===false) return;
    await refresh();
    if (status?.consent) void api("active",{}).catch(()=>{});
  };
  return {
    init() {
      if (initialized) return;
      initialized=true;
      void poll();
      setInterval(()=>void poll(),25000);
      document.addEventListener("visibilitychange",()=>{if(!document.hidden) void poll();});
    },
    mount(nextBody,npc) {
      body=nextBody;
      enter(npc);
      void refresh(true);
    },
    unmount() {body=null;current=null;},
    get status(){return status;},
    setContacts(contacts){earnedContacts=contacts;render();},
    refreshContacts(){
      if(status?.enabled===false)return;
      if(fetching)void fetching.then(()=>refresh());
      else void refresh();
    },
    setLanguage(next){locale=next;render();},
  };
}
