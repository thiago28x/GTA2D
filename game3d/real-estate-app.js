import { createPropertyMarket } from "./property-market.js";
import { gameText } from "./game-ui-locale.js";
import { HOME_LISTINGS, HOME_LISTING_TYPES, findHomeListings, homeListingImage } from "../shared/home-listings.js";

const copy = {
  estimate: ["Model estimate","Estimativa do modelo","Valor estimado","Stima modello"],
  catalog: ["Model catalog", "Catálogo de modelos", "Catálogo de modelos", "Catalogo modelli"],
  guide: ["Model estimates are not sale prices.", "As estimativas não são preços de venda.", "Los valores estimados no son precios de venta.", "Le stime non sono prezzi di vendita."],
  viewAddresses:["View listed addresses","Ver endereços anunciados","Ver direcciones anunciadas","Vedi indirizzi in vendita"],
  search: ["Search homes, features or islands", "Buscar casas, detalhes ou ilhas", "Buscar casas, detalles o islas", "Cerca case, caratteristiche o isole"],
  all: ["All home types", "Todos os tipos", "Todos los tipos", "Tutti i tipi di casa"],
  trailer: ["Manufactured & RV", "Pré-fabricadas e trailers", "Prefabricadas y caravanas", "Prefabbricate e camper"],
  stilt: ["Raised & coastal", "Elevadas e litorâneas", "Elevadas y costeras", "Rialzate e costiere"],
  family: ["Single-family & duplex", "Casas e dúplex", "Casas y dúplex", "Unifamiliari e bifamiliari"],
  rich: ["Luxury estates", "Propriedades de luxo", "Propiedades de lujo", "Proprietà di lusso"],
  sort: ["Sort by price", "Ordenar por preço", "Ordenar por precio", "Ordina per prezzo"],
  type: ["Home type", "Tipo de imóvel", "Tipo de vivienda", "Tipo di casa"],
  featured: ["Featured", "Destaques", "Destacadas", "In evidenza"],
  asc: ["Lowest price", "Menor preço", "Menor precio", "Prezzo più basso"],
  desc: ["Highest price", "Maior preço", "Mayor precio", "Prezzo più alto"],
  hide: ["No homes match these filters.", "Nenhum imóvel corresponde aos filtros.", "Ninguna vivienda coincide con los filtros.", "Nessuna casa corrisponde a questi filtri."],
  empty: ["No saved homes yet.", "Você ainda não salvou imóveis.", "Aún no has guardado viviendas.", "Non hai ancora salvato nessuna casa."],
  saved: ["Saved", "Salvos", "Guardados", "Salvate"], save: ["Save home", "Salvar imóvel", "Guardar vivienda", "Salva casa"],
  unsave: ["Remove saved home", "Remover dos salvos", "Quitar de guardados", "Rimuovi dalle salvate"],
  forSale: ["For sale", "À venda", "En venta", "In vendita"],
  browse: ["Sign in and join an online game to view listed addresses.", "Entre na sua conta e jogue online para ver os imóveis anunciados.", "Inicia sesión y juega en línea para ver las viviendas anunciadas.", "Accedi e gioca online per vedere le case in vendita."],
  back: ["Back to listings", "Voltar aos imóveis", "Volver a las viviendas", "Torna agli annunci"],
  asking: ["Asking price", "Preço pedido", "Precio de oferta", "Prezzo richiesto"],
  model: ["Model listing", "Modelo de imóvel", "Modelo de vivienda", "Annuncio modello"],
  results: ["homes", "imóveis", "viviendas", "case"],
};

