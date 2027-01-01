"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  CalendarDays,
  Camera,
  Globe,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Palette,
  Search,
  Smile,
  Tag,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api, getToken, getUser, SESSION_EVENT, uploadWithProgress } from "@/lib/api";
import { uploadPostVideoShared } from "@/lib/video-upload";
import { startBackgroundVideoPost } from "@/lib/background-video-post";
import { AudienceSheet, AudienceIcon } from "@/components/audience-sheet";
import { audienceLabel, getAudienceSettings, saveDefaultAudience, type AudienceChoice } from "@/lib/post-audience";
import { fetchMyProfile, searchPeople, type SocialProfile } from "@/lib/social";
import { emitPostCreated } from "@/lib/profile-grid";
import {
  availablePostAsOptions,
  createSocialPost,
  fetchMyShops,
  type PostAsRole,
  type ShopSummary,
} from "@/lib/shops";
import {
  CAMERA_INPUT_ATTRS,
  GALLERY_INPUT_ATTRS,
  PHOTO_UPLOAD_PATH,
  photoFileProblem,
  preparePhoto,
  takePickedFile,
} from "@/lib/photo-picker";
import { FilePickLabel } from "@/components/photo-picker";
import {
  MAX_TAGGED_PEOPLE,
  OPEN_COMPOSER_EVENT,
  POST_BACKGROUNDS,
  POST_FEELINGS,
  POST_MAX_CHARS,
  SA_CITIES,
  addTaggedHandle,
  backgroundOption,
  canPublishPost,
  feelingEmoji,
  initialsFor,
  signInHref,
  type BackgroundStyle,
  type OpenComposerDetail,
} from "@/lib/post-composer";
import {
  VIDEO_ACCEPT,
  VIDEO_MAX_SECONDS,
  VIDEO_UPLOAD_PATH,
  videoDurationProblem,
  videoFileProblem,
  videoSecondsForUpload,
} from "@/lib/event-engagement";

type LinkedEvent = { id: string; slug: string; title: string; city?: string | null; venueName?: string | null };
type Panel = "location" | "feeling" | "tag" | "event" | "background" | null;

export const COMPOSER_GALLERY_INPUT_ID = "az-composer-gallery-input";

/** A photo picked from the Home strip before the composer has mounted; the composer collects it on mount. */
let pendingComposerFile: File | null = null;

/**
 * Mounted once in the app shell. Listens for azantix:open-composer so the Home strip,
 * the + Create sheet and the /posts trigger all open the same full-screen New post composer.
 */
export function NewPostComposerHost() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [intent, setIntent] = useState<OpenComposerDetail["intent"]>("write");
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const sync = () => setSignedIn(!!getToken());
    sync();
    window.addEventListener(SESSION_EVENT, sync);
    return () => window.removeEventListener(SESSION_EVENT, sync);
  }, []);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<OpenComposerDetail>).detail || {};
      if (!getToken()) {
        router.push(signInHref(pathname || "/"));
        return;
      }
      setIntent(detail.intent || "write");
      setOpen(true);
    };
    window.addEventListener(OPEN_COMPOSER_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_COMPOSER_EVENT, onOpen);
  }, [router, pathname]);

  return (
    <>
      {/* Kept in the DOM so the Home gallery icon can open the picker inside the tap gesture (mobile browsers require this). */}
      <input
        id={COMPOSER_GALLERY_INPUT_ID}
        {...GALLERY_INPUT_ATTRS}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="composer-host-gallery-input"
        onChange={(e) => {
          const file = takePickedFile(e.currentTarget);
          if (!file) return;
          if (!getToken()) {
            router.push(signInHref(pathname || "/"));
            return;
          }
          setIntent("write");
          setOpen(true);
          pendingComposerFile = file;
          window.dispatchEvent(new CustomEvent("azantix:composer-file", { detail: file }));
        }}
      />
      {open && signedIn && <NewPostComposer intent={intent} onClose={() => setOpen(false)} />}
    </>
  );
}

