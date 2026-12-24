const GSI_SCRIPT = "https://accounts.google.com/gsi/client";

function loadGoogleSdk({ doc, view, timeoutMs }) {
  if (view.google?.accounts?.id) return Promise.resolve(view.google.accounts.id);
  return new Promise((resolve, reject) => {
    const script = doc.createElement("script");
    script.src = GSI_SCRIPT;
    script.async = true;
    const done = () => {
      view.clearTimeout(timer);
      script.onload = script.onerror = null;
      const sdk = view.google?.accounts?.id;
      if (sdk) resolve(sdk);
      else {
        script.remove();
        reject(new Error("Google sign-in script unavailable."));
      }
    };
    const timer = view.setTimeout(done, timeoutMs);
    script.onload = script.onerror = done;
    doc.head.append(script);
  });
}

// Instantiate only on the auth modal's first open. Bounded failure leaves
// email/password working, and a later open may retry a temporary SDK failure.
export function createGoogleButton({
  doc = document, view = window, readClientId, readLocale, onCredential,
  timeoutMs = 8000, loadSdk = loadGoogleSdk,
}) {
  let pending = null;
  let rendered = false;
  return function show() {
    if (rendered) return Promise.resolve(true);
    if (pending) return pending;
    pending = Promise.resolve().then(async () => {
      const section = doc.getElementById("googleAuthSection");
      const button = doc.getElementById("googleBtnWrap");
      if (!section || !button) return false;
      const clientId = await readClientId();
      if (!clientId) return false;
      const google = await loadSdk({ doc, view, timeoutMs });
      google.initialize({ client_id: clientId, callback: onCredential });
      google.renderButton(button, {
        theme: "filled_black", size: "large", width: 320,
        text: "continue_with", shape: "rectangular", locale: readLocale(),
      });
      section.hidden = false;
      rendered = true;
      return true;
    }).catch(() => false).finally(() => { pending = null; });
    return pending;
  };
}
