import { waifuText } from "./waifu-copy.js";
import {homeGuestText} from "./home-guest-copy.js";
import { portraitElement } from "./npc-ui.js";
import { gamePage } from "./mobile-orientation.js";
import { isFeatureEnabled } from "../shared/platform-runtime.js";
import { createWaifuAccountScope, createWaifuStatusReads, WaifuHistoryReads, mergeWaifuHistory, waifuHistoryScroll, waifuPendingText, waifuMessageBaseline, waifuSendAttempt, retainWaifuAttempt } from "./waifu-app-state.js";

export function createWaifuApp({apiUrl,getToken,onStatus,onAlert,getPortrait,el,button,onInviteHome,homeInviteProblem}) {
  let status=null, body=null, pane="inbox", current=null, locale="en", problem=null, loading=false;
  let hasLoaded=false, registration=null, pushLocal=false, initialized=false;
  const histories=new Map(), drafts=new Map(), pending=new Map(), attempts=new Map(), deleting=new Set();
  const accountScope=createWaifuAccountScope(getToken);
  const statusReads=createWaifuStatusReads(scope=>accountScope.isCurrent(scope));
  const historyReads=new WaifuHistoryReads(), portraitCache=new Map();
  let earnedContacts=[], contactsSignature="", renderedThread=null, billingPending=false;
  function syncAccount() {
    const result=accountScope.sync();
    if (result.changed) {
      const before=status;
      status=null; hasLoaded=false; registration=null; pushLocal=false; billingPending=false;
      problem=null; loading=false; current=null; pane="inbox"; renderedThread=null;
      earnedContacts=[]; contactsSignature="";
      histories.clear(); drafts.clear(); pending.clear(); attempts.clear(); deleting.clear(); historyReads.clear(); statusReads.clear();
      portraitCache.clear();
      if (before) onStatus?.(before,{enabled:false,threads:[]});
      render();
    }
    return result.scope;
  }
  function currentScope(scope) { return syncAccount()===scope; }
  function assertScope(scope) { if (!currentScope(scope)) throw new Error("STALE_WAIFU_SESSION"); }
  function portrait(presetId) {
    if (!presetId) return null;
    if (portraitCache.has(presetId)) return portraitCache.get(presetId);
    const src=getPortrait?.(presetId);
    if (src && typeof presetId==="string") {
      if (portraitCache.size>=128) portraitCache.delete(portraitCache.keys().next().value);
      portraitCache.set(presetId,src);
    }
    return src;
  }
  const W=(key,vars)=>waifuText(locale,key,vars);
  const accountLanguage=()=>locale==="pt"?"pt-BR":locale || "en";
  const tz=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
  const configBody=fields=>({locale:accountLanguage(),timeZone:tz(),...fields});
  const pushSupported=()=>window.isSecureContext && "serviceWorker" in navigator &&
    "PushManager" in window && "Notification" in window;
  async function api(path,payload,scope=syncAccount()) {
    assertScope(scope);
    if (!scope.token) throw new Error("UNAUTHORIZED");
    const res=await fetch(apiUrl.replace(/\/$/,"")+"/api/waifus/"+path,{
      method:payload ? "POST" : "GET",cache:"no-store",
      headers:{Authorization:"Bearer "+scope.token,...(payload?{"Content-Type":"application/json"}:{})},
      ...(payload?{body:JSON.stringify(payload)}:{}),signal:AbortSignal.timeout(23000),
    });
    let result;
    try { result=await res.json(); }
    catch { const error=new Error("WAIFU_UNAVAILABLE"); error.ambiguous=Boolean(payload); throw error; }
    assertScope(scope);
    if (!result || typeof result!=="object") {
      const error=new Error("WAIFU_UNAVAILABLE");error.ambiguous=Boolean(payload);throw error;
    }
    if (!res.ok || result.error) {
      const error=new Error(result.error??"WAIFU_UNAVAILABLE");
      error.ambiguous=Boolean(payload && res.status>=500);throw error;
    }
    return result;
  }
  const settings=(fields,scope)=>api("settings",configBody(fields),scope);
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
  const errorCode=error=>error?.name==="TimeoutError" || error instanceof TypeError ? "WAIFU_UNAVAILABLE" : error?.message||"WAIFU_UNAVAILABLE";
  function report(error) {
    problem=errorCode(error);
    render();
  }
  function refresh(bill=false) {
    const scope=syncAccount();
    return statusReads.run(scope,bill,async()=>{
      try {
        const next=await api("status"+(bill?"?billing=1":""),undefined,scope);
        if (!currentScope(scope)) return null;
        if (typeof next.enabled!=="boolean" || next.enabled&&!Array.isArray(next.threads)) throw new Error("WAIFU_UNAVAILABLE");
        if (bill) problem=null;
        const prev=status;
        status=next;
        onStatus?.(prev,next);
        if (prev?.enabled && next.enabled && !next.mutedAlerts) {
          const old=new Map(prev.threads.map(t=>[t.id,t]));
          const fresh=next.threads.find(t=>t.unread && !t.muted && t.lastKind==="checkin" &&
            old.get(t.id)?.lastId!==t.lastId && (current!==t.id || !body));
          if (fresh) onAlert?.(fresh.id,W("alert"));
        }
        if (body && current && authorized(current) && !pending.has(current) && !deleting.has(current)) {
          const previous=prev?.threads?.find(t=>t.id===current);
          if(!previous || previous.lastId!==selected()?.lastId) {
            problem=null;
            if (previous || !historyReads.has(current,"latest")) void loadThread(current,false,Boolean(previous));
          }
        }
        if (body && (bill || !prev || JSON.stringify(prev)!==JSON.stringify(next))) render();
      } catch (error) {
        if (currentScope(scope) && body && (!status || bill)) report(error);
      } finally {
        if (currentScope(scope)) { hasLoaded=true; if(body && !status) render(); }
      }
      return currentScope(scope)?status:null;
    });
  }
  function loadThread(npc,older=false,force=false) {
    const scope=syncAccount();
    if (!authorized(npc) || deleting.has(npc)) return Promise.resolve(null);
    const last=histories.get(npc),before=older?last?.messages[0]?.id:null;
    if (older && (!before || !last.more)) return Promise.resolve(null);
    const {request,reused}=historyReads.begin(scope,npc,before,force);
    if (reused) return request.promise;
    if (!last && current===npc) loading=true;
    if (body && current===npc && (!last || older)) render();
    request.promise=(async()=>{
      let applied=false;
      try {
        const page=await api("history?npc="+encodeURIComponent(npc)+(before?"&before="+encodeURIComponent(before):""),undefined,scope);
        if (!currentScope(scope) || !historyReads.isCurrent(request)) return;
        const merged=mergeWaifuHistory(histories.get(npc),page,before);
        if (!merged) return;
        histories.set(npc,merged);
        applied=true;
        if (current===npc) problem=null;
        if (body && current===npc && !document.hidden && page.messages.length && !before) {
          const newest=page.messages.at(-1).id;
          const known=selected();
          if (known?.unread||known?.lastId!==newest) void api("thread",{op:"read",npc,readThrough:newest},scope).then(()=>{
            if (!currentScope(scope)) return;
            const thread=selected();
            if (thread && thread.lastId===newest && current===npc && thread.unread) {
              thread.unread=false; onStatus?.(status,status);
            }
          }).catch(()=>{});
        }
      } catch(error) {
        if (currentScope(scope) && current===npc && historyReads.isCurrent(request)) problem=errorCode(error);
      } finally {
        if (currentScope(scope) && historyReads.finish(request) && current===npc) {
          if (!historyReads.has(npc,"latest")) loading=false;
          render(applied?(older?"prepend":"latest"):false);
        }
      }
    })();
    return request.promise;
  }
  function enter(npc=null) {
    syncAccount();
    problem=null; current=npc; pane=npc?"thread":"inbox";
    loading=Boolean(npc&&!histories.has(npc)&&historyReads.has(npc,"latest")); render();
    if (authorized(npc)) void loadThread(npc);
  }
  async function action(work,owner=accountScope.current) {
    const scope=syncAccount();
    if (owner!==scope) return;
    const startPane=pane,startThread=current;
    problem=null;
    try { await work(scope); if (currentScope(scope)) await refresh(); }
    catch(error) { if (currentScope(scope)&&pane===startPane&&current===startThread) report(error); }
    if (currentScope(scope)) render();
  }
  async function send() {
    const scope=syncAccount();
    const npc=current, text=(drafts.get(npc)??"").trim();
    if (!authorized(npc) || !text || pending.has(npc) || deleting.has(npc) || !status?.consent || !status.aiReady ||
        (!status.paid && status.remaining===0)) return;
    const attempt=waifuSendAttempt(attempts.get(npc),text,()=>crypto.randomUUID());
    const {id}=attempt;attempts.set(npc,attempt);
    const afterId=waifuMessageBaseline(histories.get(npc)?.messages.at(-1)?.id,selected()?.lastId);
    const inFlight={id,text,accepted:false,afterId};
    problem=null; pending.set(npc,inFlight); render(true);
    try {
      await api("send",{npc,id,text,locale:accountLanguage()},scope);
      if (!currentScope(scope)) return;
      inFlight.accepted=true;
      attempts.delete(npc);
      if (drafts.get(npc)?.trim()===text) drafts.delete(npc);
      // A previous history GET may have started before this send committed.
      await loadThread(npc,false,true);
    } catch (error) {
      if (!currentScope(scope)) return;
      // Network/parse ambiguity always retains the original request ID.
      if (!retainWaifuAttempt(error)) {
        attempts.delete(npc);
      }
      if (current===npc) problem=errorCode(error);
    } finally {
      if (currentScope(scope) && pending.get(npc)===inFlight) {
        pending.delete(npc);
        if (current===npc) render(true);
        await refresh();
      }
    }
  }
  async function deleteThread(npc,scope) {
    if (pending.has(npc)||deleting.has(npc)) return;
    deleting.add(npc);historyReads.invalidate(npc);loading=false;render();
    let removed=false;
    try {
      await api("thread",{op:"delete",npc},scope);
      if (!currentScope(scope)) return;
      histories.delete(npc);drafts.delete(npc);attempts.delete(npc);
      removed=true;
    } finally {
      if (currentScope(scope)) {
        deleting.delete(npc);
        if (removed) await loadThread(npc,false,true);
        render();
      }
    }
  }
  function preparePush(scope=syncAccount()) {
    if (!status?.consent || !status?.pushKey || !pushSupported() || registration) return;
    registration=navigator.serviceWorker.register("/game3d/waifu-sw.js",{updateViaCache:"none"}).then(async reg=>{
      if (!reg.active && reg.installing) await new Promise(resolve=>{
        const timer=setTimeout(resolve,5000);
        reg.installing.addEventListener("statechange",function done() {
          if (["activated","redundant"].includes(this.state)) { clearTimeout(timer); resolve(); }
        });
      });
      const sub=await reg.pushManager.getSubscription();
      if (currentScope(scope)) {
        pushLocal=Boolean(sub) && status?.deviceCount>0;
        if (body && pane==="settings") render();
      }
      return reg;
    }).catch(()=>{ if(currentScope(scope))registration=null; return null; });
  }
  async function togglePush(scope) {
    assertScope(scope);
    if (!pushSupported() || !status?.pushKey) throw new Error("WAIFU_PUSH_UNAVAILABLE");
    // Permission must come straight from this settings button click.
    const allowed=pushLocal ? "granted" : await Notification.requestPermission();
    if (allowed!=="granted") throw new Error("WAIFU_PUSH_UNAVAILABLE");
    assertScope(scope);
    preparePush(scope);
    const reg=await registration;
    assertScope(scope);
    if (!reg?.active) throw new Error("WAIFU_PUSH_UNAVAILABLE");
    let sub=await reg.pushManager.getSubscription();
    assertScope(scope);
    if (pushLocal && sub) {
      await api("push/off",{endpoint:sub.endpoint},scope);
      await sub.unsubscribe();
      if(currentScope(scope))pushLocal=false;
      return;
    }
    const key=Uint8Array.from(atob(status.pushKey.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
    if (!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    assertScope(scope);
    try { await api("push/on",sub.toJSON(),scope); }
    catch (error) { if (currentScope(scope)) await sub.unsubscribe().catch(()=>{}); throw error; }
    pushLocal=true;
  }
  async function goBilling(kind,scope) {
    if (billingPending) return;
    billingPending=true;render();
    try {
      const data=await api(kind,{},scope);
      assertScope(scope);
      if (data.url) {
      let url;
      try { url=new URL(data.url); } catch { throw new Error("WAIFU_BILLING_UNAVAILABLE"); }
      if (url.protocol!=="https:" || !["checkout.stripe.com","billing.stripe.com"].includes(url.hostname))
        throw new Error("WAIFU_BILLING_UNAVAILABLE");
      gamePage().location.assign(url.href);
      }
    } finally { if (currentScope(scope))billingPending=false; }
  }
  function settingCheckbox(label,checked,enabled,change) {
    const wrap=el("label","waifu-setting");
    const input=el("input","");
    input.type="checkbox"; input.checked=checked; input.disabled=!enabled;
    const owner=accountScope.current;
    input.onchange=()=>{ if(!currentScope(owner))return;const next=input.checked;input.disabled=true;void action(scope=>change(next,scope),owner); };
    wrap.append(input,el("span","",W(label)));
    return wrap;
  }
  function control(key,click,classes="") {
    const b=button(classes,W(key)),owner=accountScope.current;
    b.onclick=click?()=>{if(currentScope(owner))click(owner);}:null;
    return b;
  }
  function consentBlock(root) {
    root.append(bar(W("consent")));
    if (!status.consent) root.append(control("enable",()=>void action(scope=>settings({consent:true},scope)),"is-primary"));
  }
  function plan(root) {
    root.append(bar(status.paid?W("unlimited"):W("remaining",{n:status.remaining})));
    const actions=el("div","dockside-actions");
    if (status.billingReady && isFeatureEnabled("externalStore")) {
      if (!status.paid) {
        root.append(bar(W("pay")),bar(W("renew")));
        if (status.consent && status.aiReady) {
          const subscribe=control("subscribe",()=>void action(scope=>goBilling("checkout",scope)),"is-primary");
          subscribe.disabled=billingPending;actions.append(subscribe);
        }
      }
      if (status.checkoutCustomer) {
        const manage=control("manage",()=>void action(scope=>goBilling("portal",scope)));manage.disabled=billingPending;
        actions.append(manage,control("refresh",()=>void refresh(true)));
      }
    }
    root.append(actions);
  }
  function render(scroll=false) {
    if (!accountScope.isCurrent(accountScope.current)) {syncAccount();return;}
    if (!body) return;
    const owner=accountScope.current;
    const active=body.querySelector(".waifu-draft");
    const sameThread=pane==="thread" && renderedThread===current;
    const wasFocused=sameThread && active && document.activeElement===active;
    const selection=wasFocused ? [active.selectionStart,active.selectionEnd] : null;
    const oldLog=sameThread?body.querySelector(".waifu-messages"):null;
    const oldScroll=oldLog?.scrollTop??0,oldHeight=oldLog?.scrollHeight??0,oldViewport=oldLog?.clientHeight??0;
    const root=el("div","waifu-app");
    const top=el("div","waifu-nav");
    if (pane!=="inbox") top.append(control("back",()=>enter()));
    if (pane!=="settings") top.append(control("settings",()=>{pane="settings";current=null;problem=null;preparePush();render();}));
    const homeContact=pane==="thread" && earnedContacts.find(c=>c.id===current);
    let inviteLocked=null;
    if(onInviteHome && homeContact){
      const inviteId=current;
      const invite=button("",homeGuestText("invite",locale));
      inviteLocked=homeInviteProblem?.(homeContact);
      invite.disabled=Boolean(inviteLocked);
      invite.dataset.homeInvite="";
      invite.onclick=()=>{if(currentScope(owner) && current===inviteId)onInviteHome(inviteId);};
      top.append(invite);
    }
    root.append(top);
    if(inviteLocked)root.append(bar(homeGuestText(inviteLocked,locale)));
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
        root.append(settingCheckbox("checkins",status.proactive,status.paid,(next,scope)=>settings({proactive:next},scope)),
          bar(W("quiet")),settingCheckbox("muteAll",status.mutedAlerts,true,(next,scope)=>settings({mutedAlerts:next},scope)),
          bar(W("pushDetail")));
        if (status.pushKey && pushSupported()) root.append(control(pushLocal?"pushOff":"pushOn",()=>void action(togglePush)));
        if (status.deviceCount) root.append(control("pushAllOff",()=>void action(async scope=>{
          await api("push/off",{},scope);
          const local=await (await registration)?.pushManager.getSubscription();
          assertScope(scope);
          await local?.unsubscribe();
          if(currentScope(scope))pushLocal=false;
        })));
        root.append(control("disable",()=>void action(scope=>settings({consent:false},scope))));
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
        header.append(portraitElement(thread,"npc-portrait-sm",null,()=>portrait(thread.presetId)),profile);
        root.append(header);
        const page=histories.get(current);
        const messages=el("div","waifu-messages");
        messages.setAttribute("role","log");
        if (page?.more) {
          const older=control("older",()=>void loadThread(thread.id,true));
          older.disabled=historyReads.has(thread.id,"older")||deleting.has(thread.id);messages.append(older);
        }
        for (const msg of page?.messages??[]) {
          messages.append(el("p","waifu-message "+(msg.kind==="player"?"is-player":""),msg.text));
        }
        if (loading || !page?.messages.length) messages.append(bar(W(loading?"loading":"noMessages")));
        const optimistic=waifuPendingText(pending.get(current),page?.messages);
        if (optimistic) messages.append(el("p","waifu-message is-player",optimistic));
        if (pending.has(current)&&!pending.get(current).accepted) messages.append(bar(W("thinking")));
        root.append(messages);
        if (!status.consent) consentBlock(root);
        else if (status.aiReady && (status.paid || status.remaining>0)) {
          const compose=el("form","waifu-compose");
          const input=el("textarea","waifu-draft");
          input.maxLength=500; input.rows=2; input.value=drafts.get(current)??"";
          input.disabled=deleting.has(current);
          input.placeholder=W("draft"); input.setAttribute("aria-label",W("draft"));
          const submit=control("send",null,"is-primary");
          submit.type="submit"; submit.disabled=!input.value.trim() || pending.has(current) || deleting.has(current);
          compose.onsubmit=event=>{event.preventDefault();if(currentScope(owner))void send();};
          input.oninput=()=>{if(!currentScope(owner))return;drafts.set(thread.id,input.value);submit.disabled=!input.value.trim()||pending.has(thread.id)||deleting.has(thread.id);};
          input.onkeydown=event=>{
            if (event.key==="Enter" && !event.shiftKey && !event.isComposing) {
              event.preventDefault();event.stopPropagation();
              if (!submit.disabled&&currentScope(owner)) void send();
            }
          };
          compose.append(input,submit); root.append(compose,bar(status.paid?W("unlimited"):W("remaining",{n:status.remaining})));
        } else {
          root.append(bar(W(status.aiReady?(status.billingReady?"WAIFU_DEMO_USED":"WAIFU_DEMO_BILLING_OFF"):"WAIFU_UNAVAILABLE")));
          plan(root);
        }
        const actions=el("div","waifu-nav");
        actions.append(control(thread.muted?"unmute":"mute",()=>void action(scope=>api("thread",{op:"mute",npc:thread.id,muted:!thread.muted},scope))),
          control("delete",scope=>{
            if (!pending.has(thread.id)&&!deleting.has(thread.id)&&window.confirm(W("confirmDelete"))&&currentScope(scope)) void action(next=>deleteThread(thread.id,next),scope);
          }));
        actions.lastElementChild.disabled=pending.has(thread.id)||deleting.has(thread.id);
        root.append(actions);
      }
    } else {
      plan(root);
      const roster=threads();
      if (!roster.length) root.append(bar(W("empty")));
      const list=el("div","dockside-list");
      for (const thread of roster) {
        const row=button("dockside-list-row","");
        row.append(portraitElement(thread,"npc-portrait-sm",null,()=>portrait(thread.presetId)),
          el("strong","dockside-row-copy",thread.name));
        if (thread.unread) row.append(el("small","dockside-row-meta is-unread",W("new")));
        row.onclick=()=>{if(currentScope(owner))enter(thread.id);};
        list.append(row);
      }
      root.append(list);
    }
    body.replaceChildren(root);
    renderedThread=pane==="thread"?current:null;
    const log=root.querySelector(".waifu-messages");
    if (log) log.scrollTop=waifuHistoryScroll({mode:scroll,top:oldScroll,height:oldHeight,viewport:oldViewport,nextHeight:log.scrollHeight,sameThread});
    const next=root.querySelector(".waifu-draft");
    if (selection && next) {
      next.focus({preventScroll:true}); next.setSelectionRange(...selection);
    }
  }
  const poll=async()=>{
    const scope=syncAccount();
    if (document.hidden || !scope.token || status?.enabled===false) return;
    await refresh();
    if (currentScope(scope) && status?.consent) void api("active",{},scope).catch(()=>{});
  };
  return {
    init() {
      if (initialized) return;
      initialized=true;
      void poll();
      setInterval(()=>void poll(),25000);
      document.addEventListener("visibilitychange",()=>{if(!document.hidden) void poll();});
      window.addEventListener("storage",()=>{syncAccount();});
    },
    mount(nextBody,npc) {
      syncAccount();
      body=nextBody; renderedThread=null;
      enter(npc);
      void refresh(true);
    },
    unmount() {body=null;current=null;renderedThread=null;},
    get status(){return status;},
    setContacts(contacts){
      syncAccount();
      const next=Array.isArray(contacts)?contacts:[],signature=JSON.stringify(next);
      if (signature===contactsSignature) return;
      contactsSignature=signature;earnedContacts=next;render();
    },
    refreshHomeInvite(){if(pane==="thread")render();},
    refreshContacts(){
      const scope=syncAccount();
      if(status?.enabled===false)return;
      const existing=statusReads.pending;
      if(existing)void existing.then(()=>{if(currentScope(scope))return refresh();}).catch(()=>{});
      else void refresh();
    },
    setLanguage(next){syncAccount();if(locale!==next){locale=next;render();}},
  };
}
