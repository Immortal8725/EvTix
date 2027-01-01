"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";

export const CHROME_TOP = 60;
export const CHROME_THRESHOLD = 9;
const END_DISTANCE = 120;
const SHOW_EVENT = "azantix:show-chrome";

/** Pages where navigation and actions must remain available while scrolling. */
const EXCLUDED = [
  /^\/(checkout|pay|orders|refunds|split)(\/|$)/,
  /^\/resale\/[^/]+$/,
  /^\/admin(\/|$)/,
  /^\/(organizer|dashboard|door|checkin|services\/manage|shops\/manage|affiliate|ambassador|vendor)(\/|$)/,
  /^\/(messages|squads)\/[^/]+$/,
  /^\/login$/,
  /^\/(artist\/start|blog\/write|jobs\/(register|profile)|claim|support|account\/(delete|lost-phone|marketing|nearby-alerts|student))(\/|$)/,
  /^\/(rsvp\/[^/]+|stokvels\/new|squads\/join)(\/|$)/,
  /^\/(scanner|embed)(\/|$)/,
];

export function isAutoHideExcluded(path: string): boolean {
  return EXCLUDED.some((pattern) => pattern.test(path));
}

export type ChromeScrollState = { y: number; delta: number; hidden: boolean };

export function nextChromeState(prev: ChromeScrollState, rawY: number, maxY: number, atFiniteEnd = false): ChromeScrollState {
  const y = Math.max(0, Math.min(rawY, Math.max(0, maxY)));
  const change = y - prev.y;
  if (y <= CHROME_TOP || atFiniteEnd) return { y, delta: 0, hidden: false };
  if (change === 0) return { ...prev, y };
  const delta = prev.delta === 0 || Math.sign(prev.delta) === Math.sign(change) ? prev.delta + change : change;
  let hidden = prev.hidden;
  if (delta >= CHROME_THRESHOLD) hidden = true;
  else if (delta <= -8) hidden = false;
  return { y, delta, hidden };
}

export function showChrome() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SHOW_EVENT));
}

const OVERLAYS = [
  "dialog[open]",
  '[role="dialog"][aria-modal="true"]',
  '[role="alertdialog"]',
  '[data-chrome-lock]',
  '[role="search"]',
  '[data-testid="menu-drawer-root"]',
  '[data-chrome] [role="menu"]',
].join(",");

const NON_TYPING = new Set(["button", "checkbox", "radio", "reset", "submit", "range", "color", "file", "image", "hidden"]);

function isVisible(el: Element): boolean {
  return el.getClientRects().length > 0;
}

function overlayOpen(): boolean {
  return Array.from(document.querySelectorAll(OVERLAYS)).some(isVisible);
}

function typingFocused(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "INPUT") return !NON_TYPING.has(((el as HTMLInputElement).type || "text").toLowerCase());
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean((el as HTMLElement).isContentEditable);
}

function tabMovesIntoChrome(backward: boolean): boolean {
  const selector = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]';
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter((el) => {
    if (el.tabIndex < 0 || el.matches(":disabled") || el.closest("[inert], [hidden]")) return false;
    if (el instanceof HTMLInputElement && el.type === "hidden") return false;
    return isVisible(el) && getComputedStyle(el).visibility !== "hidden";
  });
  const ordered = [
    ...candidates.filter((el) => el.tabIndex > 0).sort((a, b) => a.tabIndex - b.tabIndex),
    ...candidates.filter((el) => el.tabIndex === 0),
  ];
  const active = document.activeElement as HTMLElement | null;
  if (!active || active === document.body) {
    const first = backward ? ordered[ordered.length - 1] : ordered[0];
    return Boolean(first?.closest("[data-chrome]"));
  }
  const index = ordered.indexOf(active);
  if (index >= 0) {
    const next = ordered[index + (backward ? -1 : 1)];
    return Boolean(next?.closest("[data-chrome]"));
  }
  const direction = backward ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
  const rest = ordered.filter((el) => Boolean(active.compareDocumentPosition(el) & direction));
  const next = backward ? rest[rest.length - 1] : rest[0];
  return Boolean(next?.closest("[data-chrome]"));
}

