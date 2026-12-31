"use client";

import { useSyncExternalStore } from "react";

export const CHEAP_REMAINING_ITEMS = 120;

export type ArrowVisibility = { up: boolean; down: boolean };

export function scrollArrowVisibility(
  previous: ArrowVisibility,
  y: number,
  viewportHeight: number,
  scrollHeight: number,
  hasPendingContent = false,
): ArrowVisibility {
  const threshold = Math.max(120, viewportHeight * 0.75);
  const show = y > 0 && (previous.up ? y > 80 : y >= threshold);
  if (!show) return { up: false, down: false };
  const atBottom = scrollHeight - viewportHeight - y <= 4;
  return { up: true, down: !(atBottom && !hasPendingContent) };
}

export type BottomList = {
  element: () => HTMLElement | null;
  looping: boolean;
  loadAll?: () => void;
};

let paused = false;
let deferAutomaticLoading = false;
const listeners = new Set<() => void>();
const lists = new Set<() => BottomList>();

export function isFeedPaused() {
  return paused;
}

function notify() {
  for (const listener of listeners) listener();
}

export function setFeedPaused(next: boolean) {
  if (paused === next && (next || !deferAutomaticLoading)) return;
  paused = next;
  deferAutomaticLoading = false;
  notify();
}

/** Enable looping again, but append only when the visitor next scrolls down. */
export function resumeFeedOnNextDownwardScroll() {
  if (!paused) return;
  paused = false;
  deferAutomaticLoading = true;
  notify();
}

export function allowAutomaticLoading() {
  if (!deferAutomaticLoading) return;
  deferAutomaticLoading = false;
  notify();
}

export function isAutomaticLoadingBlocked() {
  return paused || deferAutomaticLoading;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFeedPaused() {
  return useSyncExternalStore(subscribe, isFeedPaused, () => false);
}

export function useAutomaticLoadingBlocked() {
  return useSyncExternalStore(subscribe, isAutomaticLoadingBlocked, () => false);
}

export function registerBottomList(list: () => BottomList) {
  lists.add(list);
  return () => {
    lists.delete(list);
  };
}

export function activeBottomLists(): BottomList[] {
  const result: BottomList[] = [];
  for (const get of lists) {
    const list = get();
    const el = list.element();
    if (!el || !el.getClientRects().length || el.closest('dialog, [role="dialog"], [data-chrome-lock]')) continue;
    result.push(list);
  }
  return result;
}

/** Freeze the current feed for a trip to the footer, revealing cheap finite remainders first. */
export function prepareForBottom() {
  const current = activeBottomLists();
  setFeedPaused(true);
  for (const list of current) {
    if (!list.looping) list.loadAll?.();
  }
}