export function createRealEstateApp({ locale: initialLocale, profileId, el, button, icon, propertyService }) {
  let locale = initialLocale;
  let index = locale === "pt" ? 1 : locale === "es" ? 2 : locale === "it" ? 3 : 0;
  const t = (key) => copy[key][index];
  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const storage = "tv-vice-homes-saved-v1:" + (profileId ?? "local");
  let saved = new Set();
  const byId = new Map(HOME_LISTINGS.map((home) => [home.id, home]));
  try {
    const ids = JSON.parse(localStorage.getItem(storage) || "[]");
    if (Array.isArray(ids)) saved = new Set(ids.filter((id) => byId.has(id)));
  } catch {}

  const root = el("div", "vice-homes");
  const listView = el("div", "vice-homes-list-view");
  const filters = el("div", "vice-homes-filters");
  const searchWrap = el("label", "vice-homes-search");
  const search = el("input", "");
  search.type = "search";
  search.placeholder = t("search");
  search.setAttribute("aria-label", t("search"));
  search.autocomplete = "off";
  searchWrap.append(icon("search"), search);
  const controls = el("div", "vice-homes-controls");
  const makeSelect = (label, options) => {
    const select = el("select", "");
    select.dataset.copyKey = label;
    select.setAttribute("aria-label", t(label));
    for (const [value, key] of options) {
      const option = el("option", "", t(key));
      option.value = value;
      option.dataset.copyKey = key;
      select.append(option);
    }
    return select;
  };
  const type = makeSelect("type", [["", "all"], ...HOME_LISTING_TYPES.map((id) => [id, id])]);
  const sort = makeSelect("sort", [["featured", "featured"], ["asc", "asc"], ["desc", "desc"]]);
  const onlySaved = button("vice-homes-saved", "");
  onlySaved.setAttribute("aria-pressed", "false");
  const onlySavedLabel = el("span", "", t("saved"));
  onlySaved.append(icon("heart"), onlySavedLabel);
  controls.append(type, sort, onlySaved);
  filters.append(searchWrap, controls);
  const summary = el("div", "vice-homes-summary");
  const count = el("strong", "");
  count.setAttribute("role", "status");
  const summaryLabel = el("span", "", t("catalog"));
  summary.append(count, summaryLabel);
  const grid = el("div", "vice-homes-grid");
  const disclaimer = el("p", "vice-homes-disclaimer", t(propertyService ? "guide" : "browse"));
  listView.append(filters, summary, grid, disclaimer);
  const detail = el("article", "vice-homes-detail");
  detail.hidden = true;
  root.append(listView, detail);

  let scrollRoot = null;
  let selected = null;
  let savedOnly = false;
  let scrollTop = 0;
  let lastCardId = null;
  const market = propertyService ? createPropertyMarket({ el, button, locale, client:propertyService,
    onView(tab) {
      selected = null;
      detail.hidden = true;
      listView.hidden = tab !== "models";
      if (!listView.hidden) renderListings();
      scrollRoot?.scrollTo(0, 0);
    },
  }) : null;
  if (market) root.prepend(market.nav, market.panel);

  function photo(home, showBadge) {
    const wrap = el("span", "vice-homes-photo");
    const img = el("img", "");
    img.alt = showBadge ? "" : home.name;
    img.width = 576;
    img.height = 324;
    img.loading = showBadge ? "lazy" : "eager";
    img.decoding = "async";
    img.addEventListener("error", () => {
      img.hidden = true;
      wrap.classList.add("image-missing");
      wrap.prepend(icon("home"));
    }, { once: true });
    img.src = homeListingImage(home.id);
    wrap.append(img);
    if (showBadge) wrap.append(el("span", "vice-homes-sale-tag", t("estimate")));
    return wrap;
  }

  function heart(home) {
    const control = button("vice-homes-heart", "");
    control.append(icon("heart"));
    const update = () => {
      const isSaved = saved.has(home.id);
      control.setAttribute("aria-pressed", String(isSaved));
      control.setAttribute("aria-label", `${t(isSaved ? "unsave" : "save")}: ${home.name}`);
    };
    update();
    control.onclick = () => {
      if (saved.has(home.id)) saved.delete(home.id);
      else saved.add(home.id);
      try { localStorage.setItem(storage, JSON.stringify([...saved])); } catch {}
      update();
      if (selected) return;
      if (savedOnly) {
        renderListings();
        (grid.querySelector(".vice-homes-heart") || onlySaved).focus({ preventScroll: true });
      }
    };
    return control;
  }

  function renderListings() {
    const results = findHomeListings({ query: search.value, type: type.value, sort: sort.value, saved: savedOnly ? saved : null });
    count.textContent = `${results.length} ${t("results")}`;
    grid.replaceChildren();
    if (!results.length) {
      grid.append(el("p", "vice-homes-empty", t(savedOnly && !saved.size ? "empty" : "hide")));
      return;
    }
    const cards = document.createDocumentFragment();
    for (const home of results) {
      const card = el("article", "vice-homes-card");
      const open = button("vice-homes-open", "");
      open.dataset.listingId = home.id;
      const caption = el("span", "vice-homes-card-copy");
      caption.append(el("strong", "vice-homes-price", dollars.format(home.price)),
        el("span", "vice-homes-name", home.name),
        el("small", "", home.area ? `${t(home.type)} · ${home.area}` : t(home.type)));
      open.append(photo(home, true), caption);
      open.onclick = () => openListing(home);
      card.append(open, heart(home));
      cards.append(card);
    }
    grid.append(cards);
  }

  function openListing(home) {
    if (!selected) scrollTop = scrollRoot?.scrollTop || 0;
    selected = home;
    lastCardId = home.id;
    listView.hidden = true;
    detail.hidden = false;
    const back = button("vice-homes-back", t("back"));
    back.prepend(icon("back"));
    back.onclick = backToListings;
    const picture = el("div", "vice-homes-detail-photo");
    picture.append(photo(home, false), heart(home));
    detail.replaceChildren(back, picture, el("p", "vice-homes-overline", t("estimate")),
      el("strong", "vice-homes-price", dollars.format(home.price)), el("h3", "", home.name),
      el("p", "vice-homes-meta", `${t(home.type)} · ${home.area || t("model")}`),
      el("p", "vice-homes-description", gameText(home.description, locale)), el("p", "vice-homes-disclaimer", t(market ? "guide" : "browse")));
    if (market?.hasModel(home.id)) {
      const addresses = button("vice-property-route", t("viewAddresses"));
      addresses.onclick = () => market.showModel(home.id);
      detail.append(addresses);
    }
    scrollRoot?.scrollTo(0, 0);
    back.focus({ preventScroll: true });
  }

  function backToListings() {
    if (market?.back()) return true;
    if (!selected) return false;
    selected = null;
    detail.hidden = true;
    detail.replaceChildren();
    listView.hidden = false;
    renderListings();
    scrollRoot?.scrollTo(0, scrollTop);
    (grid.querySelector(`[data-listing-id="${lastCardId}"]`) || onlySaved).focus({ preventScroll: true });
    return true;
  }

  search.addEventListener("input", renderListings);
  type.addEventListener("change", renderListings);
  sort.addEventListener("change", renderListings);
  onlySaved.onclick = () => {
    savedOnly = !savedOnly;
    onlySaved.setAttribute("aria-pressed", String(savedOnly));
    renderListings();
  };

  return {
    mount(body) {
      scrollRoot = body;
      body.append(root);
      if (market) market.mount();
      else if (!selected) renderListings();
      body.scrollTo(0, selected ? 0 : scrollTop);
    },
    unmount() {
      if (!scrollRoot) return;
      if (!selected) scrollTop = scrollRoot.scrollTop;
      market?.unmount();
      root.remove();
      scrollRoot = null;
    },
    backToListings,
    refreshStatus: () => market?.onResume(),
    setLanguage(next) {
      locale = next;
      index = locale === "pt" ? 1 : locale === "es" ? 2 : locale === "it" ? 3 : 0;
      search.placeholder = t("search");
      search.setAttribute("aria-label", t("search"));
      for (const select of [type, sort]) {
        select.setAttribute("aria-label", t(select.dataset.copyKey));
        for (const option of select.options) option.textContent = t(option.dataset.copyKey);
      }
      onlySavedLabel.textContent = t("saved");
      summaryLabel.textContent = t("catalog");
      market?.setLanguage(next);
      disclaimer.textContent = t(market ? "guide" : "browse");
      if (selected) openListing(selected);
      else renderListings();
    },
  };
}
