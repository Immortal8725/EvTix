import test from "node:test";
import assert from "node:assert/strict";
import { isAutoHideExcluded, notifyChromeRoute, showChrome, useAutoHideChrome } from "../src/lib/use-auto-hide-chrome";

/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any */
const react = require("react");

type Deps = readonly unknown[] | undefined;
type Slot = any;

function mountHook() {
  const slots: Slot[] = [];
  let cursor = 0;
  let pending: (() => void)[] = [];
  let dirty = false;
  let result: any;
  let options: any;

  const same = (a: Deps, b: Deps) => !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const mocks = {
    useState(initial: any) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { value: typeof initial === "function" ? initial() : initial };
      if (!slots[i].set) {
        slots[i].set = (next: any) => {
          const value = typeof next === "function" ? next(slots[i].value) : next;
          if (!Object.is(value, slots[i].value)) {
            slots[i].value = value;
            dirty = true;
          }
        };
      }
      return [slots[i].value, slots[i].set];
    },
    useRef(initial: any) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { current: initial };
      return slots[i];
    },
    useCallback(fn: any, deps: Deps) {
      const i = cursor++;
      if (!(i in slots) || !same(slots[i].deps, deps)) slots[i] = { fn, deps };
      return slots[i].fn;
    },
    useEffect(fn: () => any, deps?: Deps) {
      const i = cursor++;
      const prev = slots[i];
      if (!prev || !same(prev.deps, deps)) {
        const slot: Slot = { deps, cleanup: prev?.cleanup };
        slots[i] = slot;
        pending.push(() => {
          slot.cleanup?.();
          slot.cleanup = fn();
        });
      }
    },
    useSyncExternalStore(_sub: any, get: () => any) {
      return get();
    },
  };

  const original: any = {};
  for (const [k, v] of Object.entries(mocks)) {
    original[k] = react[k];
    react[k] = v;
  }
  

  function render(next = options) {
    options = next;
    let guard = 0;
    do {
      dirty = false;
      cursor = 0;
      pending = [];
      const runTestHook = useAutoHideChrome;
      result = runTestHook(options.route, options.forced);
      const run = pending;
      run.forEach((fn) => fn());
      if (++guard > 30) throw new Error("Hook did not settle");
    } while (dirty);
    return result;
  }

  return {
    render,
    unmount() {
      for (const slot of slots) slot?.cleanup?.();
      for (const [k, v] of Object.entries(original)) react[k] = v;
      
    },
  };
}

const g = globalThis as any;

class Target {
  listeners = new Map<string, Set<(e: any) => void>>();
  options = new Map<string, any>();
  addEventListener(type: string, fn: (e: any) => void, options?: any) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
    this.options.set(type, options);
  }
  removeEventListener(type: string, fn: (e: any) => void) {
    this.listeners.get(type)?.delete(fn);
  }
  emit(type: string, data: any = {}) {
    for (const fn of this.listeners.get(type) ?? []) fn({ type, ...data });
  }
}

class Observer {
  static current: Observer | null = null;
  active = true;
  constructor(public callback: (records: any[]) => void) {
    Observer.current = this;
  }
  observe() {}
  disconnect() {
    this.active = false;
  }
}

let mounted: ReturnType<typeof mountHook> | null = null;
let frames: (() => void)[] = [];
let overlays: any[] = [];
let sentinels: any[] = [];

function element(tagName = "DIV", extra: any = {}) {
  const el: any = {
    nodeType: 1,
    tagName,
    getClientRects: () => [{}],
    getAttribute: () => null,
    matches: () => false,
    closest: () => null,
    querySelector: () => null,
    ...extra,
  };
  return el;
}

function flush() {
  const run = frames;
  frames = [];
  run.forEach((fn) => fn());
  return mounted!.render();
}

function scrollTo(y: number) {
  g.window.scrollY = y;
  g.window.emit("scroll");
  return flush();
}

function mount(route = "/explore") {
  mounted = mountHook();
  mounted.render({ route, forced: false });
  flush();
  return mounted;
}

function setOverlay(open: boolean) {
  const node = element("DIV", { matches: () => true });
  overlays = open ? [node] : [];
  Observer.current!.callback([{ type: "childList", addedNodes: open ? [node] : [], removedNodes: open ? [] : [node] }]);
  return flush();
}

test.beforeEach(() => {
  frames = [];
  overlays = [];
  sentinels = [];
  const win: any = new Target();
  win.scrollY = 0;
  win.innerHeight = 800;
  win.requestAnimationFrame = (fn: () => void) => frames.push(fn);
  win.cancelAnimationFrame = (id: number) => { if (frames[id - 1]) frames[id - 1] = () => {}; };
  win.dispatchEvent = (event: Event) => { win.emit(event.type); return true; };
  g.window = win;
  const doc: any = new Target();
  doc.activeElement = null;
  doc.body = {};
  doc.documentElement = { scrollHeight: 5000 };
  doc.querySelectorAll = (selector: string) => selector === '[data-testid="infinite-sentinel"]' ? sentinels : overlays;
  g.document = doc;
  g.MutationObserver = Observer;
});

