import { translationRow } from "../shared/translation-overrides.js";
import { currentLanguage } from "../shared/ui-locale.js";
import { HOME_VISIT_TRUST } from "../shared/home-routines.js";
export const copy = {
  home_empty_contacts:["No Waifus saved yet. Finish a ride with a companion to save her contact. At 12 trust, invite her from inside a home you own.","Nenhuma Waifu salva ainda. Termine um passeio de carro com uma companhia para salvar o contato. Com 12 pontos de confiança, convide-a de dentro de uma casa sua.","Todavía no hay Waifus guardadas. Completa un paseo en coche con una compañera para guardar su contacto. Con 12 puntos de confianza, invítala desde dentro de una casa propia.","Non hai ancora Waifu salvate. Completa un giro in auto con una compagna per salvare il suo contatto. Con 12 punti di fiducia, invitala da una casa di tua proprietà."],
  invite:["Invite over","Convidar pra casa","Invitar a casa","Invita a casa"],
  home_invite_hint:["Phone → Messages → Waifus → Invite over","Celular → Mensagens → Waifus → Convidar pra casa","Teléfono → Mensajes → Waifus → Invitar a casa","Telefono → Messaggi → Waifus → Invita a casa"],
  invited:["She's on her way.","Ela tá a caminho.","Ya va en camino.","Sta arrivando."],
  invited_here:["She’ll hang out here with you.","Ela vai ficar por aqui com você.","Se queda aquí contigo.","Si ferma qui con te."],
  home_not_owner:["Go inside a home you own to invite her.","Entre numa casa sua pra convidá-la.","Entra en una casa que sea tuya para invitarla.","Entra in una casa di tua proprietà per invitarla."],
  home_trust:[`Get to know her better first (${HOME_VISIT_TRUST} trust).`,`Conheça ela melhor primeiro (${HOME_VISIT_TRUST} pontos de confiança).`,`Conócela mejor primero (${HOME_VISIT_TRUST} puntos de confianza).`,`Conoscila meglio prima (${HOME_VISIT_TRUST} punti di fiducia).`],
  home_already:["She's already visiting.","Ela já tá de visita.","Ya está de visita.","È già in visita."],
  home_party:["End your current hangout first.","Encerre o encontro atual primeiro.","Termina el encuentro actual primero.","Concludi prima l'incontro in corso."],
  home_busy:["Try again when you're free.","Tente de novo quando estiver livre.","Vuelve a intentarlo cuando estés libre.","Riprova quando sei libero."],
  home_cooldown:["Give her a moment before inviting again.","Dê um tempinho antes de convidar de novo.","Dale un momento antes de volver a invitarla.","Aspetta un momento prima di invitarla di nuovo."],
  home_door_blocked:["She couldn't get in. Clear the doorway and try again.","Ela não conseguiu entrar. Libere a entrada e tente de novo.","No pudo entrar. Despeja la entrada y vuelve a intentarlo.","Non è riuscita a entrare. Libera l'ingresso e riprova."],
};
export function homeGuestText(key,locale=currentLanguage()){
  return Object.hasOwn(copy, key) ? translationRow("home-guests", key, locale, copy[key]) : copy.home_busy[0];
}

// The UI only explains stable gates. The server still checks the exact deed,
// visit, saved-ride evidence, cooldown, mission state and party lease.
export function homeInviteBlocked({owner,contact,busy=false,party=null}) {
  if(!owner)return "home_not_owner";
  if(!contact || !Number.isFinite(contact.trust) || contact.trust<HOME_VISIT_TRUST)return "home_trust";
  if(busy)return "home_busy";
  if(party && party.id!==contact.id)return "home_party";
  if(party && ["home_arrival","home_guest","home_leaving"].includes(party.status))return "home_already";
  return null;
}