export function NewPostComposer({
  intent = "write",
  onClose,
}: {
  intent?: OpenComposerDetail["intent"];
  onClose: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const uid = useId();
  const galleryId = uid + "-gallery";
  const cameraId = uid + "-camera";
  const photoStatusRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [myShops, setMyShops] = useState<ShopSummary[]>([]);
  const [canOrganizer, setCanOrganizer] = useState(false);
  const [postAs, setPostAs] = useState<PostAsRole>("PERSONAL");
  const [selectedShopId, setSelectedShopId] = useState("");

  useEffect(() => {
    if (!signedIn) return;
    getAudienceSettings().then((s) => {
      const a = s.defaultAudience || "PUBLIC";
      setAudienceChoice({ audience: a, userIds: (s.defaultAudienceUserIds || []).map(String) });
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [caption, setCaption] = useState("");
  const [audienceChoice, setAudienceChoice] = useState<AudienceChoice>({ audience: "PUBLIC", userIds: [] });
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [photoProgress, setPhotoProgress] = useState<number | null>(null);
  const [photoPreparing, setPhotoPreparing] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [city, setCity] = useState("");
  const [feeling, setFeeling] = useState<string | null>(null);
  const [tagged, setTagged] = useState<string[]>([]);
  const [background, setBackground] = useState<BackgroundStyle | null>(null);
  const [event, setEvent] = useState<LinkedEvent | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");

  const [tagQuery, setTagQuery] = useState("");
  const [people, setPeople] = useState<SocialProfile[]>([]);
  const [eventQuery, setEventQuery] = useState("");
  const [events, setEvents] = useState<LinkedEvent[]>([]);
  const [searching, setSearching] = useState(false);

  const videoRef = useRef<HTMLInputElement>(null);
  const videoFileRef = useRef<File | null>(null);
  const videoSecondsRef = useRef<number | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoDurationSec, setVideoDurationSec] = useState<number | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [videoPoster, setVideoPoster] = useState<string | null>(null);
  const [videoError, setVideoError] = useState("");

  const photoBusy = photoProgress !== null;
  const videoBusy = videoProgress !== null;
  const signedIn = !!getToken();
  // A video that is still uploading can be posted straight away: it finishes in the background.
  const videoPending = videoBusy && !!videoPreview && !!videoFileRef.current;
  const ready = canPublishPost({ caption, imageUrl: imageUrl || videoUrl || (videoPending ? "pending-video" : ""), photoBusy: photoBusy || (videoBusy && !videoPending), signedIn });
  const bg = !imageUrl && !localPreview ? backgroundOption(background) : null;

  useEffect(() => {
    const u = getUser();
    const role = (u?.role || "").toLowerCase();
    setCanOrganizer(role === "organizer" || role === "admin");
    fetchMyProfile().then(setProfile).catch(() => setProfile(null));
    fetchMyShops()
      .then((r) => {
        const list = r.shops || [];
        setMyShops(list);
        if (list.length > 0) setSelectedShopId(list[0].id);
      })
      .catch(() => setMyShops([]));
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !publishing) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, publishing]);

  const uploadFile = useCallback(async (file: File) => {
    setPhotoError("");
    const problem = photoFileProblem(file);
    if (problem) {
      setPhotoError(problem);
      window.setTimeout(() => photoStatusRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
      return;
    }
    removeVideo();
    let objectUrl: string | null = null;
    try {
      objectUrl = URL.createObjectURL(file);
    } catch {
      objectUrl = null;
    }
    setLocalPreview(objectUrl);
    setPhotoPreparing(true);
    setPhotoProgress(0);
    setBackground(null);
    window.setTimeout(() => photoStatusRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
    try {
      const readyPhoto = await preparePhoto(file);
      setPhotoPreparing(false);
      const r = await uploadWithProgress<{ url: string }>(PHOTO_UPLOAD_PATH, readyPhoto.blob, readyPhoto.name, setPhotoProgress);
      if (!r?.url) throw new Error("The photo uploaded but no link came back. Please try again.");
      setImageUrl(r.url);
    } catch (e) {
      const msg = (e as Error).message || "Upload failed. Please try again.";
      setPhotoError(msg.includes("Posters") ? msg.replace(/Posters/g, "Photos") : msg);
      window.setTimeout(() => photoStatusRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
    } finally {
      setPhotoPreparing(false);
      setPhotoProgress(null);
    }
  }, []);

  // Files chosen from the Home strip gallery icon arrive through this event.
  useEffect(() => {
    const onFile = (e: Event) => {
      const file = (e as CustomEvent<File>).detail;
      if (file) void uploadFile(file);
    };
    window.addEventListener("azantix:composer-file", onFile);
    if (pendingComposerFile) {
      const file = pendingComposerFile;
      pendingComposerFile = null;
      void uploadFile(file);
    }
    return () => window.removeEventListener("azantix:composer-file", onFile);
  }, [uploadFile]);

  useEffect(() => {
    if (intent !== "gallery") {
      const t = window.setTimeout(() => textRef.current?.focus({ preventScroll: true }), 60);
      return () => window.clearTimeout(t);
    }
  }, [intent]);

  useEffect(() => {
    if (panel !== "tag") return;
    let live = true;
    setSearching(true);
    const t = window.setTimeout(() => {
      searchPeople(tagQuery, 12)
        .then((r) => {
          if (live) setPeople((r.people || []).filter((p) => !p.isSelf));
        })
        .catch(() => {
          if (live) setPeople([]);
        })
        .finally(() => {
          if (live) setSearching(false);
        });
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [panel, tagQuery]);

  useEffect(() => {
    if (panel !== "event") return;
    let live = true;
    setSearching(true);
    const t = window.setTimeout(() => {
      api<{ events: LinkedEvent[] }>("/api/v1/events" + (eventQuery.trim() ? "?q=" + encodeURIComponent(eventQuery.trim()) : ""))
        .then((r) => {
          if (live) setEvents((r.events || []).slice(0, 20));
        })
        .catch(() => {
          if (live) setEvents([]);
        })
        .finally(() => {
          if (live) setSearching(false);
        });
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [panel, eventQuery]);

  function autoGrow(el: HTMLTextAreaElement | null) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.max(el.scrollHeight, 120) + "px";
  }

  /** Reads the length of a picked video on the device before uploading. */
  function readVideoSeconds(url: string): Promise<number | null> {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      const done = (n: number | null) => {
        v.removeAttribute("src");
        resolve(n);
      };
      v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null);
      v.onerror = () => done(null);
      window.setTimeout(() => done(null), 8000);
      v.src = url;
    });
  }

  /** Grabs a frame for the preview poster. Returns null when the browser cannot decode the video (e.g. HEVC on some devices). */
  function capturePoster(url: string): Promise<string | null> {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      let finished = false;
      const done = (poster: string | null) => {
        if (finished) return;
        finished = true;
        v.removeAttribute("src");
        resolve(poster);
      };
      const draw = () => {
        try {
          if (!v.videoWidth || !v.videoHeight) return done(null);
          const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(v.videoWidth * scale);
          canvas.height = Math.round(v.videoHeight * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) return done(null);
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          done(canvas.toDataURL("image/jpeg", 0.72));
        } catch {
          done(null);
        }
      };
      v.onloadeddata = () => {
        const target = Math.min(1, (Number.isFinite(v.duration) ? v.duration : 2) / 4);
        if (target > 0.05) {
          v.onseeked = draw;
          try {
            v.currentTime = target;
          } catch {
            draw();
          }
        } else draw();
      };
      v.onerror = () => done(null);
      window.setTimeout(() => done(null), 6000);
      v.src = url;
    });
  }

  async function uploadVideo(file: File) {
    setVideoError("");
    setPhotoError("");
    const problem = videoFileProblem(file);
    if (problem) {
      setVideoError(problem);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const seconds = await readVideoSeconds(objectUrl);
    const posterPromise = capturePoster(objectUrl);
    const durationProblem = videoDurationProblem(seconds);
    if (durationProblem) {
      URL.revokeObjectURL(objectUrl);
      setVideoError(durationProblem);
      return;
    }
    if (localPreview) URL.revokeObjectURL(localPreview);
    setLocalPreview(null);
    setImageUrl("");
    if (videoPreview) URL.revokeObjectURL(videoPreview);
    setVideoPreview(objectUrl);
    setVideoUrl("");
    setVideoDurationSec(null);
    setBackground(null);
    setVideoProgress(0);
    setVideoPoster(null);
    void posterPromise.then((poster) => setVideoPoster(poster));
    try {
      const claimed = videoSecondsForUpload(seconds);
      const path = VIDEO_UPLOAD_PATH + (claimed ? "?durationSeconds=" + claimed : "");
      void path;
      videoFileRef.current = file;
      videoSecondsRef.current = claimed;
      const r = await uploadPostVideoShared(file, claimed, setVideoProgress);
      if (!r?.url) throw new Error("The video uploaded but no link came back. Please try again.");
      setVideoUrl(r.url);
      setVideoDurationSec(typeof r.durationSec === "number" ? r.durationSec : claimed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not upload that video.";
      setVideoError(/could not be stored/i.test(msg) ? "The video could not be saved right now. Please try again in a moment." : msg);
      setVideoPreview(null);
      URL.revokeObjectURL(objectUrl);
    } finally {
      setVideoProgress(null);
    }
  }

  function removeVideo() {
    if (videoPreview) URL.revokeObjectURL(videoPreview);
    setVideoPreview(null);
    setVideoPoster(null);
    videoFileRef.current = null;
    setVideoUrl("");
    setVideoDurationSec(null);
    setVideoError("");
  }

  function removePhoto() {
    setImageUrl("");
    setLocalPreview(null);
    setPhotoError("");
  }

  async function publish() {
    if (!ready || publishing) return;
    if (videoPending && videoFileRef.current && videoPreview) {
      const me = getUser();
      startBackgroundVideoPost({
        file: videoFileRef.current,
        durationSeconds: videoSecondsRef.current,
        previewUrl: videoPreview,
        poster: videoPoster,
        caption: caption.trim(),
        authorName: me?.name || [me?.firstName, me?.lastName].filter(Boolean).join(" ") || "You",
        authorAvatarUrl: null,
        payload: {
          postAs,
          shopId: postAs === "SHOP" ? selectedShopId || myShops[0]?.id || null : null,
          caption: caption.trim(),
          imageUrl: null,
          city: city.trim(),
          feeling,
          taggedHandles: tagged,
          backgroundStyle: null,
          eventId: event?.id || null,
          audience: audienceChoice.audience,
          audienceUserIds: audienceChoice.userIds,
        },
      });
      toast.success("Posting your video in the background…");
      onClose();
      const here = pathname === "/" || pathname === "/posts" || pathname === "/profile" || pathname.startsWith("/u/");
      if (!here) router.push("/posts");
      return;
    }
    setPublishing(true);
    setError("");
    try {
      const created = await createSocialPost({
        postAs,
        shopId: postAs === "SHOP" ? selectedShopId || myShops[0]?.id || null : null,
        caption: caption.trim(),
        imageUrl: imageUrl || null,
        videoUrl: videoUrl || null,
        videoDurationSec: videoUrl ? videoDurationSec : null,
        city: city.trim(),
        feeling,
        taggedHandles: tagged,
        backgroundStyle: imageUrl ? null : background,
        eventId: event?.id || null,
        audience: audienceChoice.audience,
        audienceUserIds: audienceChoice.userIds,
      });
      emitPostCreated(created);
      toast.success("Post published!");
      onClose();
      const onFeedOrProfile =
        pathname === "/" || pathname === "/posts" || pathname === "/profile" || pathname.startsWith("/u/");
      if (!onFeedOrProfile) router.push("/posts");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish your post.");
    } finally {
      setPublishing(false);
    }
  }

  const user = getUser();
  const displayName = profile?.displayName || user?.name || "You";
  const handle = profile?.handle || null;
  const avatar = profile?.avatarUrl || null;
  const postAsOptions = availablePostAsOptions(
    { canPostPersonal: true, canPostAsShop: myShops.length > 0, canPostAsOrganizer: canOrganizer },
    myShops,
  );

  const chip =
    "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors";
  const chipIdle = " border-line bg-[var(--surface)] text-paper hover:border-gold";
  const chipActive = " border-gold bg-gold/15 text-[var(--gold-text)]";

  function togglePanel(next: Panel) {
    setPanel((p) => (p === next ? null : next));
  }

  const trayItem =
    "flex h-[74px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-[var(--surface)] text-xs font-medium text-paper transition-colors hover:border-gold disabled:opacity-50";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-post-title"
      className="fixed inset-0 z-[70] flex flex-col bg-page text-paper"
      data-testid="new-post-composer"
    >
      {/* Top bar */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-2">
        <button
          type="button"
          onClick={onClose}
          disabled={publishing}
          aria-label="Close new post"
          className="inline-flex size-11 items-center justify-center rounded-full text-paper hover:bg-[var(--surface)]"
        >
          <X className="size-6" aria-hidden="true" />
        </button>
        <h2 id="new-post-title" className="text-lg font-semibold text-paper">
          New post
        </h2>
        <button
          type="button"
          onClick={() => void publish()}
          disabled={!ready || publishing}
          className={
            "mr-1 inline-flex min-h-9 min-w-[64px] items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors " +
            (ready || publishing ? "bg-action text-action-fg hover:bg-action-hover" : "bg-[var(--surface)] text-muted")
          }
        >
          {publishing && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {publishing ? "Posting…" : "Post"}
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {/* Author row */}
        <div className="flex items-center gap-3 px-4 pt-4">
          <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/50 bg-gold/15 text-sm font-bold text-[var(--gold-text)]">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" className="size-full object-cover" />
            ) : (
              initialsFor(displayName)
            )}
          </span>
          <div className="min-w-0">
            <p className="text-[15px] leading-snug text-paper">
              <span className="font-semibold">{displayName}</span>
              {feeling && (
                <span className="text-paper/85">
                  {" "}
                  — feeling {feelingEmoji(feeling)} {feeling}
                </span>
              )}
              {city.trim() && <span className="text-paper/85"> in {city.trim()}</span>}
            </p>
            <p className="truncate text-xs text-muted">
              {handle ? "@" + handle : ""}
              {tagged.length > 0 && (
                <span>
                  {handle ? " · " : ""}with {tagged.map((t) => "@" + t).join(", ")}
                </span>
              )}
              {event && (
                <span>
                  {handle || tagged.length > 0 ? " · " : ""}
                  {event.title}
                </span>
              )}
            </p>
            <button
              type="button"
              onClick={() => setAudienceOpen(true)}
              data-testid="composer-audience-chip"
              className="mt-1.5 inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-2.5 text-xs font-semibold text-paper"
            >
              <AudienceIcon audience={audienceChoice.audience} className="size-3.5" />
              {audienceLabel(audienceChoice.audience)}
            </button>
          </div>
        </div>

        {postAsOptions.length > 1 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 px-4" role="radiogroup" aria-label="Post as">
            <span className="text-xs font-semibold text-muted">Post as</span>
            {postAsOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={postAs === opt.value}
                onClick={() => setPostAs(opt.value)}
                className={
                  "inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-semibold " +
                  (postAs === opt.value ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper")
                }
              >
                {opt.label}
              </button>
            ))}
            {postAs === "SHOP" && myShops.length > 1 && (
              <select
                value={selectedShopId}
                onChange={(e) => setSelectedShopId(e.target.value)}
                aria-label="Choose shop to post as"
                className="min-h-8 rounded-full border border-line bg-input px-3 text-xs font-semibold text-paper"
              >
                {myShops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {/* Chips */}
        <div className="mt-3 flex flex-wrap gap-1.5 px-4 pb-1" role="toolbar" aria-label="Post options">
          <button type="button" onClick={() => togglePanel("location")} aria-expanded={panel === "location"} className={chip + (city || panel === "location" ? chipActive : chipIdle)}>
            <MapPin className="size-3.5" aria-hidden="true" />
            {city.trim() || "Location"}
          </button>
          <button type="button" onClick={() => togglePanel("feeling")} aria-expanded={panel === "feeling"} className={chip + (feeling || panel === "feeling" ? chipActive : chipIdle)}>
            <Smile className="size-3.5" aria-hidden="true" />
            {feeling ? feelingEmoji(feeling) + " " + feeling : "Feeling/activity"}
          </button>
          <button type="button" onClick={() => togglePanel("tag")} aria-expanded={panel === "tag"} className={chip + (tagged.length || panel === "tag" ? chipActive : chipIdle)}>
            <Tag className="size-3.5" aria-hidden="true" />
            {tagged.length ? "Tagged " + tagged.length : "Tag people"}
          </button>
          <button type="button" onClick={() => togglePanel("event")} aria-expanded={panel === "event"} className={chip + (event || panel === "event" ? chipActive : chipIdle)}>
            <CalendarDays className="size-3.5" aria-hidden="true" />
            <span className="max-w-[140px] truncate">{event ? event.title : "Event"}</span>
          </button>
        </div>

        {/* Inline panels */}
        {panel === "location" && (
          <div className="mx-4 mt-3 rounded-2xl border border-line bg-[var(--card-bg)] p-3" data-testid="composer-location-panel">
            <label htmlFor="composer-city" className="text-xs font-semibold text-muted">
              Where are you?
            </label>
            <input
              id="composer-city"
              value={city}
              maxLength={80}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City or place (e.g. Pretoria)"
              className="mt-1.5 min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper placeholder:text-muted"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SA_CITIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCity(c);
                    setPanel(null);
                  }}
                  className={
                    "inline-flex min-h-8 items-center rounded-full border px-3 text-xs font-semibold " +
                    (city === c ? "border-gold bg-gold text-ink" : "border-line bg-[var(--surface)] text-paper")
                  }
                >
                  {c}
                </button>
              ))}
              {city && (
                <button type="button" onClick={() => setCity("")} className="inline-flex min-h-8 items-center rounded-full px-3 text-xs font-semibold text-muted underline">
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {panel === "feeling" && (
          <div className="mx-4 mt-3 rounded-2xl border border-line bg-[var(--card-bg)] p-3" data-testid="composer-feeling-panel">
            <p className="text-xs font-semibold text-muted">How are you feeling?</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {POST_FEELINGS.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  onClick={() => {
                    setFeeling((cur) => (cur === f.label ? null : f.label));
                    setPanel(null);
                  }}
                  aria-pressed={feeling === f.label}
                  className={
                    "flex min-h-10 items-center gap-2 rounded-xl border px-3 text-left text-sm " +
                    (feeling === f.label ? "border-gold bg-gold/15 text-[var(--gold-text)]" : "border-line bg-[var(--surface)] text-paper")
                  }
                >
                  <span aria-hidden="true">{f.emoji}</span>
                  {f.label}
                </button>
              ))}
            </div>
            {feeling && (
              <button type="button" onClick={() => setFeeling(null)} className="mt-2 text-xs font-semibold text-muted underline">
                Remove feeling
              </button>
            )}
          </div>
        )}

        {panel === "tag" && (
          <div className="mx-4 mt-3 rounded-2xl border border-line bg-[var(--card-bg)] p-3" data-testid="composer-tag-panel">
            <label htmlFor="composer-tag-search" className="text-xs font-semibold text-muted">
              Tag people ({tagged.length}/{MAX_TAGGED_PEOPLE})
            </label>
            {tagged.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tagged.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTagged((cur) => cur.filter((x) => x !== t))}
                    aria-label={"Remove tag @" + t}
                    className="inline-flex min-h-8 items-center gap-1 rounded-full border border-gold bg-gold/15 px-3 text-xs font-semibold text-[var(--gold-text)]"
                  >
                    @{t}
                    <X className="size-3" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-line bg-input px-3">
              <Search className="size-4 text-muted" aria-hidden="true" />
              <input
                id="composer-tag-search"
                value={tagQuery}
                onChange={(e) => setTagQuery(e.target.value)}
                placeholder="Search by name or @handle"
                className="min-h-10 w-full bg-transparent text-sm text-paper placeholder:text-muted outline-none"
              />
            </div>
            <ul className="mt-2 max-h-52 overflow-y-auto">
              {searching && <li className="px-1 py-2 text-xs text-muted">Searching…</li>}
              {!searching && people.length === 0 && <li className="px-1 py-2 text-xs text-muted">No people found.</li>}
              {people.map((p) => {
                const isTagged = tagged.includes(p.handle.toLowerCase());
                return (
                  <li key={p.userId}>
                    <button
                      type="button"
                      disabled={!isTagged && tagged.length >= MAX_TAGGED_PEOPLE}
                      onClick={() =>
                        setTagged((cur) => (isTagged ? cur.filter((x) => x !== p.handle.toLowerCase()) : addTaggedHandle(cur, p.handle)))
                      }
                      className="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-2 text-left hover:bg-[var(--surface)] disabled:opacity-50"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gold/15 text-xs font-bold text-[var(--gold-text)]">
                        {p.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.avatarUrl} alt="" className="size-full object-cover" />
                        ) : (
                          initialsFor(p.displayName || p.handle)
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-paper">{p.displayName || p.handle}</span>
                        <span className="block truncate text-xs text-muted">@{p.handle}</span>
                      </span>
                      <span className="text-xs font-semibold text-[var(--gold-text)]">{isTagged ? "Tagged" : "Tag"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {panel === "event" && (
          <div className="mx-4 mt-3 rounded-2xl border border-line bg-[var(--card-bg)] p-3" data-testid="composer-event-panel">
            <label htmlFor="composer-event-search" className="text-xs font-semibold text-muted">
              Link an Azantix event
            </label>
            {event && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-gold/50 bg-gold/10 px-3 py-2">
                <span className="truncate text-sm font-semibold text-paper">{event.title}</span>
                <button type="button" onClick={() => setEvent(null)} className="text-xs font-semibold text-[var(--gold-text)] underline">
                  Remove
                </button>
              </div>
            )}
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-line bg-input px-3">
              <Search className="size-4 text-muted" aria-hidden="true" />
              <input
                id="composer-event-search"
                value={eventQuery}
                onChange={(e) => setEventQuery(e.target.value)}
                placeholder="Search events"
                className="min-h-10 w-full bg-transparent text-sm text-paper placeholder:text-muted outline-none"
              />
            </div>
            <ul className="mt-2 max-h-52 overflow-y-auto">
              {searching && <li className="px-1 py-2 text-xs text-muted">Loading events…</li>}
              {!searching && events.length === 0 && <li className="px-1 py-2 text-xs text-muted">No events found.</li>}
              {events.map((ev) => (
                <li key={ev.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setEvent(ev);
                      setPanel(null);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-2 text-left hover:bg-[var(--surface)]"
                  >
                    <CalendarDays className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-paper">{ev.title}</span>
                      <span className="block truncate text-xs text-muted">{[ev.venueName, ev.city].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Writing canvas */}
        <div className={"mt-3 flex flex-1 flex-col " + (bg ? "px-4 pb-3" : "")}>
          {bg ? (
            <div
              className="flex min-h-[280px] flex-1 items-center justify-center rounded-2xl px-6 py-8"
              style={{ background: bg.background, color: bg.color }}
              data-testid="composer-background-canvas"
            >
              <textarea
                ref={textRef}
                value={caption}
                maxLength={POST_MAX_CHARS}
                onChange={(e) => {
                  setCaption(e.target.value);
                  autoGrow(e.target);
                }}
                placeholder="What's on your mind?"
                aria-label="What's on your mind?"
                rows={3}
                className="az-composer-canvas w-full resize-none bg-transparent text-center text-2xl font-semibold leading-snug outline-none placeholder:text-current placeholder:opacity-70"
                style={{ color: bg.color }}
              />
            </div>
          ) : (
            <textarea
              ref={textRef}
              value={caption}
              maxLength={POST_MAX_CHARS}
              onChange={(e) => {
                setCaption(e.target.value);
                autoGrow(e.target);
              }}
              placeholder="What's on your mind?"
              aria-label="What's on your mind?"
              rows={4}
              className="az-composer-canvas min-h-[140px] w-full flex-1 resize-none bg-transparent px-4 py-2 text-xl leading-relaxed text-paper outline-none placeholder:text-muted"
            />
          )}

          {(localPreview || imageUrl || (photoBusy && !videoBusy)) && (
            <div ref={photoStatusRef} className="mx-4 mb-3 mt-2" data-testid="composer-photo-preview">
              {!(localPreview || imageUrl) && (
                <p className="rounded-2xl border border-line bg-[var(--surface)] px-4 py-6 text-center text-sm font-semibold text-paper" role="status" aria-live="polite">
                  Preparing photo…
                </p>
              )}
              <div className="relative overflow-hidden rounded-2xl border border-line bg-[var(--surface)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={localPreview || imageUrl} alt="Photo to post" className="max-h-[360px] w-full object-cover" />
                {photoBusy && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-sm font-semibold text-white" role="status" aria-live="polite">
                    {photoPreparing ? "Preparing photo…" : "Uploading… " + Math.round((photoProgress || 0) * 100) + "%"}
                  </div>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <FilePickLabel htmlFor={galleryId} disabled={photoBusy} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper">
                  <ImageIcon className="size-3.5" aria-hidden="true" /> Change
                </FilePickLabel>
                <FilePickLabel htmlFor={cameraId} disabled={photoBusy} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper">
                  <Camera className="size-3.5" aria-hidden="true" /> Retake
                </FilePickLabel>
                <button type="button" onClick={removePhoto} disabled={photoBusy} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper">
                  <X className="size-3.5" aria-hidden="true" /> Remove
                </button>
              </div>
            </div>
          )}
          {(videoPreview || videoUrl) && (
            <div className="mx-4 mb-3 mt-2" data-testid="composer-video-preview">
              <div className="relative overflow-hidden rounded-2xl border border-line bg-black">
                <video
                  src={videoPreview || videoUrl}
                  poster={videoPoster || undefined}
                  controls
                  playsInline
                  preload="metadata"
                  className="max-h-[360px] w-full bg-black object-contain"
                />
                {videoBusy && (
                  <div className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-sm font-semibold text-white">
                    <div className="mb-1 flex justify-between">
                      <span>Uploading video…</span>
                      <span>{Math.round((videoProgress || 0) * 100)}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((videoProgress || 0) * 100)} aria-label="Video upload progress">
                      <div className="h-full rounded-full bg-action transition-[width]" style={{ width: Math.round((videoProgress || 0) * 100) + "%" }} />
                    </div>
                  </div>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {videoDurationSec ? <span className="text-xs text-muted">{videoDurationSec}s video</span> : null}
                <button type="button" onClick={() => videoRef.current?.click()} disabled={videoBusy} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper">
                  <Video className="size-3.5" aria-hidden="true" /> Change
                </button>
                <button type="button" onClick={removeVideo} disabled={videoBusy} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3 text-xs font-semibold text-paper">
                  <X className="size-3.5" aria-hidden="true" /> Remove
                </button>
              </div>
            </div>
          )}
          {videoError && (
            <p role="alert" className="mx-4 mb-2 text-sm text-red-500">
              {videoError}
            </p>
          )}
          {photoError && (
            <p ref={localPreview || imageUrl ? undefined : photoStatusRef} role="alert" className="mx-4 mb-2 text-sm text-red-500">
              {photoError}
            </p>
          )}
          {error && (
            <p role="alert" className="mx-4 mb-2 text-sm text-red-500">
              {error}
            </p>
          )}
        </div>
      </div>

      {/* Docked action tray */}
      <div className="shrink-0 border-t border-line bg-page pt-2">
        {panel === "background" && (
          <div className="flex items-center gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="radiogroup" aria-label="Background style" data-testid="composer-background-swatches">
            <button
              type="button"
              role="radio"
              aria-checked={!background}
              aria-label="No background"
              onClick={() => setBackground(null)}
              className={"flex size-10 shrink-0 items-center justify-center rounded-xl border text-[10px] font-semibold " + (!background ? "border-gold ring-2 ring-gold" : "border-line") + " bg-[var(--surface)] text-paper"}
            >
              None
            </button>
            {POST_BACKGROUNDS.map((b) => (
              <button
                key={b.key}
                type="button"
                role="radio"
                aria-checked={background === b.key}
                aria-label={b.label}
                title={b.label}
                disabled={!!(imageUrl || localPreview)}
                onClick={() => {
                  setBackground(b.key);
                  textRef.current?.focus({ preventScroll: true });
                }}
                className={"size-10 shrink-0 rounded-xl border disabled:opacity-40 " + (background === b.key ? "border-gold ring-2 ring-gold" : "border-line")}
                style={{ background: b.background }}
              />
            ))}
            {(imageUrl || localPreview) && <span className="shrink-0 text-xs text-muted">Backgrounds are for text-only posts.</span>}
          </div>
        )}
        <div className="grid grid-cols-5 gap-1.5 px-3 pb-2" aria-label="Add to your post">
          <FilePickLabel htmlFor={galleryId} disabled={photoBusy} className={trayItem}>
            <ImageIcon className="size-6 text-emerald-500" aria-hidden="true" />
            Gallery
          </FilePickLabel>
          <FilePickLabel htmlFor={cameraId} disabled={photoBusy} className={trayItem}>
            <Camera className="size-6 text-[var(--gold-text)]" aria-hidden="true" />
            Camera
          </FilePickLabel>
          <button
            type="button"
            onClick={() => videoRef.current?.click()}
            disabled={photoBusy || videoBusy}
            aria-label={"Video (up to " + VIDEO_MAX_SECONDS + "s)"}
            data-testid="composer-video-button"
            className={trayItem + (videoUrl ? " border-gold" : "")}
          >
            <Video className="size-6 text-[var(--action-text)]" aria-hidden="true" />
            <span className="text-center leading-tight">Video (up to {VIDEO_MAX_SECONDS}s)</span>
          </button>
          <button
            type="button"
            onClick={() => togglePanel("background")}
            aria-expanded={panel === "background"}
            className={trayItem + (background ? " border-gold" : "")}
          >
            <Palette className="size-6 text-fuchsia-500" aria-hidden="true" />
            Background
          </button>
          <button type="button" onClick={() => togglePanel("event")} aria-expanded={panel === "event"} className={trayItem + (event ? " border-gold" : "")}>
            <CalendarDays className="size-6 text-sky-500" aria-hidden="true" />
            Event
          </button>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={() => setAudienceOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-[var(--surface)] px-3 text-sm font-medium text-paper" data-testid="composer-audience-footer">
            <AudienceIcon audience={audienceChoice.audience} className="size-4" />
            {audienceLabel(audienceChoice.audience)}
          </button>
          <span className="text-xs text-muted">
            {caption.length}/{POST_MAX_CHARS}
          </span>
        </div>
      </div>

      <AudienceSheet
        open={audienceOpen}
        value={audienceChoice}
        onClose={() => setAudienceOpen(false)}
        onDone={(choice) => {
          setAudienceChoice(choice);
          setAudienceOpen(false);
          if (choice.setAsDefault) void saveDefaultAudience(choice).catch(() => {});
        }}
      />
      <input
        ref={videoRef}
        type="file"
        accept={VIDEO_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="composer-video-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void uploadVideo(f);
        }}
      />
      <input
        id={galleryId}
        {...GALLERY_INPUT_ATTRS}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="composer-gallery-input"
        onChange={(e) => {
          const f = takePickedFile(e.currentTarget);
          if (f) void uploadFile(f);
        }}
      />
      <input
        id={cameraId}
        {...CAMERA_INPUT_ATTRS}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="composer-camera-input"
        onChange={(e) => {
          const f = takePickedFile(e.currentTarget);
          if (f) void uploadFile(f);
        }}
      />
      {/* Keeps Link referenced for sign-in fallback if the session expires mid-compose. */}
      {!signedIn && (
        <Link href={signInHref("/")} className="sr-only">
          Sign in
        </Link>
      )}
    </div>
  );
}
