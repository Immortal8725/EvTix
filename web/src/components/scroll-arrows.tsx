"use client";

import { useContext, useEffect, useState, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp } from "lucide-react";
import { ChromeContext, showChrome } from "@/lib/use-auto-hide-chrome";
import { activeBottomLists, allowAutomaticLoading, resumeFeedOnNextDownwardScroll, isFeedPaused, prepareForBottom, scrollArrowVisibility, setFeedPaused, useFeedPaused, type ArrowVisibility } from "@/lib/scroll-arrows";

const reducedMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
const bottomPosition = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

export function ScrollArrows() {
  const [mounted, setMounted] = useState(false);
  const [visibility, setVisibility] = useState<ArrowVisibility>({ up: false, down: false });
  const [ticketHeight, setTicketHeight] = useState(0);
  const chromeHidden = useContext(ChromeContext);
  const paused = useFeedPaused();
  const current = useRef<ArrowVisibility>({ up: false, down: false });
  const refresh = useRef<(() => void) | null>(null);
  const cancelTrip = useRef<(() => void) | null>(null);
  const upRef = useRef<HTMLButtonElement>(null);
  const downRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    let frame: number | null = null;
    let lastY = window.scrollY;
    let upward = 0;
    let initialUrl = window.location.href;

    const update = () => {
      frame = null;
      const lists = activeBottomLists();
      const next = scrollArrowVisibility(
        current.current,
        window.scrollY,
        window.innerHeight,
        document.documentElement.scrollHeight,
        !isFeedPaused() && lists.some((list) => list.looping),
      );
      if (!next.down && downRef.current && document.activeElement === downRef.current) {
        upRef.current?.focus({ preventScroll: true });
      }
      if (next.up !== current.current.up || next.down !== current.current.down) {
        current.current = next;
        setVisibility(next);
      }
      const ticket = document.querySelector<HTMLElement>('[data-chrome="bottom-raised"]');
      const ticketNext = ticket ? ticket.offsetHeight : 0;
      setTicketHeight((prev) => (prev === ticketNext ? prev : ticketNext));
    };
    const schedule = () => {
      if (frame === null) frame = window.requestAnimationFrame(update);
    };
    refresh.current = schedule;

    const onScroll = () => {
      const y = window.scrollY;
      if (isFeedPaused()) {
        if (y < lastY) upward += lastY - y;
        else if (y > lastY) upward = 0;
        if (upward >= 12) {
          cancelTrip.current?.();
          resumeFeedOnNextDownwardScroll();
          upward = 0;
        }
      } else {
        upward = 0;
        if (y > lastY || y <= 0) allowAutomaticLoading();
      }
      lastY = y;
      schedule();
    };

    const interrupt = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-scroll-arrows]")) return;
      cancelTrip.current?.();
    };

    const checkUrl = () => {
      if (window.location.href !== initialUrl) {
        initialUrl = window.location.href;
        cancelTrip.current?.();
        setFeedPaused(false);
      }
    };

    const mutations = new MutationObserver(() => {
      checkUrl();
      schedule();
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    resize?.observe(document.body);
    const main = document.getElementById("main");
    if (main) resize?.observe(main);

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("popstate", checkUrl);
    window.addEventListener("wheel", interrupt, { passive: true });
    window.addEventListener("touchstart", interrupt, { passive: true });
    window.addEventListener("keydown", interrupt);
    schedule();

    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      cancelTrip.current?.();
      mutations.disconnect();
      resize?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("popstate", checkUrl);
      window.removeEventListener("wheel", interrupt);
      window.removeEventListener("touchstart", interrupt);
      window.removeEventListener("keydown", interrupt);
      refresh.current = null;
      setFeedPaused(false);
    };
  }, []);

  useEffect(() => {
    refresh.current?.();
  }, [paused]);

  const goTop = () => {
    cancelTrip.current?.();
    setFeedPaused(false);
    showChrome();
    window.scrollTo({ top: 0, behavior: reducedMotion() ? "instant" : "smooth" });
    if (document.activeElement === upRef.current || document.activeElement === downRef.current) {
      // Keep keyboard focus out of a control that disappears at the top.
      document.getElementById("main")?.focus({ preventScroll: true });
    }
  };

  const goBottom = () => {
    cancelTrip.current?.();
    const hadLists = activeBottomLists().length > 0;
    if (hadLists) prepareForBottom();

    let first = 0;
    let second = 0;
    let timer: number | null = null;
    let observer: ResizeObserver | null = null;
    let cancelled = false;

    const cleanup = () => {
      cancelled = true;
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
      if (timer !== null) window.clearTimeout(timer);
      observer?.disconnect();
      if (cancelTrip.current === cleanup) cancelTrip.current = null;
    };
    cancelTrip.current = cleanup;

    first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => {
        if (cancelled) return;
        let destination = bottomPosition();
        window.scrollTo({ top: destination, behavior: reducedMotion() ? "instant" : "smooth" });

        // Follow the footer if images or revealed finite items change the page height.
        if (typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(() => {
            if (cancelled) return;
            const next = bottomPosition();
            if (Math.abs(next - destination) < 2) return;
            destination = next;
            window.scrollTo({ top: next, behavior: reducedMotion() ? "instant" : "smooth" });
          });
          const main = document.getElementById("main");
          if (main) observer.observe(main);
        }
        timer = window.setTimeout(cleanup, 2500);
      });
    });
  };

  if (!mounted) return null;
  return createPortal(
    <div
      className="az-scroll-arrows"
      data-scroll-arrows=""
      data-chrome-lowered={chromeHidden ? "true" : "false"}
      data-has-ticket={ticketHeight > 0 ? "true" : "false"}
      style={{ "--az-ticket-height": ticketHeight + "px" } as CSSProperties}
    >
      <div className="az-scroll-arrow-slot" data-lowered={visibility.up && !visibility.down ? "true" : "false"} data-visible={visibility.up ? "true" : "false"} inert={!visibility.up} aria-hidden={visibility.up ? undefined : true}>
        <button ref={upRef} type="button" aria-label="Back to top" title="Back to top" data-testid="back-to-top" className="az-scroll-arrow" onClick={goTop}>
          <span><ArrowUp size={19} aria-hidden="true" /></span>
        </button>
      </div>
      <div className="az-scroll-arrow-slot" data-visible={visibility.down ? "true" : "false"} inert={!visibility.down} aria-hidden={visibility.down ? undefined : true}>
        <button ref={downRef} type="button" aria-label="Go to bottom" title="Go to bottom" data-testid="go-to-bottom" className="az-scroll-arrow" onClick={goBottom}>
          <span><ArrowDown size={19} aria-hidden="true" /></span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
