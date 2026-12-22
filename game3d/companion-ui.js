import { currentLanguage } from "../shared/ui-locale.js";
import { companionProfile } from "../shared/companions.js";
import { COMPANION_LINES } from "../shared/companion-copy.js";

const COPY={
  title:["Hang out","Dar uma volta","Pasar el rato"],
  role:["Companion","Companhia","Compañía"],
  open:["Invite for a ride","Convidar pra dar uma volta","Invitar a dar una vuelta"],
  street_only:["Only Kandy (Midnight Bar) and Peaches (Salty Parrot) can ride with you.",
    "Só a Kandy (Midnight Bar) e a Peaches (Salty Parrot) podem ir com você.",
    "Solo Kandy (Midnight Bar) y Peaches (Salty Parrot) pueden ir contigo."],
  unsupported_car:["No passenger seat in this car. Try a Gulf, Corrala, or Countash.",
    "Este carro não tem vaga pra passageira. Tente um Gulf, Corrala ou Countash.",
    "Este auto no tiene asiento disponible para ella. Prueba un Gulf, Corrala o Countash."],
  pull_over:["Slow down so she can get in.",
    "Vá mais devagar pra ela entrar.", "Baja la velocidad para que pueda subir."],
  reject_bike:["She won't ride on a bike.","Ela não vai de moto nem de bicicleta.","No quiere subir a una moto ni a una bicicleta."],
  reject_beater:["She turned down this car. Try another ride.",
    "Ela recusou esse carro. Tente outro.", "No quiso subir a este auto. Prueba con otro."],
  reject_police:["She won't get in a police vehicle.",
    "Ela não entra em carro de polícia.", "No quiere subir a un vehículo policial."],
  reject_unusable:["She won't get in an unsafe or undriveable car.",
    "Ela não entra num carro perigoso ou sem condições de rodar.", "No quiere subir a un auto peligroso o que no pueda circular."],
  ride:["Go for a ride","Dar uma volta","Dar una vuelta"],
  date_diner:["Drive to the diner together","Ir juntos de carro à lanchonete","Ir juntos en auto al restaurante"],
  meet_diner:["Meet at the diner","Encontrar na lanchonete","Verse en el restaurante"],
  date_bar:["Drive to the bar together","Ir juntos de carro ao bar","Ir juntos en auto al bar"],
  meet_bar:["Meet at the bar","Encontrar no bar","Verse en el bar"],
  boarding:["Getting in…","Entrando…","Subiendo…"],
  alighting:["Getting out…","Saindo…","Bajando…"],
  riding:["Out for a ride","Dando uma volta","De paseo"],
  drop:["Drop off","Deixar aqui","Dejar aquí"],
  meetup:["Meet inside","Encontrar lá dentro","Verse dentro"],
  arrived:["Order for two at the counter","Peça para dois no balcão","Pide para dos en la barra"],
  ordered:["Meet at the marked spot","Encontre no ponto marcado","Ve al punto marcado"],
  talked:["Choose something to do together","Escolha algo pra fazer juntos","Elige algo para hacer juntos"],
  activity:["Enjoy the moment","Aproveite o momento","Disfruta el momento"],
  finish:["End date","Encerrar encontro","Terminar cita"],
  cancel:["End outing","Encerrar passeio","Terminar la salida"],
  close:["Close","Fechar","Cerrar"],
  coffee_order:["Coffee for two","Café para dois","Café para dos"],
  meal_order:["Two meals","Duas refeições","Dos comidas"],
  beer_order:["Two cold beers","Duas cervejas geladas","Dos cervezas frías"],
  rum_order:["Two Rum Runners","Dois Rum Runners","Dos Rum Runners"],
  day:["Ask about her day","Perguntar como foi o dia dela","Preguntar cómo le fue el día"],
  joke:["Tell a funny story","Contar uma história engraçada","Contar una historia graciosa"],
  flirt:["Flirt","Paquerar","Coquetear"],
  meal:["Share a meal","Comer juntos","Comer juntos"],
  coffee:["Have coffee together","Tomar café juntos","Tomar café juntos"],
  dance:["Dance together","Dançar juntos","Bailar juntos"],
  chat:["Keep chatting","Continuar conversando","Seguir conversando"],
  unsafe:["Find a safe place to stop","Procure um lugar seguro pra parar","Busca un lugar seguro para parar"],
  near_venue:["Stop safely near the entrance","Pare em segurança perto da entrada","Para en un lugar seguro cerca de la entrada"],
  unavailable:["Not available right now","Indisponível no momento","No disponible en este momento"],
  ride_unavailable:["Pull up near her in a supported car.",
    "Chegue perto dela num carro compatível.", "Acércate a ella en un auto compatible."],
  not_ready:["Take a ride together first","Deem uma volta juntos primeiro","Salgan a dar una vuelta primero"],
  cooldown:["Wait a little before inviting again","Espere um pouco antes de convidar de novo","Espera un poco antes de volver a invitar"],
  busy:["One moment…","Um momento…","Un momento…"],
  counter_far:["Go to the counter","Vá até o balcão","Ve a la barra"],
  too_far:["Walk a little closer","Chegue um pouco mais perto","Acércate un poco más"],
  venue_unavailable:["This venue is unavailable","Este local está indisponível","Este lugar no está disponible"],
  broke:["Not enough cash","Dinheiro insuficiente","Dinero insuficiente"],
  checkout:["Could not place the order","Não foi possível fazer o pedido","No se pudo hacer el pedido"],
  completed:["Date complete","Encontro concluído","Cita completada"],
  cancelled:["Outing cancelled","Passeio cancelado","Salida cancelada"],
  interrupted:["Outing ended","Passeio encerrado","Salida terminada"],
  left:["Outing ended","Passeio encerrado","Salida terminada"],
  affection:["Affection","Afeição","Afecto"],
  trust:["Trust","Confiança","Confianza"],
  greeting:["Talk with your companion","Converse com sua companhia","Habla con tu acompañante"],
};
const i18n = () => ({en:0,pt:1,es:2})[currentLanguage()] ?? 0;
export const companionText = key => COPY[key]?.[i18n()] ?? "";
export const companionLine = id => COMPANION_LINES[id]?.[i18n()];

