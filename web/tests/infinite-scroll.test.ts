import test from "node:test";
import assert from "node:assert/strict";
import * as hookModule from "../src/lib/use-infinite-scroll";
import { canLoop, hasInfiniteMore, infiniteItems, loopKey, nextInfiniteCount } from "../src/lib/infinite-items";

/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any */
// A small hook runner lets the real hook run under node:test without a browser DOM.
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
  const { useInfiniteScroll } = hookModule;

  function render(next = options) {
    options = next;
    let guard = 0;
    do {
      dirty = false;
      cursor = 0;
      pending = [];
      const runTestHook = useInfiniteScroll;
      result = runTestHook(options);
      const run = pending;
      run.forEach((fn) => fn());
      if (++guard > 30) throw new Error("Hook did not settle");
    } while (dirty);
    return result;
  }

  return {
    render,
    attach(node: any) {
      result.ref(node);
      return render();
    },
    unmount() {
      for (const slot of slots) slot?.cleanup?.();
      for (const [k, v] of Object.entries(original)) react[k] = v;
      
    },
  };
}

class FakeObserver {
  static all: FakeObserver[] = [];
  active = false;
  target: any;
  callback: (entries: any[]) => void;
  options: any;
  constructor(callback: (entries: any[]) => void, options: any) {
    this.callback = callback;
    this.options = options;
    FakeObserver.all.push(this);
  }
  observe(target: any) {
    this.target = target;
    this.active = true;
  }
  disconnect() {
    this.active = false;
  }
  fire(isIntersecting = true) {
    this.callback([{ isIntersecting, target: this.target }]);
  }
}

const g = globalThis as any;
function activeObservers() {
  return FakeObserver.all.filter((o) => o.active);
}
function fireAll() {
  for (const o of activeObservers()) o.fire();
}

test.beforeEach(() => {
  FakeObserver.all = [];
  g.window = { IntersectionObserver: FakeObserver };
});
test.afterEach(() => {
  delete g.window;
});

test("sentinel loads once per batch, only when approaching, and stops at the end", async () => {
  let calls = 0;
  const h = mountHook();
  try {
    const base = { hasMore: true, batch: 0, onLoadMore: () => { calls++; } };
    h.render(base);
    h.attach({ id: "sentinel" });
    assert.equal(activeObservers().length, 1);
    assert.equal(activeObservers()[0].options.rootMargin, "600px 0px");

    activeObservers()[0].fire(false);
    assert.equal(calls, 0);

    const first = activeObservers()[0];
    first.fire();
    first.fire();
    await Promise.resolve();
    assert.equal(calls, 1);

    h.render({ ...base, batch: 1 });
    fireAll();
    assert.equal(calls, 2);

    h.render({ ...base, batch: 2, hasMore: false });
    assert.equal(activeObservers().length, 0);
    fireAll();
    await h.render({ ...base, batch: 2, hasMore: false }).loadMore();
    assert.equal(calls, 2);
  } finally {
    h.unmount();
  }
});

test("sentinel does not start a second request while an async load is pending", async () => {
  let calls = 0;
  let finish!: () => void;
  const h = mountHook();
  try {
    const opts = {
      hasMore: true,
      batch: 0,
      onLoadMore: () => {
        calls++;
        return new Promise<void>((resolve) => { finish = resolve; });
      },
    };
    h.render(opts);
    h.attach({});
    fireAll();
    let r = h.render();
    assert.equal(r.loading, true);
    fireAll();
    await r.loadMore();
    assert.equal(calls, 1);
    finish();
    await Promise.resolve();
    await Promise.resolve();
    r = h.render();
    assert.equal(r.loading, false);
    assert.equal(calls, 1);
  } finally {
    h.unmount();
  }
});

test("without IntersectionObserver the hook exposes a manual fallback", async () => {
  g.window = {};
  let calls = 0;
  const h = mountHook();
  try {
    const opts = { hasMore: true, batch: 0, onLoadMore: () => { calls++; } };
    h.render(opts);
    const r = h.attach({});
    assert.equal(r.supported, false);
    assert.equal(calls, 0);
    await r.loadMore();
    assert.equal(calls, 1);
  } finally {
    h.unmount();
  }
});

test("a failed load pauses automatic loading until the user retries", async () => {
  let calls = 0;
  const h = mountHook();
  try {
    const opts = {
      hasMore: true,
      batch: 0,
      onLoadMore: async () => {
        calls++;
        if (calls === 1) throw new Error("offline");
      },
    };
    h.render(opts);
    h.attach({});
    fireAll();
    await new Promise((resolve) => setTimeout(resolve, 0));
    let r = h.render();
    assert.equal(r.failed, true);
    assert.equal(activeObservers().length, 0);
    await r.loadMore();
    r = h.render();
    assert.equal(calls, 2);
    assert.equal(r.failed, false);
  } finally {
    h.unmount();
  }
});

test("discovery loops append the same real items below the existing ones over several cycles", () => {
  const items = ["a", "b", "c", "d", "e", "f", "g"];
  let count = 4;
  let previous = infiniteItems(items, count, true, (x) => x);
  for (let step = 0; step < 8; step++) {
    assert.equal(hasInfiniteMore(count, items.length, true), true);
    count = nextInfiniteCount(count, items.length, 4, true);
    const next = infiniteItems(items, count, true, (x) => x);
    assert.deepEqual(next.slice(0, previous.length), previous);
    previous = next;
  }
  assert.ok(previous.length >= items.length * 3);
  assert.deepEqual(previous.slice(0, 7).map((x) => x.item), items);
  assert.deepEqual(previous.slice(7, 14).map((x) => x.item), items);
  assert.deepEqual(previous.slice(14, 21).map((x) => x.item), items);
  assert.ok(previous.every((x) => items.includes(x.item)));
  assert.equal(new Set(previous.map((x) => x.key)).size, previous.length);
  assert.equal(previous[7].key, loopKey("a", 1));
  assert.equal(previous[7].key, "a-1");
  assert.equal(previous[14].key, "a-2");
});

test("tiny discovery lists and non-looping lists stop at their real end", () => {
  const tiny = [1, 2, 3, 4, 5];
  assert.equal(canLoop(tiny.length, true), false);
  assert.equal(canLoop(0, true), false);
  assert.equal(hasInfiniteMore(5, tiny.length, true), false);
  assert.equal(nextInfiniteCount(5, tiny.length, 12, true), 5);
  assert.deepEqual(infiniteItems(tiny, 50, true, (x) => x).map((x) => x.item), tiny);
  assert.deepEqual(infiniteItems([], 50, true, (x: any) => x), []);

  const items = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.equal(hasInfiniteMore(8, items.length, false), false);
  assert.equal(nextInfiniteCount(8, items.length, 12, false), 8);
  assert.equal(infiniteItems(items, 50, false, (x) => x).length, 8);
  assert.equal(canLoop(6, true), true);

  const duplicates = [{ id: "x" }, { id: "y" }, { id: "x" }, { id: "z" }, { id: "w" }, { id: "v" }];
  const looped = infiniteItems(duplicates, 18, true, (x) => x.id);
  assert.equal(new Set(looped.map((x) => x.key)).size, 18);
});
