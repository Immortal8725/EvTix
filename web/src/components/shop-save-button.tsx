"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bookmark } from "lucide-react";
import { getToken } from "@/lib/api";
import { toggleShopSave, type ShopSaveResult } from "@/lib/shops";

/**
 * Bookmark / Save button for Service & Shop cards and storefronts.
 * Rich Gold (#C5A880) filled bookmark when saved; works in dark and light mode via theme tokens.
 * Signed-out visitors are sent to sign in and brought back afterwards.
 */
export function ShopSaveButton({
  shopId,
  shopName,
  saved,
  saveCount,
  onChange,
  variant = "icon",
  preview = false,
  className = "",
}: {
  shopId: string;
  shopName: string;
  saved: boolean;
  saveCount?: number;
  onChange?: (result: ShopSaveResult) => void;
  /** icon = compact round button on cards; labelled = pill with "Save"/"Saved" text on the storefront. */
  variant?: "icon" | "labelled";
  preview?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [localSaved, setLocalSaved] = useState<boolean | null>(null);
  const isSaved = preview && localSaved !== null ? localSaved : saved;

  async function toggle(e: React.MouseEvent) {
    // Cards are links; keep the tap on the bookmark from opening the storefront.
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    if (preview) {
      const next = !isSaved;
      setLocalSaved(next);
      onChange?.({ shopId, saved: next, saveCount: Math.max(0, (saveCount ?? 0) + (next ? 1 : -1)) });
      return;
    }
    if (!getToken()) {
      const back = typeof window !== "undefined" ? window.location.pathname + window.location.search : "/";
      router.push("/login?next=" + encodeURIComponent(back));
      return;
    }
    setBusy(true);
    try {
      const res = await toggleShopSave(shopId);
      onChange?.(res);
    } catch {
      // Leave the current state as-is; the next tap retries.
    } finally {
      setBusy(false);
    }
  }

  const label = isSaved ? `Remove ${shopName} from Saved` : `Save ${shopName}`;
  const base =
    variant === "labelled"
      ? "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors "
      : "inline-flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors ";
  const tone = isSaved
    ? "border-[#C5A880] bg-[#C5A880]/20 text-[#C5A880]"
    : "border-line bg-[var(--surface)] text-muted hover:border-[#C5A880] hover:text-[#C5A880]";

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={isSaved}
      aria-label={label}
      title={isSaved ? "Saved" : "Save"}
      data-saved={isSaved ? "true" : "false"}
      className={base + tone + " disabled:opacity-60 " + className}
    >
      <Bookmark
        className={(variant === "labelled" ? "size-4 " : "size-[18px] ") + (isSaved ? "fill-[#C5A880] text-[#C5A880]" : "")}
        aria-hidden="true"
      />
      {variant === "labelled" && <span>{isSaved ? "Saved" : "Save"}</span>}
      {variant === "labelled" && typeof saveCount === "number" && saveCount > 0 && (
        <span className="text-xs font-medium text-muted">· {saveCount}</span>
      )}
    </button>
  );
}
