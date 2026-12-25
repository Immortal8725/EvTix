"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { getToken, getUser, SESSION_EVENT } from "@/lib/api";
import { fetchMyProfile } from "@/lib/social";
import { COMPOSER_GALLERY_INPUT_ID } from "@/components/new-post-composer";
import { initialsFor, openPostComposer, signInHref } from "@/lib/post-composer";

/**
 * Home "Position of posting" strip: avatar, a "What's on your mind?" pill and a quick gallery icon,
 * placed right under the top bar and above the stories. Styled in the Azantix identity for dark and light mode.
 */
export function HomePostStrip() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [name, setName] = useState("");

  useEffect(() => {
    let live = true;
    const sync = () => {
      const authed = !!getToken();
      setSignedIn(authed);
      if (!authed) {
        setAvatar(null);
        setName("");
        return;
      }
      setName(getUser()?.name || "");
      fetchMyProfile()
        .then((p) => {
          if (!live) return;
          setAvatar(p.avatarUrl || null);
          setName(p.displayName || p.handle || getUser()?.name || "");
        })
        .catch(() => {});
    };
    sync();
    window.addEventListener(SESSION_EVENT, sync);
    return () => {
      live = false;
      window.removeEventListener(SESSION_EVENT, sync);
    };
  }, []);

  function openComposer() {
    if (!signedIn) {
      router.push(signInHref("/"));
      return;
    }
    openPostComposer({ intent: "write" });
  }

  return (
    <section aria-label="Create a post" className="border-b border-line bg-page" data-testid="home-post-strip">
      <div className="mx-auto flex w-full max-w-xl items-center gap-2.5 px-4 py-3">
        <button
          type="button"
          onClick={() => (signedIn ? router.push("/profile") : router.push(signInHref("/")))}
          aria-label={signedIn ? "Open your profile" : "Sign in"}
          className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/50 bg-gold/15 text-sm font-bold text-[var(--gold-text)]"
        >
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" className="size-full object-cover" />
          ) : (
            initialsFor(signedIn ? name : "Azantix")
          )}
        </button>
        <button
          type="button"
          onClick={openComposer}
          className="flex min-h-10 min-w-0 flex-1 items-center rounded-full border border-line bg-[var(--surface)] px-4 text-left text-[15px] text-muted transition-colors hover:border-gold"
        >
          What&apos;s on your mind?
        </button>
        {signedIn ? (
          <label
            htmlFor={COMPOSER_GALLERY_INPUT_ID}
            role="button"
            tabIndex={0}
            aria-label="Add a photo to a new post"
            onClick={() => openPostComposer({ intent: "gallery" })}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                document.getElementById(COMPOSER_GALLERY_INPUT_ID)?.click();
                openPostComposer({ intent: "gallery" });
              }
            }}
            className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-emerald-500 hover:bg-[var(--surface)]"
          >
            <ImageIcon className="size-6" aria-hidden="true" />
          </label>
        ) : (
          <button
            type="button"
            onClick={() => router.push(signInHref("/"))}
            aria-label="Sign in to add a photo"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-emerald-500 hover:bg-[var(--surface)]"
          >
            <ImageIcon className="size-6" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