/** One instance in the site shell drives every navigation bar together. */
export function useAutoHideChrome(route: string, forced = false): boolean {
  const disabled = isAutoHideExcluded(route);
  const [state, setState] = useState({ route, hidden: false });
  if (state.route !== route) {
    setState({ route, hidden: false });
  }
  const forcedRef = useRef(forced);
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    forcedRef.current = forced;
    syncRef.current?.();
  }, [forced]);

  useEffect(() => {
    if (disabled) return;

    const metrics = () => {
      const root = document.documentElement;
      const maxY = Math.max(0, root.scrollHeight - window.innerHeight);
      const y = Math.max(0, Math.min(window.scrollY || 0, maxY));
      return { maxY, y };
    };
    let scroll: ChromeScrollState = { y: metrics().y, delta: 0, hidden: false };
    let frame: number | null = null;
    let scrolled = false;
    let overlaysChanged = true;
    let overlays = false;
    let keyboard = false;
    let returning = false;
    let wasLocked = false;

    const keyboardInChrome = () => {
      const active = document.activeElement;
      return Boolean(keyboard && active && active.closest("[data-chrome]"));
    };

    const locked = () => {
      if (overlaysChanged) {
        overlays = overlayOpen();
        overlaysChanged = false;
      }
      return forcedRef.current || overlays || typingFocused(document.activeElement) || keyboardInChrome();
    };

    const finiteEnd = (maxY: number, y: number) => {
      if (maxY <= CHROME_TOP || maxY - y > END_DISTANCE) return false;
      const pending = Array.from(document.querySelectorAll('[data-testid="infinite-sentinel"]'));
      return !pending.some((el) => isVisible(el) && el.getAttribute("data-infinite-failed") !== "true" && el.getAttribute("data-infinite-paused") !== "true");
    };

    let published: boolean | null = null;
    let animatingTimer: ReturnType<typeof setTimeout> | 0 = 0;
    const publish = () => {
      const hidden = scroll.hidden;
      if (published !== hidden) {
        published = hidden;
        // will-change only while the bars slide (220 ms transition plus a small margin).
        const bars = Array.from(document.querySelectorAll<HTMLElement>("[data-chrome]"));
        for (const bar of bars) bar.setAttribute?.("data-chrome-animating", "true");
        if (animatingTimer) clearTimeout(animatingTimer);
        animatingTimer = setTimeout(() => {
          animatingTimer = 0;
          for (const bar of Array.from(document.querySelectorAll<HTMLElement>("[data-chrome]"))) bar.removeAttribute?.("data-chrome-animating");
        }, 320);
      }
      setState((prev) => (prev.route === route && prev.hidden === hidden ? prev : { route, hidden }));
    };

    const reset = () => {
      scroll = { y: metrics().y, delta: 0, hidden: false };
    };

    const update = () => {
      frame = null;
      const { y, maxY } = metrics();
      const isLocked = locked();
      if (isLocked || wasLocked) {
        wasLocked = isLocked;
        reset();
      } else if (returning) {
        if (y > scroll.y + CHROME_THRESHOLD) {
          returning = false;
          reset();
        } else {
          reset();
          if (y <= CHROME_TOP) returning = false;
        }
      } else if (scrolled) {
        scroll = nextChromeState(scroll, y, maxY, finiteEnd(maxY, y));
      } else if (y <= CHROME_TOP || finiteEnd(maxY, y)) {
        reset();
      }
      scrolled = false;
      publish();
    };

    const schedule = () => {
      if (frame === null) frame = window.requestAnimationFrame(update);
    };
    const sync = () => {
      overlaysChanged = true;
      schedule();
    };
    syncRef.current = sync;

    const onScroll = () => {
      scrolled = true;
      schedule();
    };
    const onPointerDown = () => {
      keyboard = false;
      schedule();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      keyboard = true;
      if (scroll.hidden && tabMovesIntoChrome(event.shiftKey)) {
        // Reveal before the browser moves focus, otherwise it scrolls the page
        // to bring the off-screen header into view.
        const bars = Array.from(document.querySelectorAll<HTMLElement>("[data-chrome]"));
        for (const bar of bars) {
          bar.style.transition = "none";
          bar.style.transform = "translateY(0)";
        }
        bars[0]?.getBoundingClientRect();
        reset();
        publish();
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            for (const bar of bars) {
              bar.style.removeProperty("transition");
              bar.style.removeProperty("transform");
            }
          });
        });
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Element | null;
      if (target && typeof target.closest === "function" && target.closest("[data-chrome]")) {
        if (scroll.hidden && !scrolled && window.scrollY !== scroll.y) {
          window.scrollTo({ top: scroll.y, behavior: "instant" });
        }
        let focusVisible = false;
        try {
          focusVisible = target.matches(":focus-visible");
        } catch {
          // Fall back to the last interaction mode.
        }
        if (scroll.hidden || keyboard || focusVisible) {
          keyboard = true;
          reset();
          publish();
        }
      }
      if (typingFocused(target)) {
        wasLocked = true;
        reset();
        publish();
      }
      sync();
    };
    const onFocusOut = () => schedule();
    const onShow = () => {
      returning = metrics().y > CHROME_TOP;
      reset();
      publish();
    };
    const onRoute = () => {
      returning = false;
      reset();
      publish();
      sync();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("popstate", onRoute, { passive: true });
    window.addEventListener("pageshow", onRoute, { passive: true });
    window.addEventListener(SHOW_EVENT, onShow);
    window.addEventListener(ROUTE_EVENT, onRoute);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("pointerdown", onPointerDown, { passive: true, capture: true });
    document.addEventListener("keydown", onKeyDown, true);

    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== "undefined") {
      observer = new MutationObserver((records) => {
        let relevant = false;
        let contentChanged = false;
        const selector = OVERLAYS + ',[data-testid="infinite-sentinel"]';
        const matches = (node: Node) => {
          if (node.nodeType !== 1) return false;
          const el = node as Element;
          return el.matches(selector) || el.querySelector(selector) !== null;
        };
        for (const record of records) {
          if (record.type === "attributes") {
            const el = record.target as Element;
            if (el.matches(selector) || el.matches("dialog")) relevant = true;
            if (record.attributeName === "data-infinite-paused") relevant = true;
            continue;
          }
          if (Array.from(record.addedNodes).some(matches) || Array.from(record.removedNodes).some(matches)) relevant = true;
          contentChanged = true;
        }
        if (relevant) {
          sync();
        } else if (contentChanged) {
          const { y, maxY } = metrics();
          if (scroll.hidden && (y <= CHROME_TOP || maxY - y <= END_DISTANCE)) schedule();
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["open", "hidden", "aria-modal", "data-chrome-lock", "data-infinite-paused"],
      });
    }
    schedule();

    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      if (animatingTimer) clearTimeout(animatingTimer);
      observer?.disconnect();
      syncRef.current = null;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("popstate", onRoute);
      window.removeEventListener("pageshow", onRoute);
      window.removeEventListener(SHOW_EVENT, onShow);
      window.removeEventListener(ROUTE_EVENT, onRoute);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [route, disabled]);

  return !disabled && !forced && state.route === route && state.hidden;
}

export const ROUTE_EVENT = "azantix:chrome-route";

export function notifyChromeRoute() {
  window.dispatchEvent(new Event(ROUTE_EVENT));
}

export const ChromeContext = createContext(false);

export function useChromeProps(position: "top" | "bottom" | "bottom-raised" = "top") {
  const hidden = useContext(ChromeContext);
  return {
    "data-chrome": position,
    "data-chrome-hidden": hidden ? "true" : "false",
    "aria-hidden": hidden ? (true as const) : undefined,
  };
}
