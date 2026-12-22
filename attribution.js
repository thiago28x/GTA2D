// Ads attribution, zero server cost until signup:
// - Landing page: captures utm_* + fbclid from the URL into localStorage
//   (last ad click wins) and loads the Meta Pixel when META_PIXEL_ID is set
//   on the server (injected as window.__GAME_CONFIG__.metaPixelId).
// - Signup sends TurboAttribution.get() once; the server stores it on the
//   player row, so every player stays tagged with the campaign/ad that
//   brought them. Judge ads by cost per activated player, not per signup.
(function () {
  if (window.frameElement?.id === "landscapeGame") {
    window.TurboAttribution = window.parent.TurboAttribution;
    return;
  }
  var KEY = "vk_attribution";
  var FIELDS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "fbclid"];

  function capture() {
    try {
      var params = new URLSearchParams(location.search);
      var found = {};
      var any = false;
      FIELDS.forEach(function (f) {
        var v = params.get(f);
        if (v) { found[f] = v.slice(0, 255); any = true; }
      });
      if (any) {
        if (document.referrer) {
          try { found.referrer_domain = new URL(document.referrer).hostname; } catch (e) {}
        }
        localStorage.setItem(KEY, JSON.stringify(found));
      }
    } catch (e) {}
  }

  function get() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "{}");
      var out = {};
      FIELDS.concat(["referrer_domain"]).forEach(function (f) {
        if (raw[f]) out[f] = raw[f];
      });
      return out;
    } catch (e) {
      return {};
    }
  }

  // Meta Pixel: no-op until META_PIXEL_ID is configured on the server.
  function initPixel() {
    var id = window.__GAME_CONFIG__ && window.__GAME_CONFIG__.metaPixelId;
    if (!id || window.fbq) return;
    var fbq = window.fbq = function () {
      fbq.callMethod ? fbq.callMethod.apply(fbq, arguments) : fbq.queue.push(arguments);
    };
    if (!window._fbq) window._fbq = fbq;
    fbq.push = fbq; fbq.loaded = true; fbq.version = "2.0"; fbq.queue = [];
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(script);
    fbq("init", id);
    fbq("track", "PageView");
  }

  function trackMeta(name, params, custom) {
    if (!window.fbq) return;
    try { window.fbq(custom ? "trackCustom" : "track", name, params || {}); } catch (e) {}
  }

  // Fire a Meta event at most once per browser (CompleteRegistration, Activated).
  function trackMetaOnce(flag, name, params, custom) {
    try {
      if (localStorage.getItem(flag)) return;
      localStorage.setItem(flag, "1");
    } catch (e) {}
    trackMeta(name, params, custom);
  }

  capture();
  initPixel();
  window.TurboAttribution = { get: get, trackMeta: trackMeta, trackMetaOnce: trackMetaOnce };
})();
