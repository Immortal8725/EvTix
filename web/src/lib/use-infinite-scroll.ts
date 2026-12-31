"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isAutomaticLoadingBlocked, isFeedPaused, useAutomaticLoadingBlocked } from "./scroll-arrows";

export type InfiniteScrollOptions = {
  hasMore: boolean;
  /** Identifies the rendered batch and its filters; changes when another batch appears. */
  batch: string | number;
  onLoadMore: () => void | Promise<unknown>;
  loading?: boolean;
  disabled?: boolean;
  error?: string | boolean;
};

const subscribe = () => () => {};
const supportedInBrowser = () => typeof window !== "undefined" && typeof window.IntersectionObserver === "function";
const supportedOnServer = () => true;

export function useInfiniteScroll(options: InfiniteScrollOptions) {
  const { hasMore, batch, loading = false, disabled = false, error = false } = options;
  const paused = useAutomaticLoadingBlocked();
  const browserSupport = useSyncExternalStore(subscribe, supportedInBrowser, supportedOnServer);
  const [observerFailed, setObserverFailed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [node, setNode] = useState<HTMLElement | null>(null);
  const latest = useRef(options);
  const gate = useRef({ batch, locked: false, failed: false, token: 0 });

  useEffect(() => {
    latest.current = options;
  });

  // A new rendered batch, or a change of filters, allows the next load.
  useEffect(() => {
    const g = gate.current;
    if (g.batch !== batch) {
      g.batch = batch;
      g.locked = false;
      g.failed = false;
      g.token++;
      setLoadFailed(false);
      setBusy(false);
    }
  }, [batch]);

  const loadMore = useCallback(async () => {
    const o = latest.current;
    const g = gate.current;
    if (!o.hasMore || o.loading || o.disabled || g.locked || isFeedPaused()) return;

    const token = ++g.token;
    g.locked = true;
    g.failed = false;
    setLoadFailed(false);
    try {
      const result = o.onLoadMore();
      if (result && typeof result.then === "function") {
        setBusy(true);
        await result;
      }
    } catch {
      if (g.token === token) {
        g.locked = false;
        g.failed = true;
        setLoadFailed(true);
      }
    } finally {
      if (g.token === token) setBusy(false);
    }
  }, []);

  // Parent-reported errors stop automatic loading and enable a manual retry.
  useEffect(() => {
    if (error) gate.current.locked = false;
  }, [error]);

  const supported = browserSupport && !observerFailed;
  const failed = Boolean(error) || loadFailed;

  useEffect(() => {
    if (!node || !hasMore || loading || disabled || failed || !supported || paused) return;

    let active = true;
    let observer: IntersectionObserver | null = null;
    try {
      observer = new window.IntersectionObserver(
        (entries) => {
          if (!active) return;
          const o = latest.current;
          if (o.error || gate.current.failed || isAutomaticLoadingBlocked()) return;
          if (entries.some((entry) => entry.isIntersecting && entry.target === node)) {
            observer?.disconnect();
            void loadMore();
          }
        },
        { root: null, rootMargin: "600px 0px", threshold: 0 },
      );
      observer.observe(node);
    } catch {
      observer?.disconnect();
      setObserverFailed(true);
    }

    return () => {
      active = false;
      observer?.disconnect();
    };
  }, [node, hasMore, batch, loading, disabled, failed, supported, loadMore, paused]);

  return {
    ref: setNode,
    node,
    supported,
    failed,
    loading: loading || busy,
    hasMore,
    loadMore,
  };
}
