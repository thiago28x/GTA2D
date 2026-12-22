const PRODUCTION_RELEASE_RE = /^v[1-9][0-9]*$/;

export function isProductionRelease(value) {
  return typeof value === "string" && PRODUCTION_RELEASE_RE.test(value);
}

export function createVersionTracker({ initialRelease = null, onUpdate = () => {} } = {}) {
  let knownRelease = isProductionRelease(initialRelease) ? initialRelease : null;
  let notified = false;

  function trigger(nextRelease = null) {
    if (notified) return true;
    notified = true;
    onUpdate(nextRelease);
    return true;
  }

  return {
    get knownRelease() {
      return knownRelease;
    },
    get notified() {
      return notified;
    },
    observe(serverRelease) {
      if (!isProductionRelease(serverRelease)) return false;
      if (!knownRelease) {
        knownRelease = serverRelease;
        return false;
      }
      if (serverRelease !== knownRelease) {
        return trigger(serverRelease);
      }
      return false;
    },
    forceUpdate(serverRelease = null) {
      return trigger(isProductionRelease(serverRelease) ? serverRelease : null);
    },
  };
}

export function mountVersionBanner(el, { initialRelease = null, onReload } = {}) {
  const show = () => {
    if (!el) return;
    el.hidden = false;
  };
  const tracker = createVersionTracker({ initialRelease, onUpdate: show });

  if (el) {
    const triggerReload = () => {
      if (typeof onReload === "function") onReload();
      else window.location.reload();
    };
    const btn = el.querySelector("button") || el;
    btn.addEventListener("click", triggerReload);
  }

  return {
    observe: (serverRelease) => tracker.observe(serverRelease),
    show: (serverRelease = null) => tracker.forceUpdate(serverRelease),
    tracker,
  };
}
