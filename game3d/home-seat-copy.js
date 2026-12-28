import { translationRow } from "../shared/translation-overrides.js";
import {currentLanguage} from "../shared/ui-locale.js";

export const copy={
  sit:["Sit down","Sentar","Sentarse","Siediti"],
  stand:["Stand up","Levantar","Levantarse","Alzati"],
  HOME_SEAT_OWNERS_ONLY:["Only the homeowner can use this seat.","Só o dono da casa pode usar esse assento.","Solo el dueño de la casa puede usar este asiento.","Solo il proprietario può usare questo posto."],
  HOME_SEAT_UNAVAILABLE:["That seat isn’t free. Try moving a little closer.","Esse lugar não tá livre. Tente chegar mais perto.","Ese asiento no está libre. Prueba a acercarte un poco.","Quel posto non è libero. Prova ad avvicinarti."],
  fallback:["Couldn’t sit here.","Não deu pra sentar aqui.","No se pudo sentar aquí.","Non puoi sederti qui."],
};
export function homeSeatText(key,locale=currentLanguage()){
  const id = Object.hasOwn(copy, key) ? key : "fallback";
  return translationRow("home-seats", id, locale, copy[id]);
}
