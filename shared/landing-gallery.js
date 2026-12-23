const DEFAULT_MS = 5500;
const pad = value => String(value).padStart(2, "0");

// The primary photo stays normal HTML. Only reveal a full-sized optional
// photo when a person or a visible gallery actually selects its preview.
export function mountLandingGallery({
  doc = document, view = window, text = (_key, fallback) => fallback, duration = DEFAULT_MS,
} = {}) {
  const gallery = doc.getElementById("heroGallery");
  if (!gallery) return () => {};
  const slides = [...gallery.querySelectorAll(".hero-slide")];
  if (!slides.length) return () => {};
  const thumbs = [...gallery.querySelectorAll(".hero-thumb")];
  const caption = doc.getElementById("heroCaption");
  const counter = doc.getElementById("heroCounter");
  const progress = doc.getElementById("heroProgress");
  const motion = view.matchMedia?.("(prefers-reduced-motion: reduce)");
  const disposers = [];
  const attempted = new WeakSet();
  let index = 0, elapsed = 0, lastTick = null, frame = null, touchX = null;
  let hovered = Boolean(gallery.matches?.(":hover")), focused = gallery.contains(doc.activeElement);
  let visible = !view.IntersectionObserver, disposed = false;

  function listen(target, event, handler, options) {
    if (!target?.addEventListener) return;
    target.addEventListener(event, handler, options);
    disposers.push(() => target.removeEventListener(event, handler, options));
  }

  function loadSelectedPhoto(slide) {
    for (const img of slide.querySelectorAll("img[data-full-src]")) {
      if (attempted.has(img)) continue;
      attempted.add(img);
      const preview = img.getAttribute("src");
      const full = img.getAttribute("data-full-src");
      if (!full || !preview) continue;
      listen(img, "error", () => { if (img.getAttribute("src") === full) img.setAttribute("src", preview); }, { once: true });
      img.setAttribute("loading", "eager");
      img.setAttribute("src", full);
    }
  }

  function paintBar(fraction) {
    if (progress) progress.style.transform = `scaleX(${fraction})`;
  }

  function draw() {
    loadSelectedPhoto(slides[index]);
    slides.forEach((slide, i) => {
      slide.classList.toggle("is-active", i === index);
      slide.setAttribute("aria-hidden", String(i !== index));
    });
    thumbs.forEach((thumb, i) => {
      const selected = i === index;
      thumb.classList.toggle("is-active", selected);
      thumb.setAttribute("aria-selected", String(selected));
    });
    if (caption) caption.textContent = text(`heroCaption${index + 1}`, slides[index].getAttribute("data-caption") || "");
    if (counter) counter.textContent = `${pad(index + 1)} / ${pad(slides.length)}`;
  }

  function select(next) {
    if (!Number.isInteger(next)) return;
    index = ((next % slides.length) + slides.length) % slides.length;
    elapsed = 0;
    lastTick = null;
    paintBar(0);
    draw();
  }

  function syncPlayback() {
    if (disposed || slides.length < 2 || !visible || hovered || focused || doc.hidden || motion?.matches) {
      if (frame !== null) view.cancelAnimationFrame(frame);
      frame = null;
      lastTick = null;
    } else if (frame === null) {
      frame = view.requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    frame = null;
    if (lastTick !== null) elapsed += Math.max(0, now - lastTick);
    lastTick = now;
    if (elapsed >= duration) {
      select(index + 1);
      lastTick = now;
    } else paintBar(elapsed / duration);
    syncPlayback();
  }

  listen(doc.getElementById("heroPrev"), "click", () => select(index - 1));
  listen(doc.getElementById("heroNext"), "click", () => select(index + 1));
  thumbs.forEach(thumb => listen(thumb, "click", () => select(Number(thumb.getAttribute("data-hero-index")))));
  listen(gallery, "mouseenter", () => { hovered = true; syncPlayback(); });
  listen(gallery, "mouseleave", () => { hovered = false; syncPlayback(); });
  listen(gallery, "focusin", () => { focused = true; syncPlayback(); });
  listen(gallery, "focusout", event => {
    focused = gallery.contains(event.relatedTarget);
    syncPlayback();
  });
  listen(gallery, "keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    select(index + (event.key === "ArrowLeft" ? -1 : 1));
  });
  listen(gallery, "touchstart", event => {
    touchX = event.touches?.length === 1 ? event.touches[0].clientX : null;
  }, { passive: true });
  listen(gallery, "touchend", event => {
    const x = touchX;
    touchX = null;
    if (x === null || !event.changedTouches?.length) return;
    const delta = event.changedTouches[0].clientX - x;
    if (Math.abs(delta) > 40) select(index + (delta < 0 ? 1 : -1));
  }, { passive: true });
  listen(gallery, "touchcancel", () => { touchX = null; });
  listen(doc, "visibilitychange", syncPlayback);
  listen(motion, "change", syncPlayback);
  const observer = view.IntersectionObserver ? new view.IntersectionObserver(entries => {
    visible = entries.some(entry => entry.target === gallery && entry.isIntersecting);
    syncPlayback();
  }) : null;
  observer?.observe(gallery);
  draw();
  syncPlayback();
  return () => {
    disposed = true;
    syncPlayback();
    observer?.disconnect();
    for (const dispose of disposers) dispose();
  };
}
