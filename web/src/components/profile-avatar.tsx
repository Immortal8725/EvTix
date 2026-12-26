"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, UserRound } from "lucide-react";
import { getToken, getUser } from "@/lib/api";
import { compressAvatarFile } from "@/lib/social";
import { takePickedFile } from "@/lib/photo-picker";

const PREFIX = "azantix.profile-picture.v1:";
const CHANGED = "azantix:profile-picture";

function pictureKey() {
  const id = getToken() && getUser()?.id;
  return id ? PREFIX + id : null;
}

/** The signed-in user's local fallback picture on this device, or null when none chosen. */
function useProfilePicture() {
  const [state, setState] = useState<{ key: string | null; src: string | null }>({ key: null, src: null });
  useEffect(() => {
    const refresh = () => {
      try {
        const key = pictureKey();
        setState({ key, src: key ? localStorage.getItem(key) : null });
      } catch {
        setState({ key: null, src: null });
      }
    };
    refresh();
    window.addEventListener(CHANGED, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(CHANGED, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return state;
}

/**
 * Profile avatar in the Azantix story-ring style. When signed in, choosing a photo compresses it to 256x256 JPEG,
 * caches locally, and invokes onUploaded so it syncs to the user's server-side profile across devices.
 */
export function ProfileAvatar({
  serverSrc,
  onUploaded,
}: {
  serverSrc?: string | null;
  onUploaded?: (dataUrl: string) => Promise<void> | void;
} = {}) {
  const input = useRef<HTMLInputElement>(null);
  const { key, src: localSrc } = useProfilePicture();
  const [note, setNote] = useState("");
  const [uploading, setUploading] = useState(false);

  const src = serverSrc ?? localSrc;

  async function choose(file?: File) {
    const k = pictureKey();
    if (!file || !k) return;
    setNote("");
    try {
      const dataUrl = await compressAvatarFile(file, 256);
      try {
        localStorage.setItem(k, dataUrl);
        window.dispatchEvent(new Event(CHANGED));
      } catch {
        /* localStorage full; server sync still runs */
      }
      if (onUploaded) {
        setUploading(true);
        await onUploaded(dataUrl);
      }
    } catch (e) {
      setNote((e as Error).message || "Could not use that image.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="shrink-0">
      <div className="relative size-20">
        <span className="flex size-full items-center justify-center rounded-full bg-gold p-0.5">
          <span className="flex size-full items-center justify-center overflow-hidden rounded-full border-2 border-[var(--bg)] bg-input text-muted">
            {src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt="Your profile picture" className="size-full object-cover" />
            ) : (
              <UserRound className="size-9" aria-hidden="true" />
            )}
          </span>
        </span>
        {key && (
          <>
            <button
              type="button"
              disabled={uploading}
              onClick={() => input.current?.click()}
              aria-label={src ? "Change profile picture" : "Add profile picture"}
              className="absolute -bottom-0.5 -right-0.5 flex size-7 items-center justify-center rounded-full border-2 border-[var(--bg)] bg-action text-action-fg shadow-sm hover:opacity-90 disabled:opacity-60"
            >
              <Plus className="size-4 stroke-[2.75]" aria-hidden="true" />
            </button>
            <input
              ref={input}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                void choose(takePickedFile(e.target));
              }}
            />
          </>
        )}
      </div>
      {note && <p role="alert" className="mt-1 max-w-28 text-[11px] text-danger">{note}</p>}
    </div>
  );
}

export function RemoveProfilePicture({
  hasServerPhoto,
  onRemoved,
}: {
  hasServerPhoto?: boolean;
  onRemoved?: () => Promise<void> | void;
} = {}) {
  const { key, src } = useProfilePicture();
  if (!key || (!src && !hasServerPhoto)) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          localStorage.removeItem(key);
          window.dispatchEvent(new Event(CHANGED));
        } catch { /* ignore */ }
        if (onRemoved) await onRemoved();
      }}
      className="mt-2 text-xs text-muted underline hover:text-paper"
    >
      Remove profile picture
    </button>
  );
}
