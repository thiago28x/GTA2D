import { currentLanguage } from "../shared/ui-locale.js";
import { gameText as t } from "./game-ui-locale.js";
import {DATE_SOCIAL_ACTIONS} from "../shared/date-social.js";
import { createPartyHud } from "./party-hud.js";
import { companionProfile } from "../shared/companions.js";
import { COMPANION_LINES, ROOFLESS_RIDE_COPY } from "../shared/companion-copy.js";

export const COMPANION_UI_COPY={
  party_following:["Following","Seguindo","Siguiendo","Ti segue"],
  party_riding:["Riding","No carro","En el auto","In auto"],
  party_waiting:["Waiting","Esperando","Esperando","In attesa"],
  party_on_date:["On an outing","No passeio","De paseo","In uscita"],
  party_home_arrival:["On her way","A caminho","En camino","In arrivo"],
  party_home_guest:["Visiting","De visita","De visita","In visita"],
  party_home_leaving:["Heading home","Indo pra casa","Volviendo a casa","Torna a casa"],
  party_at_table:["At your table","Na mesa de vocês","En su mesa","Al vostro tavolo"],
  open_companion_menu:["Companion options","Opções da companhia","Opciones de compañía","Opzioni della compagna"],
  high_five_hands_free:["Hands free first.","Mãos livres primeiro.","Primero, manos libres.","Prima, mani libere."],
  date_options:["Date options","Opções do encontro","Opciones de cita","Opzioni dell’appuntamento"],
  go_to_seats:["Go to your seats","Vá até os lugares de vocês","Vayan a sus asientos","Andate ai vostri posti"],
  completed_hint:["Ready to wrap up","Prontos para encerrar","Listos para terminar","Pronti a concludere"],
  party_home:["At home","Em casa","En casa","A casa"],
  home_ask_water:["Water the plants","Regar as plantas","Regar las plantas","Annaffia le piante"],
  home_ask_sleep:["Take a nap","Tirar uma soneca","Echar una siesta","Fai un pisolino"],
  home_ask_wardrobe:["Check the wardrobe","Olhar o guarda-roupa","Mirar el armario","Guarda nel guardaroba"],
  home_ask_washFace:["Wash up","Lavar o rosto","Lavarse la cara","Lavati il viso"],
  home_ask_relax:["Hang out here","Ficar de boa aqui","Descansar aquí","Rilassatevi qui"],
  home_ask_watch:["Put something on TV","Colocar algo na TV","Poner algo en la tele","Metti qualcosa in TV"],
  home_ask_cook:["Ask her to cook","Perguntar se ela topa cozinhar","Preguntar si quiere cocinar","Chiedile se vuole cucinare"],
  home_ask_look:["Show off the place","Mostrar a casa","Enseñarle la casa","Mostrale la casa"],
  home_ask_tidy:["Tidy up a bit","Dar uma arrumada","Ordenar un poco","Riordinate un po’"],
  home_request_wait:["Give her a little time.","Dê um tempinho pra ela.","Dale un poco de tiempo.","Dalle un po’ di tempo."],
  home_request_tv_off:["The TV’s off. Switch it on first.","A TV tá desligada. Liga ela primeiro.","La tele está apagada. Enciéndela primero.","La TV è spenta. Accendila prima."],
  home_request_already:["She's already on it.","Ela já tá fazendo isso.","Ya se puso a ello.","Lo sta già facendo."],
  home_request_make_room:["Make a little room at the furniture.","Abra um espacinho perto do móvel.","Deja un poco de espacio junto al mueble.","Fai un po’ di spazio vicino al mobile."],
  home_request_unavailable:["Not an option here.","Aqui não tem como.","Aquí no se puede.","Qui non si può."],
  party_talk:["Talk","Conversar","Hablar","Parla"],
  party_discover:["Get to know her","Conhecer melhor","Conocerla mejor","Conoscila meglio"],
  discover_food:["Ask what she'd order","Perguntar o que ela pediria","Preguntar qué pediría","Chiedile cosa ordinerebbe"],
  discover_pastime:["Ask what she enjoys","Perguntar do que ela gosta","Preguntar qué le gusta hacer","Chiedile cosa le piace fare"],
  discover_spot:["Ask where she likes to go","Perguntar onde ela gosta de ir","Preguntar adónde le gusta ir","Chiedile dove le piace andare"],
  party_activity_here:["Start an outing here","Começar um passeio aqui","Empezar una salida aquí","Iniziate un’uscita qui"],
  dance_floor:["Join her on the dance floor","Vá dançar com ela","Baila con ella","Raggiungila in pista"],
  social_more_space:["Pick another gesture or make a little room","Escolha outro gesto ou abra um pouco de espaço","Elige otro gesto o haz un poco de espacio","Scegli un altro gesto o fai un po’ di spazio"],
  party_activity:["Invite to an activity","Convidar pra uma atividade","Invitar a una actividad","Invita a un’attività"],
  party_funny:["Funny","Engraçado","Gracioso","Divertente"],
  party_expressive:["Expressive","Expressivo","Expresivo","Espressivo"],
  party_perform:["Show off","Se exibir","Lucirse","Mettiti in mostra"],
  music:["Talk about music","Falar de música","Hablar de música","Parla di musica"],
  food:["Talk about favorite food","Falar de comida favorita","Hablar de comida favorita","Parla del cibo preferito"],
  plans:["Ask about her plans","Perguntar dos planos dela","Preguntar por sus planes","Chiedile dei suoi progetti"],
  party_joke:["Tell a joke","Contar uma piada","Contar un chiste","Racconta una barzelletta"],
  party_romantic:["Romantic","Romântico","Romántico","Romantico"],
  party_flirt:["Give a compliment","Fazer um elogio","Hacer un cumplido","Fai un complimento"],
  party_wait:["Ask to wait","Pedir pra esperar","Pedir que espere","Chiedi di aspettare"],
  party_follow:["Ask to follow","Pedir pra seguir","Pedir que te siga","Chiedi di seguirti"],
  send_her_home:["Send her home","Mandar ela pra casa","Enviar a casa","Mandala a casa"],
  party_leave:["Leave party","Encerrar companhia","Dejar el grupo","Lascia il gruppo"],
  party_end_date:["End outing, stay together","Encerrar o passeio e continuar juntos","Terminar la salida y seguir juntos","Termina l’uscita e restate insieme"],
  party_diner:["Go to the diner","Ir à lanchonete","Ir al restaurante","Vai alla tavola calda"],
  party_bar:["Go to the bar","Ir ao bar","Ir al bar","Vai al bar"],
  party_back:["Back","Voltar","Atrás","Indietro"],
  party_donut:["Get coffee and donuts","Tomar café com donuts","Ir por café y donas","Prendi caffè e ciambelle"],
  party_gator:["Go to Gator Gal’s","Ir ao Gator Gal’s","Ir a Gator Gal’s","Vai da Gator Gal’s"],
  party_tiki:["Go to the Salty Parrot","Ir ao Salty Parrot","Ir al Salty Parrot","Vai al Salty Parrot"],
  party_neon:["Go to the Rusty Anchor","Ir ao Rusty Anchor","Ir al Rusty Anchor","Vai al Rusty Anchor"],
  party_fish:["Go to Snapper Jack","Ir ao Snapper Jack","Ir a Snapper Jack","Vai da Snapper Jack"],
  party_surf:["Browse the surf shop","Olhar a loja de surfe","Mirar la tienda de surf","Curiosate nel negozio di surf"],
  party_market:["Browse the corner market","Olhar o mercadinho","Mirar la tienda de la esquina","Curiosate nel negozio di quartiere"],
  walking:["Walk over to the shelves","Vá até as prateleiras","Acércate a los estantes","Avvicinati agli scaffali"],
  browse:["Look around together","Olhem juntos","Miren juntos","Date un’occhiata insieme"],
  boards:["Compare surfboards","Comparar as pranchas","Comparar tablas","Confronta le tavole"],
  colors:["Pick a favorite color","Escolher a cor favorita","Elegir el color favorito","Scegli il colore preferito"],
  day_off:["Plan a day off","Planejar um dia de folga","Planear un día libre","Organizza un giorno libero"],
  snack:["Talk snacks","Falar de petiscos","Hablar de bocadillos","Parla di snack"],
  picnic:["Plan a picnic","Planejar um piquenique","Planear un pícnic","Organizza un picnic"],
  go_together:["Go together","Ir juntos","Ir juntos","Andate insieme"],
  meet_there:["Meet there","Encontrar lá","Encontrarse allí","Incontratevi lì"],
  two_orders:["Two × {item}","Dois pedidos de {item}","Dos de {item}","Due porzioni di {item}"],
  seating:["Head to your table","Vá até a mesa de vocês","Ve a su mesa","Vai al vostro tavolo"],
  table:["Your seats are ready","Os lugares de vocês estão prontos","Sus asientos están listos","I vostri posti sono pronti"],
  sit:["Sit together","Sentar juntos","Sentarse juntos","Sedetevi insieme"],
  serving:["Your order is on the way","O pedido de vocês está a caminho","Su pedido está en camino","Il vostro ordine sta arrivando"],
  sip:["Take a sip together","Beber juntos","Tomen un trago juntos","Bevete insieme"],
  toast:["Make a toast","Fazer um brinde","Hacer un brindis","Fate un brindisi"],
  her_pick:["Her pick","Sugestão dela","Su opción","La sua scelta"],
  date_no_table:["No clear table for two right now","Sem mesa livre para dois no momento","No hay mesa libre para dos ahora","Non c’è un tavolo libero per due adesso"],
  title:["Hang out","Dar uma volta","Pasar el rato","Uscire insieme"],
  keyboard_select:["E: Select","E: Selecionar","E: Elegir","E: Seleziona"],
  keyboard_cycle:["Q: Next choice","Q: Próxima opção","Q: Siguiente opción","Q: Prossima scelta"],
  role:["Companion","Companhia","Compañía","Compagna"],
  open:["Invite for a ride","Convidar pra dar uma volta","Invitar a dar una vuelta","Invitala a fare un giro"],
  unsupported_car:["This vehicle doesn't have a passenger seat. Try a car.",
    "Este veículo não tem banco de passageiro. Tente um carro.",
    "Este vehículo no tiene asiento de pasajero. Prueba con un auto.",
    "Questo veicolo non ha un sedile per il passeggero. Prova con un'auto."],
  pull_over:["Slow down so she can get in.",
    "Vá mais devagar pra ela entrar.", "Baja la velocidad para que pueda subir.",
    "Rallenta così può salire."],
  reject_roofless:ROOFLESS_RIDE_COPY,
  reject_bike:["She won't ride on a bike.","Ela não vai de moto nem de bicicleta.","No quiere subir a una moto ni a una bicicleta.","Non salirà su una moto né su una bicicletta."],
  reject_beater:["She turned down this car. Try another ride.",
    "Ela recusou esse carro. Tente outro.", "No quiso subir a este auto. Prueba con otro.",
    "Ha rifiutato questa auto. Prova un'altra auto."],
  reject_service:["She won't ride in vans, buses or service vehicles. Try a regular car.",
    "Ela não entra em vans, ônibus ou veículos de serviço. Tente um carro comum.",
    "No quiere subir a furgonetas, autobuses ni vehículos de servicio. Prueba con un auto normal.",
    "Non salirà su furgoni, autobus o mezzi di servizio. Prova con un'auto normale."],
  reject_police:["She won't get in a police vehicle.",
    "Ela não entra em carro de polícia.", "No quiere subir a un vehículo policial.",
    "Non salirà su un veicolo della polizia."],
  reject_unusable:["She won't get in an unsafe or undriveable car.",
    "Ela não entra num carro perigoso ou sem condições de rodar.", "No quiere subir a un auto peligroso o que no pueda circular.",
    "Non salirà su un'auto pericolosa o che non può circolare."],
  ride:["Go for a ride","Dar uma volta","Dar una vuelta","Fare un giro"],
  date_diner:["Drive to the diner together","Ir juntos de carro à lanchonete","Ir juntos en auto al restaurante","Andare insieme in auto alla tavola calda"],
  meet_diner:["Meet at the diner","Encontrar na lanchonete","Verse en el restaurante","Incontrarsi alla tavola calda"],
  date_bar:["Drive to the bar together","Ir juntos de carro ao bar","Ir juntos en auto al bar","Andare insieme in auto al bar"],
  meet_bar:["Meet at the bar","Encontrar no bar","Verse en el bar","Incontrarsi al bar"],
  boarding:["Getting in…","Entrando…","Subiendo…","Sta salendo…"],
  alighting:["Getting out…","Saindo…","Bajando…","Sta scendendo…"],
  riding:["Out for a ride","Dando uma volta","De paseo","A fare un giro"],
  drop:["End ride here","Encerrar a carona aqui","Terminar el paseo aquí","Termina il giro qui"],
  meetup:["Meet inside","Encontrar lá dentro","Verse dentro","Incontrarsi dentro"],
  arrived:["Order for two at the counter","Peça para dois no balcão","Pide para dos en la barra","Ordina per due al bancone"],
  ordered:["Pick something to talk about","Escolha um assunto pra conversar","Elige un tema de conversación","Scegli un argomento di conversazione"],
  talked:["Choose something to do together","Escolha algo pra fazer juntos","Elige algo para hacer juntos","Scegli qualcosa da fare insieme"],
  activity:["Enjoy the moment","Aproveite o momento","Disfruta el momento","Goditi il momento"],
  finish:["End date","Encerrar encontro","Terminar cita","Termina l'appuntamento"],
  cancel:["End outing","Encerrar passeio","Terminar la salida","Termina l'uscita"],
  close:["Close","Fechar","Cerrar","Chiudi"],
  coffee_order:["Coffee for two","Café para dois","Café para dos","Caffè per due"],
  meal_order:["Two meals","Duas refeições","Dos comidas","Due pasti"],
  beer_order:["Two cold beers","Duas cervejas geladas","Dos cervezas frías","Due birre fredde"],
  rum_order:["Two Rum Runners","Dois Rum Runners","Dos Rum Runners","Due Rum Runners"],
  day:["Ask about her day","Perguntar como foi o dia dela","Preguntar cómo le fue el día","Chiedile com'è andata la giornata"],
  joke:["Tell a funny story","Contar uma história engraçada","Contar una historia graciosa","Racconta una storia divertente"],
  flirt:["Flirt","Paquerar","Coquetear","Flirtare"],
  meal:["Share a meal","Comer juntos","Comer juntos","Mangiare insieme"],
  coffee:["Have coffee together","Tomar café juntos","Tomar café juntos","Prendere un caffè insieme"],
  dance:["Dance together","Dançar juntos","Bailar juntos","Ballare insieme"],
  chat:["Keep chatting","Continuar conversando","Seguir conversando","Continuare a chiacchierare"],
  unsafe:["Find a safe place to stop","Procure um lugar seguro pra parar","Busca un lugar seguro para parar","Trova un posto sicuro dove fermarti"],
  near_venue:["Stop safely near the entrance","Pare em segurança perto da entrada","Para en un lugar seguro cerca de la entrada","Fermati in sicurezza vicino all'ingresso"],
  unavailable:["Not available right now","Indisponível no momento","No disponible en este momento","Non disponibile al momento"],
  ride_unavailable:["Pull up near her in a car.",
    "Chegue perto dela de carro.", "Acércate a ella en auto.",
    "Avvicinati a lei in auto."],
  not_ready:["Take a ride together first","Deem uma volta juntos primeiro","Salgan a dar una vuelta primero","Fate prima un giro insieme"],
  cooldown:["Wait a little before inviting again","Espere um pouco antes de convidar de novo","Espera un poco antes de volver a invitar","Aspetta un po' prima di invitarla di nuovo"],
  busy:["One moment…","Um momento…","Un momento…","Un momento…"],
  counter_far:["Go to the counter","Vá até o balcão","Ve a la barra","Vai al bancone"],
  too_far:["Walk a little closer","Chegue um pouco mais perto","Acércate un poco más","Avvicinati un po' di più"],
  venue_unavailable:["This venue is unavailable","Este local está indisponível","Este lugar no está disponible","Questo locale non è disponibile"],
  broke:["Not enough cash","Dinheiro insuficiente","Dinero insuficiente","Denaro insufficiente"],
  checkout:["Could not place the order","Não foi possível fazer o pedido","No se pudo hacer el pedido","Non è stato possibile effettuare l'ordine"],
  completed:["Date complete","Encontro concluído","Cita completada","Appuntamento completato"],
  new_note:["Added to the date journal","Anotado no diário de encontros","Añadido al diario de citas","Aggiunto al diario degli appuntamenti"],
  cancelled:["Outing cancelled","Passeio cancelado","Salida cancelada","Uscita annullata"],
  interrupted:["Outing ended","Passeio encerrado","Salida terminada","Uscita terminata"],
  left:["Outing ended","Passeio encerrado","Salida terminada","Uscita terminata"],
  affection:["Affection","Afeição","Afecto","Affetto"],
  trust:["Trust","Confiança","Confianza","Fiducia"],
  greeting:["Talk with your companion","Converse com sua companhia","Habla con tu acompañante","Parla con la tua compagna"],
};
const i18n = () => ({en:0,pt:1,es:2,it:3})[currentLanguage()] ?? 0;
export const companionText = (key,language=null) => (COMPANION_UI_COPY[key] ?? (typeof key==="string" && key.startsWith("social_")
  ? DATE_SOCIAL_ACTIONS[key.slice(7)]?.copy : null))?.[language==null?i18n():({en:0,pt:1,es:2,it:3})[language]??0] ?? "";
