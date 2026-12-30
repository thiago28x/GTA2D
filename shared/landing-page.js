import "../landing-i18n.js";
import { createLandingAutoJoin, createLandingSession } from "./landing-session.js";
import { cleanupNativePushOnLogout, isFeatureEnabled } from "./platform-runtime.js";

(function () {
  if (!isFeatureEnabled("externalStore")) {
    document.querySelectorAll('a[href*="showroom.html"], #seasonalEntry, #authCommerceBack').forEach(function (el) {
      el.hidden = true;
      el.style.display = 'none';
    });
  }
  var modal = document.getElementById('authModal'),
    tabLogin = document.getElementById('tabLogin'), tabSignup = document.getElementById('tabSignup'),
    nameField = document.getElementById('nameField'), title = document.getElementById('authTitle'),
    hint = document.getElementById('authHint'), submit = document.getElementById('authSubmit'),
    msg = document.getElementById('authMsg'),
    emailInput = document.getElementById('authEmail'),
    passwordInput = document.getElementById('authPassword'),
    mode = 'login', testBtn = null;
  var LAST_EMAIL_KEY = 'vk_last_email';
  function loadLastEmail() {
    try { return localStorage.getItem(LAST_EMAIL_KEY) || ''; } catch (_) { return ''; }
  }
  function saveLastEmail(email) {
    var clean = String(email || '').trim();
    if (!clean || clean.toLowerCase().endsWith('@test.local')) return;
    try { localStorage.setItem(LAST_EMAIL_KEY, clean); } catch (_) { }
  }
  function storeBrowserCredential(email, password) {
    if (!email || !password || !window.PasswordCredential || !navigator.credentials || !navigator.credentials.store) return;
    try {
      navigator.credentials.store(new window.PasswordCredential({ id: email, password: password })).catch(function () { });
    } catch (_) { }
  }
  var I18N = window.TurboI18n || { t: function (k, f) { return f; }, rank: function (x) { return x; }, locale: 'en-US' };
  function localizedPage(path) {
    var url = new URL(path, location.href);
    url.searchParams.set('lang', I18N.locale);
    return url.href;
  }
  function authFailure(body, key, fallback) {
    return I18N.t('authError_' + body.error, null)
      || (I18N.locale === 'en-US' && body.message) || I18N.t(key, fallback);
  }
  function setMode(m) {
    mode = m;
    tabLogin.classList.toggle('active', m === 'login');
    tabSignup.classList.toggle('active', m === 'signup');
    nameField.hidden = m === 'login';
    emailInput.autocomplete = m === 'login' ? 'username' : 'email';
    passwordInput.autocomplete = m === 'login' ? 'current-password' : 'new-password';
    title.textContent = m === 'login' ? I18N.t('authWelcome', 'Welcome back') : I18N.t('authJoin', 'Join Turbo Vice');
    hint.textContent = m === 'login' ? I18N.t('authHintLogin', 'Log in to save your cash, cars and chaos.')
      : I18N.t('authHintSignup', 'Free account. Save progress, cash and your garage.');
    if (showroomReturn) hint.textContent = I18N.t('authShowroomHint', 'You’ll return to the showroom after signing in.');
    if (paymentReturn) hint.textContent = I18N.t('authPaymentHint', 'Sign in to view your payment receipt.');
    submit.textContent = m === 'login' ? I18N.t('authSubmitLogin', 'Log in') : I18N.t('authSubmitSignup', 'Create free account');
    if (testBtn) testBtn.hidden = m !== 'signup';
    msg.classList.remove('show');
  }
  function open(m) {
    setMode(m || 'login');
    if (mode === 'login' && !emailInput.value) {
      var saved = loadLastEmail();
      if (saved) emailInput.value = saved;
    }
    modal.classList.add('open');
    (emailInput.value ? passwordInput : emailInput).focus();
    void initGoogleAuth();
  }
  function close() { modal.classList.remove('open'); }
  document.querySelectorAll('[data-open-auth]').forEach(function (el) {
    el.addEventListener('click', function () { open(el.getAttribute('data-open-auth')); });
  });
  document.querySelector('[data-close-auth]').addEventListener('click', close);
  modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  tabLogin.addEventListener('click', function () { setMode('login'); });
  tabSignup.addEventListener('click', function () { setMode('signup'); });
  var API = (window.__GAME_CONFIG__ && window.__GAME_CONFIG__.apiUrl) || (location.port !== '5173' && location.origin !== 'null' ? location.origin : 'http://localhost:3001');
  var busy = false;
  var session = createLandingSession();
  function rememberSession(token) {
    if (session.save(token)) return true;
    showMsg(I18N.t('storageRequired', 'Allow browser storage to sign in.'));
    return false;
  }
  function showMsg(t) { msg.textContent = t; msg.classList.add('show'); }
  function setAuthBtnsHidden(hide) {
    document.querySelectorAll('[data-open-auth]').forEach(function (b) { b.hidden = hide; });
  }

  var wantedEntries = null, currentUsername = null;
  function renderWanted() {
    var box = document.getElementById('wantedBoard');
    if (!box || !wantedEntries) return;
    box.innerHTML = '';
    if (!wantedEntries.length) {
      var empty = document.createElement('div');
      empty.className = 'wanted-empty';
      empty.textContent = I18N.t('wantedEmpty', 'No bounties yet — be the first name on the poster.');
      box.appendChild(empty);
      return;
    }
    var table = document.createElement('table');
    table.className = 'wanted-table';
    var head = document.createElement('tr');
    [['#', ''], [I18N.t('colCriminal', 'Criminal'), ''], [I18N.t('colLevel', 'Level'), 'num'], [I18N.t('colPoints', 'Points'), 'num'], [I18N.t('colCash', 'Cash'), 'num hide-sm'], [I18N.t('colKills', 'Kills'), 'num hide-sm'], [I18N.t('colJobs', 'Jobs'), 'num hide-sm']].forEach(function (h) {
      var th = document.createElement('th');
      th.textContent = h[0]; th.className = h[1];
      head.appendChild(th);
    });
    table.appendChild(head);
    var number = new Intl.NumberFormat(I18N.locale);
    wantedEntries.forEach(function (e) {
      var tr = document.createElement('tr');
      if (currentUsername && e.name === currentUsername) tr.className = 'me';
      if (e.rank === 1) tr.classList.add('top1');
      function cell(text, cls) {
        var td = document.createElement('td');
        td.textContent = text; td.className = cls || '';
        tr.appendChild(td); return td;
      }
      cell(String(e.rank), 'wanted-rank');
      var nameCell = cell(e.name, 'wanted-name');
      var title = document.createElement('span');
      title.className = 'wanted-title';
      title.textContent = I18N.rank(e.title);
      nameCell.appendChild(title);
      cell(String(e.level), 'num');
      cell(number.format(e.points), 'num');
      cell('$' + number.format(e.money), 'num hide-sm');
      cell(String(e.kills), 'num hide-sm');
      cell(String(e.missions), 'num hide-sm');
      table.appendChild(tr);
    });
    box.appendChild(table);
  }
  function loadWanted() {
    api('/leaderboard').then(function (b) {
      wantedEntries = (b && b.entries) || [];
      renderWanted();
    }).catch(function () {
      wantedEntries = [];
      renderWanted();
    });
  }
  function setUser(u) {
    var box = document.getElementById('navUser');
    currentUsername = u ? u.username : null;
    renderWanted();
    if (!u) { navAvatarGeneration++; closeAccountMenu(); box.hidden = true; setAuthBtnsHidden(false); return; }
    box.hidden = false; setAuthBtnsHidden(true);
    document.getElementById('navName').textContent = u.username;
    renderNavAvatar(u);
  }
  var navAvatarGeneration = 0;
  var playerAvatarModules = null;
  function loadPlayerAvatarModules() {
    if (!playerAvatarModules) {
      playerAvatarModules = Promise.all([
        import('./npc-registry.js'),
        import('../npcs3d/presets.js'),
        import('./player-look.js')
      ]).catch(function (error) {
        console.error('Could not load player character portraits.', error);
        return null;
      });
    }
    return playerAvatarModules;
  }
  function setNavAvatarFallback(node, name, color) {
    var shortName = String(name || '?').replace(/^\d+\.\s*/, '');
    node.className = 'nav-avatar nav-avatar-fallback';
    node.textContent = shortName.split(/[\s(]+/).filter(Boolean).map(function (part) {
      return part[0];
    }).slice(0, 2).join('').toUpperCase();
    node.style.backgroundColor = color || '#2eb8a6';
    node.hidden = false;
  }
  function renderNavAvatar(u) {
    var node = document.getElementById('navAvatar');
    var generation = ++navAvatarGeneration;
    node.replaceChildren();
    node.className = 'nav-avatar';
    node.style.backgroundColor = '';
    if (u.avatar) {
      var image = document.createElement('img');
      image.className = 'nav-avatar-image';
      image.alt = '';
      image.src = u.avatar;
      node.appendChild(image);
    }
    node.hidden = !u.avatar && !u.playerMesh;
    if (!u.playerMesh) return;
    if (!u.avatar) setNavAvatarFallback(node, u.username || '?', '#2eb8a6');
    loadPlayerAvatarModules().then(function (modules) {
      if (generation !== navAvatarGeneration) return;
      if (!modules) {
        setNavAvatarFallback(node, u.username || '?', '#2eb8a6');
        return;
      }
      var presetId = modules[2].lookPresetId(u.playerMesh) || u.playerMesh;
      var preset = modules[1].NPC_PRESETS_BY_ID[presetId];
      if (!preset) return;
      var card = modules[0].npcCardForBodyPreset(presetId);
      if (!card || !card.portrait) {
        setNavAvatarFallback(node, preset.name, preset.topColor);
        return;
      }
      var portrait = document.createElement('img');
      portrait.className = 'nav-avatar-image';
      portrait.alt = '';
      portrait.addEventListener('error', function () {
        if (generation === navAvatarGeneration) {
          setNavAvatarFallback(node, preset.name, preset.topColor);
        }
      }, { once: true });
      portrait.src = card.portrait;
      node.replaceChildren(portrait);
      node.hidden = false;
    });
  }
  var navAccount = document.getElementById('navAccount');
  var navAccountTrigger = document.getElementById('navAccountTrigger');
  var navAccountMenu = document.getElementById('navAccountMenu');
  function closeAccountMenu() {
    if (!navAccount) return;
    navAccount.classList.remove('open');
    navAccountMenu.hidden = true;
    navAccountTrigger.setAttribute('aria-expanded', 'false');
  }
  navAccountTrigger.addEventListener('click', function () {
    var willOpen = navAccountMenu.hidden;
    navAccount.classList.toggle('open', willOpen);
    navAccountMenu.hidden = !willOpen;
    navAccountTrigger.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) document.getElementById('navChangeCharacter').focus();
  });
  document.addEventListener('click', function (e) {
    if (!navAccount.contains(e.target)) closeAccountMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !navAccountMenu.hidden) {
      closeAccountMenu();
      navAccountTrigger.focus();
    }
  });
  function api(path, opts) {
    return fetch(API + path, opts).then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { b._status = r.status; return b; }); });
  }
  function ticketGameUrl(a) {
    return localizedPage('game.html?ticket=' + encodeURIComponent(a.ticket) + '&roomId=' + encodeURIComponent(a.roomId) + '&regionId=' + encodeURIComponent(a.regionId));
  }
  var tryDirectPlay = createLandingAutoJoin({
    readToken: session.read,
    request: function (token) {
      return import('../game3d/auto-join.js').then(function (join) {
        return join.tryAutoJoinIsland1({ token: token, apiUrl: API });
      });
    }
  });
  function goPlay() {
    return tryDirectPlay().then(function (a) {
      if (a && a.ticket) { location.href = ticketGameUrl(a); return true; }
      return false;
    });
  }
  // Only an explicit first-party showroom return is accepted. Never redirect to a supplied URL.
  var showroomParams = new URLSearchParams(location.search);
  var showroomReturn = showroomParams.get('return') === 'showroom';
  var showroomItem = showroomParams.get('item');
  var seasonalShowroomItems = ['xmas-countash-noel','xmas-skyline-arctic','xmas-mistletoe-lowrider','xmas-santas-getaway'];
  var fromGame = showroomParams.get('from') === 'game';
  var regularShowroomItems = ['redHatchback','classicMuscle','r34Skyline','testarossaVice','redWedgeSuper','bugattiHypercar'];
  var showroomKind = showroomParams.get('kind');
  var directItem = (showroomKind === 'home' || showroomKind === 'cosmetic') && /^[a-zA-Z0-9_:-]{1,100}$/.test(showroomItem || '');
  var carItem = seasonalShowroomItems.includes(showroomItem) || regularShowroomItems.includes(showroomItem);
  var showroomPack = Number(showroomParams.get('pack'));
  var showroomTarget = (carItem || directItem) ? 'showroom.html?item=' + encodeURIComponent(showroomItem) + (directItem ? '&kind=' + showroomKind : '') + (fromGame ? '&from=game' : '') + (directItem ? (showroomKind==='home'?'#homes':'#customs') : regularShowroomItems.includes(showroomItem) ? '#cars' : '#christmas') : [200,500,1200,2800].includes(showroomPack) ? 'showroom.html?pack='+showroomPack+(fromGame?'&from=game':'')+'#heat' : 'showroom.html#heat';
  var receiptOrder = showroomParams.get('order');
  var paymentReturn = showroomParams.get('return') === 'payment' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(receiptOrder || '');
  var paymentTarget = paymentReturn ? 'payments.html?order=' + encodeURIComponent(receiptOrder) + (showroomParams.get('back') === '1' ? '&back=1' : '') : '';
  var commerceTarget = paymentReturn ? paymentTarget : showroomReturn ? showroomTarget : null;
  if (commerceTarget) {
    var commerceBack = document.getElementById('authCommerceBack');
    commerceBack.href = localizedPage(showroomReturn ? showroomTarget : 'showroom.html#christmas');
    commerceBack.hidden = false;
  }
  function enterAfterAuth(user) {
    if (commerceTarget) { location.href = localizedPage(commerceTarget); return; }
    if (user && !user.onboarded) { location.href = localizedPage('setup.html'); return; }
    goPlay().then(function (direct) { if (!direct) location.href = localizedPage('lobby.html'); });
  }
  function checkSession() {
    var tk = session.read(); if (!tk) { setUser(null); return; }
    setAuthBtnsHidden(true); /* token present: hide login/signup now, restored by setUser(null) if /me rejects it */
    api('/me', { headers: { Authorization: 'Bearer ' + tk } }).then(function (b) {
      if (session.read() !== tk) return;
      if (b.user) { if (commerceTarget) { location.href = localizedPage(commerceTarget); return; } setUser(b.user); } else { if (b._status === 401) session.clear(); setUser(null); }
    }).catch(function () { if (session.read() === tk) setUser(null); });
  }
  document.getElementById('authForm').addEventListener('submit', function (e) {
    e.preventDefault(); if (busy) return;
    var email = document.getElementById('authEmail').value.trim(), pw = document.getElementById('authPassword').value;
    var body = { email: email, password: pw };
    if (mode === 'signup') {
      var n = document.getElementById('authName').value.trim(); if (n) body.username = n;
      if (window.TurboAttribution) body.attribution = window.TurboAttribution.get();
    }
    busy = true; submit.disabled = true; showMsg(I18N.t('pleaseWait', 'Please wait...'));
    api(mode === 'signup' ? '/auth/signup' : '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (b) {
        if (b.token) {
          if (!rememberSession(b.token)) return;
          saveLastEmail(email);
          storeBrowserCredential(email, pw);
          if (mode === 'signup' && window.TurboAttribution) {
            window.TurboAttribution.trackMetaOnce('vk_meta_registered', 'CompleteRegistration');
          }
          enterAfterAuth(b.user);
        }
        else if (b.error === 'banned') showMsg(I18N.t('accountBanned', 'Account banned') + (b.reason ? ': ' + b.reason : ''));
        else showMsg(authFailure(b, 'somethingWrong', 'Something went wrong'));
      }).catch(function () { showMsg(I18N.t('cannotReach', 'Cannot reach the server.')); })
      .then(function () { busy = false; submit.disabled = false; });
  });
  /* Local dev only: button is injected here, not present in the HTML markup. */
  if (location.hostname === 'localhost' || location.hostname.endsWith('.localhost') ||
    location.hostname === '127.0.0.1' || location.hostname === '::1') {
    testBtn = document.createElement('button');
    testBtn.type = 'button';
    testBtn.className = 'btn ghost';
    testBtn.textContent = I18N.t('testUser', 'Create test user');
    testBtn.hidden = mode !== 'signup';
    submit.after(testBtn);
    testBtn.addEventListener('click', function () {
      if (busy) return;
      busy = true; submit.disabled = true; testBtn.disabled = true;
      (function attempt(left) {
        var suffix = Date.now().toString(36) +
          Array.from(crypto.getRandomValues(new Uint8Array(6)), function (b) { return (b % 36).toString(36); }).join('');
        var username = 'Test_' + suffix.slice(-10);
        var email = 'test_' + suffix + '@test.local';
        var password = 'Test!' + suffix + 'x9';
        document.getElementById('authName').value = username;
        document.getElementById('authEmail').value = email;
        document.getElementById('authPassword').value = password;
        showMsg(I18N.t('creatingTest', 'Creating test user {name}…').replace('{name}', username));
        api('/auth/signup', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email, password: password, username: username })
        })
          .then(function (b) {
            if (b.token) {
              if (rememberSession(b.token)) { enterAfterAuth(b.user); return; }
              busy = false; submit.disabled = false; testBtn.disabled = false;
              return;
            }
            if (b._status === 409 && left > 1) { attempt(left - 1); return; }
            showMsg(authFailure(b, 'somethingWrong', 'Something went wrong'));
            busy = false; submit.disabled = false; testBtn.disabled = false;
          }).catch(function () {
            showMsg(I18N.t('cannotReach', 'Cannot reach the server.'));
            busy = false; submit.disabled = false; testBtn.disabled = false;
          });
      })(3);
    });
  }
  document.getElementById('navLogout').addEventListener('click', function () {
    var tk = session.read(); session.clear(); closeAccountMenu(); setUser(null);
    if (tk) {
      cleanupNativePushOnLogout(API, tk).finally(function () {
        api('/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + tk } }).catch(function () { });
      });
    }
  });
  document.querySelectorAll('a[href="game.html"],a[href="lobby.html"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!session.read()) { e.preventDefault(); open('login'); return; }
      if (new URL(a.href).pathname.endsWith('/lobby.html')) {
        e.preventDefault();
        goPlay().then(function (direct) { if (!direct) location.href = localizedPage('lobby.html'); });
      }
    });
  });
  document.querySelectorAll('a[href="showroom.html"],a[href="showroom.html#christmas"],a[href="features.html"],a[href^="setup.html?"],a[href^="game.html?"],a[href="lobby.html"]').forEach(function (link) {
    link.href = localizedPage(link.getAttribute('href'));
  });
  function refreshSeasonalEntry() {
    fetch(API + '/api/shop/seasonal', { cache:'no-store' }).then(function (res) {
      if (!res.ok) return null; return res.json();
    }).then(function (data) {
      var active = (data && data.seasonalCars || []).filter(function (offer) { return offer.available && Number.isSafeInteger(offer.heatPrice); });
      var entry=document.getElementById('seasonalEntry');
      if (!active.length) {entry.hidden=true;return;}
      var min = new Intl.NumberFormat(I18N.locale).format(Math.min.apply(null,active.map(function (a) { return a.heatPrice; })));
      var priceCopy = I18N.t('seasonalEntryPrice', 'Limited-edition cars · from {n} HEAT');
      document.getElementById('seasonalEntryPrice').textContent = priceCopy.replace('{n}',min);
      entry.hidden = false;
    }).catch(function () {});
  }
  refreshSeasonalEntry();
  window.addEventListener('focus', refreshSeasonalEntry);
  try { var reason = sessionStorage.getItem('vk_msg'); if (reason) { sessionStorage.removeItem('vk_msg'); open('login'); showMsg(reason); } } catch (_) { }
  if (commerceTarget) open('login');
  function handleGoogleCredential(resp) {
    if (!resp || !resp.credential || busy) return;
    var body = { credential: resp.credential };
    if (mode === 'signup') {
      var n = document.getElementById('authName').value.trim(); if (n) body.username = n;
      if (window.TurboAttribution) body.attribution = window.TurboAttribution.get();
    }
    busy = true; submit.disabled = true; showMsg(I18N.t('signingGoogle', 'Signing in with Google...'));
    api('/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (b) {
        if (b.token) {
          if (!rememberSession(b.token)) return;
          if (b.user && b.user.email) saveLastEmail(b.user.email);
          if (window.TurboAttribution) {
            window.TurboAttribution.trackMetaOnce('vk_meta_registered', 'CompleteRegistration');
          }
          enterAfterAuth(b.user);
        }
        else if (b.error === 'banned') showMsg(I18N.t('accountBanned', 'Account banned') + (b.reason ? ': ' + b.reason : ''));
        else showMsg(authFailure(b, 'googleFailed', 'Google sign-in failed'));
      }).catch(function () { showMsg(I18N.t('cannotReach', 'Cannot reach the server.')); })
      .then(function () { busy = false; submit.disabled = false; });
  }
  var googleButtonLoader;
  function initGoogleAuth() {
    // Play Store v1: web GIS popup is blocked in Android WebView.
    // TODO(android-v1.1): wire native Android Credential Manager -> POST /auth/google
    // after Play App Signing provides the production SHA-1 fingerprint.
    if (!isFeatureEnabled("webGoogleAuth")) {
      var googleSection = document.getElementById('googleAuthSection');
      if (googleSection) googleSection.hidden = true;
      return Promise.resolve();
    }
    if (!googleButtonLoader) {
      googleButtonLoader = import('./landing-google.js').then(function (google) {
        return google.createGoogleButton({
          onCredential: handleGoogleCredential,
          readLocale: function () { return I18N.locale; },
          readClientId: async function () {
            return window.__GAME_CONFIG__?.googleClientId ||
              (await api('/auth/config', { signal: AbortSignal.timeout(5000) }))?.googleClientId;
          }
        });
      }).catch(function () { googleButtonLoader = null; return null; });
    }
    return googleButtonLoader.then(function (show) { return show?.(); });
  }
  document.querySelectorAll('[data-set-lang]').forEach(function (b) {
    b.addEventListener('click', function () { if (window.TurboI18n) window.TurboI18n.setLang(b.getAttribute('data-set-lang')); });
  });
  import('./landing-gallery.js').then(function (gallery) {
    gallery.mountLandingGallery({ text: I18N.t });
  }).catch(function (error) { console.error('Could not initialize the screenshot gallery.', error); });
  checkSession();
  var poster = document.getElementById('wantedBoard');
  if (poster && window.IntersectionObserver) {
    var observePoster = new IntersectionObserver(function (entries) {
      if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
      observePoster.disconnect();
      loadWanted();
    }, { rootMargin: '300px' });
    observePoster.observe(poster);
  } else if (poster) loadWanted();
})();
