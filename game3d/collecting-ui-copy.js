import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { GAME_LANGUAGE } from "./game-ui-locale.js";

const copy = {
  en: { bag: "Bag", pick: "Pick up", harvest: "Harvest", full: "Bag full", slots: "slots" },
  pt: { bag: "Mochila", pick: "Pegar", harvest: "Colher", full: "Mochila cheia", slots: "espaços" },
  es: { bag: "Mochila", pick: "Recoger", harvest: "Cosechar", full: "Mochila llena", slots: "espacios" },
  it: { bag: "Borsa", pick: "Raccogli", harvest: "Preleva", full: "Borsa piena", slots: "spazi" },
};
export function bagText(key) { return (copy[GAME_LANGUAGE] ?? copy.en)[key]; }
export function collectingItemName(id) {
  const item = COLLECTING_ITEMS[id];
  return item?.labels[GAME_LANGUAGE === "pt" ? "pt-BR" : GAME_LANGUAGE] || item?.label || id;
}
export function collectingPickupLabel(id) { return bagText(id === "honeycomb" ? "harvest" : "pick") + " · " + collectingItemName(id); }