export function createCompanionUi({send,getContext,showLine,onActor,onCash,onResult}) {
  const panel=document.createElement("aside");
  panel.id="companionPanel";
  panel.hidden=true;
  panel.setAttribute("aria-label",companionText("title"));
  document.body.append(panel);
  let state=null,signature="",candidate=null,requestedUntil=0,lastAction=null,dismissed=null;
  const seen=new Set();
  const context=()=>getContext();
  const close=()=>{dismissed=state?.stage;signature="";update();};
  function button(label,callback,primary=false){
    const b=document.createElement("button");
    b.type="button";b.textContent=label;
    if(primary)b.className="companion-primary";
    b.onclick=callback;
    return b;
  }
  function action(sub,value) {
    if(sub===lastAction && performance.now()<requestedUntil) return false;
    const c=context();
    if(!c.canUse)return false;
    const ok=send(sub, state?.npcId ?? candidate?.wireId, {value,sessionId:state?.id,visitId:c.interior?.visitId});
    if(ok){lastAction=sub;requestedUntil=performance.now()+220;}
    return ok;
  }
  function update(){
    const c=context();
    candidate=c.candidate ?? null;
    if(state?.stage==="offer" && (!candidate || candidate.problem || state.npcId!==candidate.wireId)) {
      state=null;signature="";
    }
    const near = !state?.spot || Math.hypot(c.position.x-state.spot.x,c.position.z-state.spot.z)<=state.spot.radius;
    const active=state && state.stage!=="closed";
    const shouldShow=c.canUse && Boolean(active || candidate);
    if(!shouldShow){panel.hidden=true;return;}
    panel.hidden=false;
    const distance=state?.target && !c.interior ? Math.round(Math.hypot(c.position.x-state.target.x,c.position.z-state.target.z)) : null;
    const key=String(state?.messageId ?? state?.id ?? "")+"|"+candidate?.id+"|"+candidate?.problem+"|"+near+"|"+distance+"|"+i18n()+"|"+dismissed;
    if(key===signature)return;
    signature=key;panel.replaceChildren();
    if(!active){
      const name = companionProfile(candidate.companionId)?.name;
      if (candidate.problem) {
        if (name) {
          const label = document.createElement("strong");
          label.textContent = name;
          panel.append(label);
        }
        const note = document.createElement("p");
        note.textContent = companionText(candidate.problem);
        panel.append(note);
      } else {
        panel.append(button((c.touch ? "" : "[E] ") + name + " · " + companionText("open"),
          ()=>action("options"),true));
      }
      return;
    }
    if(dismissed===state.stage){
      panel.append(button(state.name+" · "+companionText("title"),()=>{dismissed=null;signature="";update();}));
      return;
    }
    const head=document.createElement("div");
    head.className="companion-head";
    const label=document.createElement("strong");
    label.textContent=state.name;
    const x=button("×",close);
    x.title=x.ariaLabel=companionText("close");
    head.append(label,x);panel.append(head);
    const note=document.createElement("p");
    note.textContent=companionText(state.problem ?? state.stage) || companionText("title");
    if(state.target)note.textContent+=" · "+state.target.name+(distance==null?"":" · "+distance+" m");
    if(state.stage==="offer")note.textContent+=" · "+companionText("affection")+" "+state.affection+" · "+companionText("trust")+" "+state.trust;
    panel.append(note);
    for(const item of state.actions??[]){
      const k=item.action==="order"?item.value+"_order"
        : ["date","meet"].includes(item.action)?item.action+"_"+item.value :item.value??item.action;
      const price=state.itemOptions?.find(o=>o.id===item.value)?.price;
      const b=button(companionText(k)+(price?" · $"+price:""),()=>action(item.action,item.value),true);
      b.disabled=!near;
      panel.append(b);
    }
    if(!["offer","boarding","alighting"].includes(state.stage))panel.append(button(companionText("cancel"),()=>action("cancel")));
  }
  function receive(msg){
    if(Number.isFinite(msg.money))onCash?.(msg.money);
    if(msg.actor || msg.removedActor)onActor?.(msg);
    if(msg.stage==="closed"){
      requestedUntil=0;
      state=null;dismissed=null;
      if(msg.delta || msg.problem || msg.reason)onResult?.(msg);
    }else{
      if(state?.stage!==msg.stage) dismissed=null;
      state=msg;
    }
    if(msg.lineId && msg.messageId && !seen.has(msg.messageId)){
      seen.add(msg.messageId);
      if(seen.size>48)seen.delete(seen.values().next().value);
      const text=companionLine(msg.lineId);
      if(text)showLine?.(msg,text);
    }
    signature="";
    update();
  }
  return {receive,update,close,
    reset(){state=null;candidate=null;signature="";dismissed=null;seen.clear();panel.hidden=true;},
    get destination(){return state?.target ?? null;},
    get spot(){return state?.spot ?? null;},
    contextual(){
      const c=context();
      if(!c.canUse) return false;
      if (!state && c.candidate && !c.candidate.problem) {candidate=c.candidate;action("options");return true;}
      if(state?.stage==="offer" && c.candidate){if(dismissed){dismissed=null;signature="";update();} panel.querySelector(".companion-primary")?.focus();return true;}
      if(c.interior && state?.spot && distanceToSpot(c,state) && (state.actions?.length??0)>0){
        dismissed=null;signature="";update();panel.querySelector(".companion-primary")?.focus();return true;
      }
      return false;
    },
    get active(){return !!state;},
    get dismissible(){return !panel.hidden && !!state && dismissed!==state.stage;}
  };
}
const distanceToSpot=(c,s)=>Math.hypot(c.position.x-s.spot.x,c.position.z-s.spot.z)<=s.spot.radius;
