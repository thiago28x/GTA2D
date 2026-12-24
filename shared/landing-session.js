const TOKEN_KEY = "vk_token";

// Viewing the public page must work even in a WebView that blocks storage.
export function createLandingSession(getStorage = () => localStorage) {
  return {
    read() {
      try { return getStorage().getItem(TOKEN_KEY) || ""; } catch { return ""; }
    },
    save(token) {
      try { getStorage().setItem(TOKEN_KEY, token); return true; } catch { return false; }
    },
    clear() {
      try { getStorage().removeItem(TOKEN_KEY); } catch { /* Storage can be disabled. */ }
    },
  };
}

// Deduplicate simultaneous clicks, not completed one-use queue tickets or a
// transient null response. A result for a session that logged out is stale.
export function createLandingAutoJoin({ readToken, request }) {
  let pending = null;
  return () => {
    const token = readToken();
    if (!token) return Promise.resolve(null);
    if (pending?.token === token) return pending.promise;
    const attempt = { token };
    attempt.promise = Promise.resolve().then(() => request(token))
      .then(result => readToken() === token ? result : null)
      .catch(() => null)
      .finally(() => { if (pending === attempt) pending = null; });
    pending = attempt;
    return attempt.promise;
  };
}
