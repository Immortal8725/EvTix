import { Link } from "@tanstack/react-router";
import { Heart, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAz } from "@/lib/azantix/store";

export type Story = {
  kind: "event" | "artist" | "venue";
  slug: string;
  name: string;
  image: string;
  line: string;
};

const EMPTY_REPLIES: string[] = [];

const EMOJIS = [
  { emoji: "❤️", label: "Love" },
  { emoji: "🔥", label: "Fire" },
  { emoji: "👏", label: "Clap" },
  { emoji: "😂", label: "Laugh" },
] as const;

function storyKey(story: Story) {
  return `story:${story.kind}:${story.slug}`;
}

export function StoryViewer({
  stories,
  index,
  onIndex,
  onClose,
}: {
  stories: Story[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const story = stories[index];
  const key = story ? storyKey(story) : "";
  const liked = useAz((s) => !!s.likes[key]);
  const reaction = useAz((s) => s.reactions?.[key] ?? "");
  const replies = useAz((s) => s.comments?.[key] ?? EMPTY_REPLIES);
  const toggleLike = useAz((s) => s.toggleLike);
  const setReaction = useAz((s) => s.setReaction);
  const addComment = useAz((s) => s.addComment);
  const [draft, setDraft] = useState("");
  const [burst, setBurst] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") onIndex(Math.min(stories.length - 1, index + 1));
      if (event.key === "ArrowLeft") onIndex(Math.max(0, index - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onClose, onIndex, stories.length]);

  if (!story || typeof document === "undefined") return null;

  const react = (emoji: string) => {
    setReaction(key, emoji);
    setBurst(emoji);
    window.setTimeout(() => setBurst(""), 700);
  };

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    addComment(key, text);
    setDraft("");
  };

  const href =
    story.kind === "event"
      ? ({ to: "/events/$slug", params: { slug: story.slug } } as const)
      : story.kind === "artist"
        ? ({ to: "/artists/$slug", params: { slug: story.slug } } as const)
        : ({ to: "/venues/$slug", params: { slug: story.slug } } as const);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex flex-col bg-black text-fg" role="dialog" aria-modal="true" aria-label={story.name}>
      <div className="flex gap-1 px-3 pt-3">
        {stories.map((item, i) => (
          <span key={`${item.kind}-${item.slug}`} className={`h-1 flex-1 rounded-full ${i <= index ? "bg-gold" : "bg-white/30"}`} />
        ))}
      </div>
      <div className="flex items-center justify-between px-3 py-2">
        <p className="min-w-0 truncate font-semibold">{story.name}</p>
        <button type="button" onClick={onClose} aria-label="Close story" className="inline-flex size-11 items-center justify-center">
          <X className="size-6" />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <img src={story.image} alt="" className="absolute inset-0 size-full object-cover" />
        <button
          type="button"
          aria-label="Previous story"
          className="absolute inset-y-0 left-0 w-1/3"
          onClick={() => onIndex(Math.max(0, index - 1))}
        />
        <button
          type="button"
          aria-label="Next story"
          className="absolute inset-y-0 right-0 w-1/3"
          onClick={() => (index + 1 < stories.length ? onIndex(index + 1) : onClose())}
        />
        {burst && (
          <p aria-hidden="true" className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 text-7xl motion-safe:animate-bounce">
            {burst}
          </p>
        )}
        <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pt-16 pb-3 text-sm">{story.line}</p>
      </div>
      <div className="space-y-2 bg-black px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={liked}
            aria-label={liked ? "Remove love" : "Love this story"}
            onClick={() => toggleLike(key)}
            className="inline-flex size-11 items-center justify-center rounded-full bg-white/10"
          >
            <Heart className={`size-6 ${liked ? "fill-gold text-gold" : ""}`} />
          </button>
          {EMOJIS.map((item) => (
            <button
              key={item.label}
              type="button"
              aria-pressed={reaction === item.emoji}
              aria-label={`React with ${item.label}`}
              onClick={() => react(item.emoji)}
              className={`inline-flex size-11 items-center justify-center rounded-full text-xl ${
                reaction === item.emoji ? "bg-gold text-ink" : "bg-white/10"
              }`}
            >
              {item.emoji}
            </button>
          ))}
          <Link {...href} className="ml-auto inline-flex min-h-11 items-center text-sm font-semibold text-gold">
            Open
          </Link>
        </div>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <label className="sr-only" htmlFor="story-reply">
            Reply to story
          </label>
          <input
            id="story-reply"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Reply to story"
            className="min-h-11 min-w-0 flex-1 rounded-full border border-white/20 bg-transparent px-4 text-sm"
          />
          <button type="submit" className="min-h-11 rounded-full bg-gold px-4 text-sm font-semibold text-ink">
            Send
          </button>
        </form>
        <p className="min-h-5 text-xs text-muted" aria-live="polite">
          {reaction ? `You reacted ${reaction}` : ""}
          {replies.length > 0 ? `${reaction ? " · " : ""}Sent: ${replies[replies.length - 1]}` : ""}
        </p>
      </div>
    </div>,
    document.body,
  );
}
