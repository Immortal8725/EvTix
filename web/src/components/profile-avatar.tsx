"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, UserRound } from "lucide-react";
import { getToken, getUser } from "@/lib/api";

const PREFIX = "azantix.profile-picture.v1:";
const CHANGED = "azantix:profile-picture";
const SIZE = 256;

function pictureKey() {
  const id = getToken() && getUser()?.id;
  return id ? PREFIX + id : null;
}

/** The signed-in user's own picture on this device, or null when signed out or none chosen. */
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
 * Profile avatar in the home story-ring style. A signed-in user can add a picture with the plus badge.
 * The picture is kept on this device only, per user: buyer accounts have no server photo field yet.
 */
export function ProfileAvatar() {
  const input = useRef<HTMLInputElement>(null);
  const { key, src } = useProfilePicture();
  const [note, setNote] = useState("");

  async function choose(file?: File) {
    const k = pictureKey();
    if (!file || !k) return;
    if (!file.type.startsWith("image/")) return setNote("Choose an image file.");
    try {
      const bitmap = await createImageBitmap(file);
      const side = Math.min(bitmap.width, bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = SIZE;
      canvas.height = SIZE;
      canvas.getContext("2d")?.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
      localStorage.setItem(k, canvas.toDataURL("image/jpeg", 0.85));
      window.dispatchEvent(new Event(CHANGED));
      setNote("");
    } catch {
      setNote("That picture could not be saved on this device.");
    }
  }

  return (
    <div className="relative size-24 shrink-0">
      <span className="flex size-full items-center justify-center rounded-full bg-gold p-0.5">
        <span className="flex size-full items-center justify-center overflow-hidden rounded-full border-2 border-[var(--bg)] bg-input text-paper">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {src ? <img src={src} alt="Your profile picture" className="size-full object-cover" /> : <UserRound className="size-10" aria-hidden="true" />}
        </span>
      </span>
      {key && (
        <>
          <button type="button" onClick={() => input.current?.click()} aria-label={src ? "Change profile picture" : "Add profile picture"}
            className="absolute bottom-0 right-0 flex size-7 items-center justify-center rounded-full border-2 border-[var(--bg)] bg-gold text-ink hover:opacity-90">
            <Plus className="size-4" aria-hidden="true" />
          </button>
          <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true"
            onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
        </>
      )}
      {note && <p role="status" className="absolute left-0 top-full mt-1 w-44 text-[11px] text-danger">{note}</p>}
    </div>
  );
}

/** Small "Remove picture" link, shown only when the signed-in user has chosen a picture on this device. */
export function RemoveProfilePicture() {
  const { key, src } = useProfilePicture();
  if (!key || !src) return null;
  return (
    <button type="button" className="mt-2 text-xs text-muted underline hover:text-gold" onClick={() => {
      try {
        localStorage.removeItem(key);
        window.dispatchEvent(new Event(CHANGED));
      } catch { /* storage blocked */ }
    }}>Remove picture</button>
  );
}