export function companionActionLabel(item,offer,language=null) {
  const label=key=>companionText(key,language);
  const k=item.action==="order"?item.value+"_order"
    : ["date","meet"].includes(item.action)?item.action+"_"+item.value:item.value??item.action;
  let text=label(k);
  if(!text && offer?.label)text=label("two_orders").replace("{item}",t(offer.label,language??currentLanguage()));
  if(!text && ["date","meet"].includes(item.action))
    text=label(item.action==="date"?"go_together":"meet_there")+" · "+label("party_"+item.value);
  return text+(offer?.price?" · $"+offer.price:"")+(offer?.preferred?" · "+label("her_pick"):"");
}
export const companionLine = id => COMPANION_LINES[id]?.[i18n()];

export function createCompanionUi({send,getContext,showLine,onActor,onPose,onScene,onEmote,onCash,onResult,onCarRefusal,getPortrait,onPartyStarted}) {
  const panel=document.createElement("aside");
  panel.id="companionPanel";
  panel.hidden=true;
  panel.setAttribute("aria-label",companionText("title"));
  document.body.append(panel);
  let state=null,signature="",candidate=null,requestedUntil=0,lastAction=null,dismissed=null;
  let members=[],lastRefusal=null,choiceIndex=0;
  const nearSpot=c=>!state?.spot || Math.hypot(c.position.x-state.spot.x,c.position.z-state.spot.z)<=state.spot.radius;
  const seen=new Set();
  const partyHud=createPartyHud(document.getElementById("partyHud"),{
    label:companionText,choiceLabel:key=>companionText("party_"+key),getPortrait,
    onAction:(member,sub,value)=>partyAction(member.id,sub,value),
  });
  const context=()=>getContext();
  const close=()=>{dismissed=state?.stage;signature="";update();};
  function button(label,callback,primary=false){
    const b=document.createElement("button");
    b.type="button";b.textContent=label;
    if(primary)b.className="companion-primary";
    b.onclick=callback;
    return b;
  }
  function availableChoices(){
    if(panel.hidden || !state || dismissed===state.stage || !context().canUse) return [];
    return Array.from(panel.querySelectorAll(".companion-primary:not(:disabled)"));
  }
  function highlightChoice(){
    const choices=availableChoices();
    if(!choices.length)return;
    choiceIndex=Math.min(choiceIndex,choices.length-1);
    choices.forEach((b,i)=>b.classList.toggle("companion-selected",i===choiceIndex));
  }
  function cycleChoice(){
    const choices=availableChoices();
    if(choices.length<2)return false;
    choiceIndex=(choiceIndex+1)%choices.length;
    highlightChoice();return true;
  }
  function confirmChoice(){
    const choices=availableChoices();
    if(!choices.length)return false;
    choices[Math.min(choiceIndex,choices.length-1)].click();return true;
  }
  function action(sub,value) {
    const c=context();
    const npcId=state?.npcId??candidate?.wireId;
    const requestKey=sub+"|"+(npcId??"")+"|"+(value??"")+"|"+(c.interior?.visitId??"")+"|"+(state?.dateId??"");
    if(requestKey===lastAction && performance.now()<requestedUntil) return false;
    if(!c.canUse)return false;
    const ok=send(sub,npcId,
      {value,sessionId:state?.id,dateId:state?.dateId,visitId:c.interior?.visitId});
    if(ok){lastAction=requestKey;requestedUntil=performance.now()+220;}
    return ok;
  }
  function partyAction(id,sub,value) {
    const member=members.find(item=>item.id===id);
    const allowed=member?.actions?.find(item=>item.id===sub);
    if(!allowed || (allowed.choices && !allowed.choices.includes(value)))return false;
    return action(sub==="party_activity"?"party_date":sub,value);
  }
  function update(){
    const c=context();
    partyHud.update(members,c.canUse);
    candidate=members.length ? null : c.candidate ?? null;
    if(state?.stage==="offer" && (!candidate || candidate.problem || state.npcId!==candidate.wireId)) {
      state=null;signature="";
    }
    const near=nearSpot(c);
    const active=state && state.stage!=="closed";
    const passiveParty=members.length && ["following","waiting","riding","boarding","alighting","home_arrival","home_guest","home_leaving"].includes(state?.stage) && !state?.target;
    if (c.canUse && candidate?.problem && !active) {
      if (lastRefusal?.id!==candidate.id || lastRefusal?.problem!==candidate.problem) {
        lastRefusal={id:candidate.id,problem:candidate.problem};
        onCarRefusal?.(candidate.wireId,candidate.problem,{explicit:false});
      }
    } else lastRefusal=null;
    const shouldShow=c.canUse && Boolean((active && !passiveParty) || candidate && !candidate.problem);
    if(!shouldShow){panel.hidden=true;return;}
    panel.hidden=false;
    const distance=state?.target && !c.interior ? Math.round(Math.hypot(c.position.x-state.target.x,c.position.z-state.target.z)) : null;
    const key=String(state?.messageId ?? state?.id ?? "")+"|"+candidate?.id+"|"+candidate?.problem+"|"+near+"|"+distance+"|"+i18n()+"|"+dismissed;
    if(key===signature)return;
    signature=key;panel.replaceChildren();
    if(!active){
      const name = candidate.name || companionProfile(candidate.companionId)?.name || companionText("role");
      panel.append(button((c.touch ? "" : "[E] ") + name + " · " + companionText("open"),
        ()=>action("ride"),true));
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
    const stageCopy=state.stage==="activity" && state.scene?.dance?"dance_floor"
      :state.stage==="finish"?"completed_hint":!near && ["table","ordered","talked"].includes(state.stage)?"go_to_seats":state.stage;
    note.textContent=companionText(state.problem??stageCopy)||companionText("title");
    if(state.target)note.textContent+=" · "+t(state.target.name)+(distance==null?"":" · "+distance+" m");
    if(state.stage==="offer")note.textContent+=" · "+companionText("affection")+" "+state.affection+" · "+companionText("trust")+" "+state.trust;
    panel.append(note);
    const actions=state.actions??[];
    for(const item of actions){
      const offer=state.itemOptions?.find(o=>o.id===item.value);
      const b=button(companionActionLabel(item,offer),()=>action(item.action,item.value),true);
      b.disabled=!near;panel.append(b);
    }
    if(c.interior && state.dateId && state.stage!=="finish"){
      const cancel=button(companionText("party_end_date"),()=>action("party_end_date"),near && actions.length>0);
      cancel.classList.add("companion-end-outing");panel.append(cancel);
    }
    if(!c.touch && actions.length>0){
      const hint=document.createElement("small");
      hint.className="companion-key-hint";
      hint.textContent=companionText("keyboard_select")+(availableChoices().length>1?"  |  "+companionText("keyboard_cycle"):"");
      panel.append(hint);
      highlightChoice();
    }

  }
  function receive(msg){
    if(msg.partyPose){onPose?.(msg.partyPose);return;}
    if(Array.isArray(msg.party)){
      if(!members.length && msg.party.length)onPartyStarted?.();
      members=msg.party;
    }
    if(Number.isFinite(msg.money))onCash?.(msg.money);
    const carRefusal=msg.carRefusal || (msg.stage==="closed" && typeof msg.problem==="string" &&
      (msg.problem.startsWith("reject_") || ["ride_unavailable","unsupported_car","pull_over"].includes(msg.problem)));
    if(carRefusal)onCarRefusal?.(msg.npcId,msg.problem,{explicit:true});
    if(!carRefusal && msg.stage!=="closed" && (msg.delta || msg.reason || msg.problem))onResult?.(msg);
    if(msg.actor || msg.removedActor)onActor?.(msg);
    if(Object.hasOwn(msg,"scene"))onScene?.(msg.scene);
    if(msg.emote)onEmote?.(msg.emote);
    if(msg.stage==="closed"){
      requestedUntil=0;
      state=null;dismissed=null;
      if(!carRefusal && (msg.delta || msg.problem || msg.reason))onResult?.(msg);
    }else{
      if(state?.stage!==msg.stage){dismissed=null;choiceIndex=0;}
      state=msg;
    }
    if(!carRefusal && msg.lineId && msg.messageId && !seen.has(msg.messageId)){
      seen.add(msg.messageId);
      if(seen.size>48)seen.delete(seen.values().next().value);
      const text=companionLine(msg.lineId);
      if(text)showLine?.(msg,text);
    }
    signature="";
    update();
  }
  return {receive,update,close,
    reset(){state=null;candidate=null;signature="";dismissed=null;choiceIndex=0;seen.clear();members=[];lastRefusal=null;partyHud.update([],false);panel.hidden=true;},
    closePartyMenu:partyHud.close,
    confirmPartyMenu:partyHud.confirm,
    cyclePartyMenu:partyHud.cycle,
    get actionMenuOpen(){return availableChoices().length>0;},
    get indoorContextReady(){
      const c=context();
      return c.canUse && c.interior && state?.visitId===c.interior.visitId &&
        nearSpot(c) && (state.actions?.length??0)>0;
    },
    confirmChoice,cycleChoice,
    contextualTalk(){return members.length>0 && action("party_talk");},
    get hasParty(){return members.length>0;},
    get activeMember(){return members.find(member=>member.memberType==="npc")??null;},
    partyAction,
    get partyMenuOpen(){return partyHud.opened;},
    get destination(){return state?.target ?? null;},
    get spot(){return state?.spot ?? null;},
    contextual(){
      const c=context();
      if(!c.canUse) return false;
      if (!state && c.candidate && !c.candidate.problem) {candidate=c.candidate;action("ride");return true;}
      if(state?.stage==="offer" && c.candidate && !c.candidate.problem){candidate=c.candidate;action("ride");return true;}
      if(c.interior && state?.visitId===c.interior.visitId && nearSpot(c) && (state.actions?.length??0)>0){
        if(dismissed===state.stage){dismissed=null;signature="";update();return true;}
        if(c.touch && state.actions.length>1){
          panel.querySelector(".companion-primary:not(:disabled)")?.focus();return true;
        }
        return confirmChoice();
      }
      return false;
    },
    get active(){return !!state;},
    get dismissible(){return !panel.hidden && !!state && dismissed!==state.stage;}
  };
}
