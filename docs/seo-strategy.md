# Turbo Vice SEO strategy

Owner: Lari (Muse). Started 2026-12-23. Goal 1: appear on Google at all.
Goal 2: rank for free-browser-game queries. Never use the other game's name
in titles/meta/copy (see `.agents/rules/no-gta-mentions.md`).

## Baseline (2026-12-23, before fix)

- `site:turbovice.online` on Google: **0 results**. Not indexed.
- `/robots.txt` and `/sitemap.xml`: **403** (missing from static allowlist).
- Landing: title/description existed; no canonical, no OG title/description,
  no structured data, small logo as share image.
- Social posts (Facebook/Threads/Instagram) already mention the game and link
  the domain: those are the first backlinks, keep them coming.

## Phase 1 — indexation (shipped 2026-12-23)

- [x] `robots.txt` (allow all, block admin/api, sitemap line) + `sitemap.xml`
      (home with en/pt-BR/es/it hreflang, showroom, features), allowlisted in
      the static policy with `.txt`/`.xml` MIME types.
- [x] Landing head: keyword title, description, canonical, hreflang,
      `index,follow,max-image-preview:large`, full OG/Twitter cards with a real
      gameplay screenshot, JSON-LD `WebSite` + `VideoGame` (free offer) +
      `FAQPage` matching the visible FAQ.
- [x] Visible "What is Turbo Vice?" section (real copy, internal links to
      showroom/features) so the page answers "free online crime game" in text.
- [x] `noindex` on game/lobby/setup/payments/admin/models/cars (app + studio
      pages must not compete with the landing).
- [x] Canonical + OG on showroom/features.
- [x] Google Search Console (lindathefi@gmail.com): property verified via
      meta tag, sitemap submitted + processed (3 pages found), URL
      Inspection says homepage is indexed, indexing re-requested 2026-12-23.
- [ ] Bing Webmaster Tools: import from GSC (one click after GSC).
      IndexNow ping for Bing/Yandex done 2026-12-30 (HTTP 200, 3 URLs).
- [ ] Check `site:turbovice.online` weekly until indexed (expect days, not
      hours; a brand-new domain with no backlinks is slow).

## Keyword map (what each page should rank for)

| Page | Primary queries |
|---|---|
| `/` | turbo vice, turbo vice game, free online crime game, free browser crime game, crime sandbox game online, play crime game in browser no download |
| `/` pt-BR | jogo de crime online grátis, jogo no navegador sem baixar |
| `/` es | juego de crimen online gratis, juego en el navegador sin descargar |
| `/` it | gioco di criminalità online gratis, gioco browser senza download |
| `/showroom.html` | turbo vice cars, turbo vice showroom |
| `/features.html` | turbo vice feature requests |

Long-tail content later (only if Phase 1 indexes): one real page per topic,
e.g. controls/how to play, islands guide, cars list. No doorway pages.

## Phase 2 — authority (backlinks that actually move a new domain)

In order of value/effort. Each listing must link `https://turbovice.online/`
with the same name/description/screenshots as the landing:

1. [x] itch.io page live 2026-12-23: https://thiago28x.itch.io/turbo-vice
   (HTML embed wrapper iframe to turbovice.online, free, 10 tags).
2. GameJolt + Newgrounds (browser-game audiences, dofollow-ish profile links).
3. CrazyGames / Poki developer submission (biggest traffic if accepted;
   needs SDK + quality bar, apply once the game is stable).
4. IndieDB / ModDB profile.
5. Product Hunt launch (one spike + a permanent listing).
6. Reddit r/WebGames, r/incremental_games style posts only where self-promo
   is allowed; never risk Thiago's main account from automation.
7. Facebook gaming groups already work (Italian group: 384 reactions);
   every post links the domain, which also feeds Google discovery.

## Phase 3 — content + CTR

- Keep title/description stable once indexed; change only with GSC query data.
- Add gameplay screenshots with descriptive alt text as new areas ship.
- If GSC shows impressions for a query with no clicks, rewrite that page's
  title/description for CTR before writing new pages.
- Portuguese/Spanish/Italian landing copy already exists via `?lang=`;
  hreflang points Google at each version.

## Management loop (weekly, Lari)

1. GSC: indexed pages, queries, impressions, clicks, average position.
2. `site:turbovice.online` sanity check; fix any new 403/404 in sitemap.
3. One backlink action from Phase 2 list; log it here with date + URL.
4. Report to Thiago in 3 lines: indexed? impressions? clicks? next action.

## Log

- 2026-12-23: Phase 1 shipped dev f055cc2 + prod ce84c8c, live verified.
  GSC verified, sitemap processed (3 pages), homepage indexed per URL
  Inspection, priority crawl requested. IndexNow key live; ping pending.

- 2026-12-23: itch.io published https://thiago28x.itch.io/turbo-vice (embed verified playing live game).

- 2026-12-30: weekly check. `site:turbovice.online` web search: no results
  (note: GSC URL Inspection said homepage indexed 2026-12-23; search-engine
  `site:` check still empty). `Turbo Vice free browser game`: not in top
  results. Live: robots.txt, sitemap.xml, homepage, IndexNow key file all
  200; canonical + google-site-verification present, no fix needed. GSC
  skipped (no access to Thiago's Chrome/sign-in in this run), so
  impressions/clicks unknown. IndexNow ping sent (HTTP 200) for /, showroom,
  features. Next Phase 2: GameJolt listing (needs account signup, Thiago's
  call) or Bing Webmaster import from GSC.
