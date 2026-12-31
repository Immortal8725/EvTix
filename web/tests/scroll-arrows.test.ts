import test from "node:test";
import assert from "node:assert/strict";
import * as hookModule from "../src/lib/use-infinite-scroll";
import { isFeedPaused, prepareForBottom, registerBottomList, resumeFeedOnNextDownwardScroll, allowAutomaticLoading, scrollArrowVisibility, setFeedPaused } from "../src/lib/scroll-arrows";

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


const hidden = { up: false, down: false };
test.beforeEach(() => {
  FakeObserver.all = [];
  setFeedPaused(false);
  g.window = { IntersectionObserver: FakeObserver };
});
test.afterEach(() => {
  setFeedPaused(false);
  delete g.window;
});

test("arrows are hidden at the top and appear after scrolling most of a screen", () => {
  assert.deepEqual(scrollArrowVisibility(hidden, 0, 800, 4000), hidden);
  assert.deepEqual(scrollArrowVisibility(hidden, 300, 800, 4000), hidden);
  assert.deepEqual(scrollArrowVisibility(hidden, 0, 800, 600), hidden);
  assert.deepEqual(scrollArrowVisibility(hidden, 800, 800, 4000), { up: true, down: true });
});

test("down arrow hides only at the true bottom and both hide on returning to the top", () => {
  const shown = { up: true, down: true };
  assert.deepEqual(scrollArrowVisibility(shown, 3200, 800, 4000), { up: true, down: false });
  assert.deepEqual(scrollArrowVisibility(shown, 3200, 800, 4000, true), { up: true, down: true });
  assert.deepEqual(scrollArrowVisibility(shown, 150, 800, 4000), shown);
  assert.deepEqual(scrollArrowVisibility(shown, 0, 800, 4000), hidden);
});

function listed(looping: boolean) {
  let loadedAll = 0;
  const node = { getClientRects: () => [{}], closest: () => null } as any;
  const unregister = registerBottomList(() => ({
    element: () => node,
    looping,
    loadAll: () => { loadedAll++; },
  }));
  return { unregister, count: () => loadedAll };
}

test("going to the bottom freezes a loop and never appends loop cycles; scrolling resumes loading afterwards", async () => {
  let calls = 0;
  let pausedWhenCalled = false;
  const loop = listed(true);
  const h = mountHook();
  try {
    const opts = { hasMore: true, batch: 0, onLoadMore: () => { calls++; pausedWhenCalled = isFeedPaused(); } };
    h.render(opts);
    h.attach({ id: "sentinel" });
    const old = FakeObserver.all[0];
    prepareForBottom();
    assert.equal(isFeedPaused(), true);
    assert.equal(loop.count(), 0);
    old.fire();
    await h.render().loadMore();
    assert.equal(calls, 0);
    assert.equal(FakeObserver.all.filter((o: any) => o.active).length, 0);

    setFeedPaused(false);
    prepareForBottom();
    resumeFeedOnNextDownwardScroll();
    h.render();
    assert.equal(isFeedPaused(), false);
    assert.equal(FakeObserver.all.filter((o: any) => o.active).length, 0);
    allowAutomaticLoading();
    h.render();
    const resumed = FakeObserver.all.filter((o: any) => o.active);
    assert.equal(resumed.length, 1);
    resumed[0].fire();
    assert.equal(calls, 1);
    assert.equal(pausedWhenCalled, false);
  } finally {
    h.unmount();
    loop.unregister();
  }
});

test("going to the bottom reveals cheap finite remainders and ignores lists inside dialogs", () => {
  const finite = listed(false);
  let dialogLoads = 0;
  const unregister = registerBottomList(() => ({
    element: () => ({ getClientRects: () => [{}], closest: () => ({}) }) as any,
    looping: false,
    loadAll: () => { dialogLoads++; },
  }));
  try {
    prepareForBottom();
    assert.equal(finite.count(), 1);
    assert.equal(dialogLoads, 0);
    assert.equal(isFeedPaused(), true);
  } finally {
    finite.unregister();
    unregister();
  }
});
