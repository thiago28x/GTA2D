import { expect, test } from "bun:test";
import { createLandingAutoJoin, createLandingSession } from "../../shared/landing-session.js";
import { mountLandingGallery } from "../../shared/landing-gallery.js";
import { createGoogleButton } from "../../shared/landing-google.js";

class Element {
  constructor(attrs = {}, children = []) {
    this.attrs = attrs;
    this.children = children;
    this.handlers = new Map();
    this.classList = { toggle: () => {} };
    this.style = {};
    this.hidden = true;
  }
  getAttribute(name) { return this.attrs[name] ?? null; }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  contains(element) { return element === this || this.children.includes(element); }
  querySelectorAll(selector) {
    return selector === ".hero-slide" ? this.slides :
      selector === ".hero-thumb" ? this.thumbs :
      this.children.filter(element => element.getAttribute("data-full-src"));
  }
  addEventListener(type, callback) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(callback);
  }
  removeEventListener(type, callback) { this.handlers.get(type)?.delete(callback); }
  emit(type, data) { for (const callback of this.handlers.get(type) || []) callback(data); }
}

function fixture() {
  const image = new Element({ src: "preview.webp", "data-full-src": "full.jpg" });
  const first = new Element({ "data-caption": "first" }, [new Element({ src: "cover.jpg" })]);
  const second = new Element({ "data-caption": "second" }, [image]);
  const firstThumb = new Element({ "data-hero-index": "0" });
  const secondThumb = new Element({ "data-hero-index": "1" });
  const gallery = new Element({}, [firstThumb, secondThumb]);
  Object.assign(gallery, { slides: [first, second], thumbs: [firstThumb, secondThumb] });
  const caption = new Element(), counter = new Element(), progress = new Element();
  const motion = new Element();
  motion.matches = false;
  const next = new Element();
  const nodes = { heroGallery: gallery, heroCaption: caption, heroCounter: counter,
    heroProgress: progress, heroNext: next };
  const doc = Object.assign(new Element(), { hidden: false, getElementById: key => nodes[key] });
  let intersection;
  let seq = 0;
  const frames = new Map();
  const view = {
    matchMedia: () => motion,
    IntersectionObserver: class { constructor(fn) { intersection = fn; } observe() {} disconnect() {} },
    requestAnimationFrame(fn) { const id = ++seq; frames.set(id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  return { first, second, firstThumb, secondThumb, caption, counter, doc, view, gallery, image,
    next, motion, frames, setVisible(value) { intersection([{ target: gallery, isIntersecting: value }]); },
    frame(at) { const [id, fn] = frames.entries().next().value; frames.delete(id); fn(at); } };
}

test("static landing eagerly references just the first full-size screenshot and no Google SDK", async () => {
  const html = await Bun.file(new URL("../../landing.html", import.meta.url)).text();
  const photos = [...html.matchAll(/<img\b[^>]*class="hero-slide-(?:bg|img)"[^>]*>/g)]
    .map(([tag]) => tag.match(/\ssrc="([^"]+\.jpg)"/)?.[1]).filter(Boolean);
  expect([...new Set(photos)]).toEqual(["assets/landing/20-12-26/linguini.jpg"]);
  expect(html).toContain('fetchpriority="high"');
  expect(html).not.toContain("accounts.google.com/gsi/client");
  expect(html).toContain('src="./shared/landing-page.js"');
  const js = await Bun.file(new URL("../../shared/landing-page.js", import.meta.url)).text();
  expect(js).toContain("void initGoogleAuth()");
  expect(js).toContain("storageRequired");
  expect(js).toContain("IntersectionObserver");
  expect(() => new Bun.Transpiler({ loader: "js" }).scanImports(js)).not.toThrow();
  for (const name of ["linguini", "linguini-paynspray", "flying-gta", "jake-house"]) {
    const thumb = Bun.file(new URL(`../../assets/landing/20-12-26/${name}-preview.webp`, import.meta.url));
    expect(await thumb.exists()).toBe(true);
    expect(thumb.size).toBeLessThan(5000);
  }
});

test("gallery autoplay stays idle offscreen, hidden, hovered, focused and reduced-motion", () => {
  const f = fixture();
  const stop = mountLandingGallery({ ...f, duration: 20, text: key => key });
  expect(f.frames.size).toBe(0);
  expect(f.image.getAttribute("src")).toBe("preview.webp");
  expect(f.second.getAttribute("aria-hidden")).toBe("true");
  f.setVisible(true);
  expect(f.frames.size).toBe(1);
  f.gallery.emit("focusin");
  f.gallery.emit("mouseenter");
  expect(f.frames.size).toBe(0);
  f.gallery.emit("mouseleave");
  expect(f.frames.size).toBe(0); // Focus independently still pauses.
  f.gallery.emit("focusout", { relatedTarget: null });
  expect(f.frames.size).toBe(1);
  f.doc.hidden = true;
  f.doc.emit("visibilitychange");
  expect(f.frames.size).toBe(0);
  f.doc.hidden = false;
  f.doc.emit("visibilitychange");
  expect(f.frames.size).toBe(1);
  f.motion.matches = true;
  f.motion.emit("change");
  expect(f.frames.size).toBe(0);
  f.motion.matches = false;
  f.motion.emit("change");
  f.frame(0);
  f.frame(21);
  expect(f.image.getAttribute("src")).toBe("full.jpg");
  expect(f.second.getAttribute("aria-hidden")).toBe("false");
  expect(f.caption.textContent).toBe("heroCaption2");
  expect(f.counter.textContent).toBe("02 / 02");
  f.image.emit("error");
  expect(f.image.getAttribute("src")).toBe("preview.webp");
  stop();
  expect(f.frames.size).toBe(0);
});

test("gallery controls still work without autoplay", () => {
  const f = fixture();
  f.motion.matches = true;
  const stop = mountLandingGallery(f);
  f.next.emit("click");
  expect(f.secondThumb.getAttribute("aria-selected")).toBe("true");
  f.gallery.emit("keydown", { key: "ArrowLeft", preventDefault() {} });
  expect(f.firstThumb.getAttribute("aria-selected")).toBe("true");
  f.gallery.emit("touchstart", { touches: [{ clientX: 100 }] });
  f.gallery.emit("touchcancel");
  f.gallery.emit("touchend", { changedTouches: [{ clientX: 10 }] });
  expect(f.firstThumb.getAttribute("aria-selected")).toBe("true");
  f.gallery.emit("touchstart", { touches: [{ clientX: 100 }] });
  f.gallery.emit("touchend", { changedTouches: [{ clientX: 10 }] });
  expect(f.secondThumb.getAttribute("aria-selected")).toBe("true");
  expect(f.frames.size).toBe(0);
  stop();
});

test("Google button loads only on open, one inflight request, and retries a transient SDK failure", async () => {
  const section = new Element(), button = new Element();
  const doc = { getElementById: key => key === "googleAuthSection" ? section : button };
  let ids = 0, loads = 0, renders = 0;
  const credential = () => {};
  const show = createGoogleButton({
    doc, view: {}, timeoutMs: 100, onCredential: credential, readLocale: () => "pt-BR",
    readClientId() { ids++; return "test-client"; },
    async loadSdk() {
      if (++loads === 1) throw Error("blocked");
      return {
        initialize(options) { expect(options).toEqual({ client_id: "test-client", callback: credential }); },
        renderButton(target, options) { expect(target).toBe(button); expect(options.locale).toBe("pt-BR"); renders++; },
      };
    },
  });
  expect(ids).toBe(0);
  const first = show();
  expect(show()).toBe(first);
  expect(await first).toBe(false);
  expect(section.hidden).toBe(true);
  expect(await show()).toBe(true);
  expect(section.hidden).toBe(false);
  expect(await show()).toBe(true);
  expect([ids, loads, renders]).toEqual([2, 2, 1]);
});


test("blocked browser storage cannot break viewing, and session failures stay explicit", () => {
  const blocked = createLandingSession(() => { throw new Error("storage denied"); });
  expect(blocked.read()).toBe("");
  expect(blocked.save("test")).toBe(false);
  expect(() => blocked.clear()).not.toThrow();
  const memory = new Map();
  const session = createLandingSession(() => ({
    setItem: (key, value) => memory.set(key, value),
    getItem: key => memory.get(key),
    removeItem: key => memory.delete(key),
  }));
  expect(session.save("test")).toBe(true);
  expect(session.read()).toBe("test");
  session.clear();
  expect(session.read()).toBe("");
});

test("direct play shares only inflight work, retries failed tickets and ignores signed-out results", async () => {
  let token = "first", resolveReply, calls = 0;
  const tryJoin = createLandingAutoJoin({
    readToken: () => token,
    request: () => new Promise(resolve => { calls++; resolveReply = resolve; }),
  });
  const failed = tryJoin();
  expect(tryJoin()).toBe(failed);
  await Promise.resolve();
  resolveReply(null);
  expect(await failed).toBeNull();
  const changed = tryJoin();
  await Promise.resolve();
  token = "";
  resolveReply({ ticket: "one-use" });
  expect(await changed).toBeNull();
  expect(await tryJoin()).toBeNull();
  expect(calls).toBe(2);
});