test.afterEach(() => {
  mounted?.unmount();
  mounted = null;
  delete g.window;
  delete g.document;
  delete g.MutationObserver;
});

test("hides after downward intent, reveals on upward scroll and stays visible at the top", () => {
  mount();
  assert.equal(scrollTo(55), false);
  assert.equal(scrollTo(200), true);
  assert.equal(scrollTo(196), true, "tiny upward movement is ignored");
  assert.equal(scrollTo(188), false);
  assert.equal(scrollTo(193), false);
  assert.equal(scrollTo(198), true);
  assert.equal(scrollTo(40), false);
  assert.equal(scrollTo(-20), false, "overscroll bounce at the top is ignored");
});

test("coalesces scroll events into one animation frame using passive listeners", () => {
  mount();
  assert.deepEqual(g.window.options.get("scroll"), { passive: true });
  for (const y of [100, 150, 250]) {
    g.window.scrollY = y;
    g.window.emit("scroll");
  }
  assert.equal(frames.length, 1);
  assert.equal(flush(), true);
});

test("reveals at the real end of a finite list but not at a temporary end", () => {
  mount();
  sentinels = [element()];
  assert.equal(scrollTo(300), true);
  assert.equal(scrollTo(4200), true);
  assert.equal(scrollTo(4260), true, "bottom overscroll does not count as scrolling up");
  sentinels = [];
  assert.equal(scrollTo(3600), false);
  assert.equal(scrollTo(3800), true);
  assert.equal(scrollTo(4100), false);
});

test("overlays, search and focused inputs keep navigation visible", () => {
  const hook = mount();
  assert.equal(scrollTo(300), true);
  assert.equal(setOverlay(true), false);
  assert.equal(scrollTo(500), false);
  assert.equal(setOverlay(false), false);
  assert.equal(scrollTo(650), true);

  const input = element("INPUT", { type: "search" });
  g.document.activeElement = input;
  g.document.emit("focusin", { target: input });
  assert.equal(flush(), false);
  assert.equal(scrollTo(850), false);
  g.document.activeElement = null;
  g.document.emit("focusout", { target: input });
  assert.equal(flush(), false);
  assert.equal(scrollTo(1000), true);

  assert.equal(hook.render({ route: "/explore", forced: true }), false);
  flush();
  assert.equal(scrollTo(1200), false);
  hook.render({ route: "/explore", forced: false });
  assert.equal(flush(), false);
});

test("route changes and Back to top reveal navigation", () => {
  const hook = mount();
  assert.equal(scrollTo(300), true);
  showChrome();
  assert.equal(hook.render(), false);
  assert.equal(scrollTo(150), false);
  assert.equal(scrollTo(0), false);

  assert.equal(scrollTo(400), true);
  assert.equal(hook.render({ route: "/", forced: false }), false);
  flush();
  assert.equal(scrollTo(600), true);
  notifyChromeRoute();
  assert.equal(hook.render(), false);
  flush();

  assert.equal(scrollTo(800), true);
  assert.equal(hook.render({ route: "/", forced: false }), true);
  assert.equal(hook.render({ route: "/market", forced: false }), false);
  flush();
  assert.equal(hook.render({ route: "/", forced: false }), false);
});

test("keyboard focus in a hidden bar reveals it and keeps it visible", () => {
  mount();
  assert.equal(scrollTo(300), true);
  const link = element("A", { closest: (s: string) => s === "[data-chrome]" ? link : null });
  g.document.emit("keydown", { key: "Tab" });
  g.document.activeElement = link;
  g.document.emit("focusin", { target: link });
  assert.equal(flush(), false);
  assert.equal(scrollTo(500), false);
  g.document.activeElement = null;
  g.document.emit("focusout", { target: link });
  flush();
  assert.equal(scrollTo(700), true);
});

test("checkout, forms, conversations and admin never hide navigation", () => {
  const excluded = ["/checkout/1", "/pay/1", "/pay/resale/1", "/admin", "/admin/events", "/login", "/messages/1", "/organizer/events/new", "/rsvp/new", "/blog/write"];
  for (const path of excluded) assert.equal(isAutoHideExcluded(path), true, path);
  for (const path of ["/", "/explore", "/market", "/shops", "/services", "/messages", "/profile", "/events/azantix-preview-1", "/organiser/name"]) {
    assert.equal(isAutoHideExcluded(path), false, path);
  }
  mount("/checkout/1");
  assert.equal(scrollTo(500), false);
});

test("removes listeners when unmounted", () => {
  const hook = mount();
  hook.unmount();
  mounted = null;
  for (const set of g.window.listeners.values()) assert.equal(set.size, 0);
  for (const set of g.document.listeners.values()) assert.equal(set.size, 0);
  assert.equal(Observer.current!.active, false);
});
