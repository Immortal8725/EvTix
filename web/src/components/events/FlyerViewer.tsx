"use client";

import Image from "next/image";
import { useId, useRef, useState } from "react";

export function FlyerFrame({ title, flyerUrl }: { title: string; flyerUrl: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!flyerUrl);
  if (failed) {
    return <p className="grid h-full place-items-center text-sm text-muted">Flyer unavailable</p>;
  }
  const optimized = canOptimize(flyerUrl);
  return (
    <>
      {!loaded && <span className="absolute inset-0 animate-pulse bg-input" aria-hidden="true" />}
      {optimized ? (
        <>
          <Image src={flyerUrl} alt="" fill sizes="430px" className="scale-110 object-cover opacity-40 blur-md" aria-hidden="true" />
          <span className="absolute inset-0 bg-page/45" aria-hidden="true" />
          <Image src={flyerUrl} alt={`${title} flyer`} fill sizes="430px" loading="lazy" className="object-contain" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
        </>
      ) : (
        <>
          <img src={flyerUrl} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-md" aria-hidden="true" />
          <span className="absolute inset-0 bg-page/45" aria-hidden="true" />
          <img src={flyerUrl} alt={`${title} flyer`} className="absolute inset-0 h-full w-full object-contain" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
        </>
      )}
    </>
  );
}

function canOptimize(url: string) {
  if (url.startsWith("/")) return true;
  try {
    const host = new URL(url).hostname;
    return host === "images.unsplash.com" || host.endsWith(".supabase.co") || host === "flyers.example.com";
  } catch {
    return false;
  }
}

export function FlyerViewer({ title, flyerUrl }: { title: string; flyerUrl: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const labelId = useId();
  const [failed, setFailed] = useState(false);

  function open() {
    dialogRef.current?.showModal();
    closeRef.current?.focus();
  }

  function close() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label={`Open flyer for ${title}`}
        className="absolute right-3 top-3 inline-flex size-11 items-center justify-center rounded-full bg-page/70 text-paper"
      >
        <ExpandIcon />
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={labelId}
        onClick={(event) => {
          if (event.target === dialogRef.current) close();
        }}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-page/95 p-0 text-paper backdrop:bg-page/80"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <p id={labelId} className="min-w-0 truncate text-sm font-semibold">
              {title}
            </p>
            <button ref={closeRef} type="button" onClick={close} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold">
              Close
            </button>
          </div>
          <div className="relative min-h-0 flex-1">
            {failed || !flyerUrl ? (
              <p className="grid h-full place-items-center text-sm text-muted">Flyer unavailable</p>
            ) : canOptimize(flyerUrl) ? (
              <Image src={flyerUrl} alt={`${title} flyer`} fill sizes="100vw" className="object-contain" onError={() => setFailed(true)} />
            ) : (
              <img src={flyerUrl} alt={`${title} flyer`} className="h-full w-full object-contain" onError={() => setFailed(true)} />
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

function ExpandIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
