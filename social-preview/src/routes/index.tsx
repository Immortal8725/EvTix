import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { EventPost } from "@/components/azantix/pieces";
import { StoryViewer, type Story } from "@/components/azantix/stories";
import { artists, events, venues } from "@/lib/azantix/data";

export const Route = createFileRoute("/")({ component: Home });

const stories: Story[] = [
  ...events
    .filter((event) => event.story)
    .map((event) => ({ kind: "event" as const, slug: event.slug, name: event.title, image: event.image, line: event.caption })),
  ...artists.map((artist) => ({
    kind: "artist" as const,
    slug: artist.slug,
    name: artist.name,
    image: artist.photo,
    line: artist.bio,
  })),
  ...venues.map((venue) => ({
    kind: "venue" as const,
    slug: venue.slug,
    name: venue.name,
    image: venue.photo,
    line: venue.bio,
  })),
];

function Home() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Shell>
      <section aria-label="Stories" className="border-b border-line">
        <ul className="flex gap-3 overflow-x-auto px-4 py-4">
          {stories.map((story, index) => (
            <li key={`${story.kind}-${story.slug}`} className="w-16 shrink-0">
              <button
                type="button"
                aria-label={`View story, ${story.name}`}
                onClick={() => setOpen(index)}
                className="flex w-full flex-col items-center gap-1"
              >
                <span className="rounded-full bg-gold p-0.5">
                  <img src={story.image} alt="" className="size-14 rounded-full object-cover" />
                </span>
                <span className="w-full truncate text-center text-xs">{story.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div>
        {events.map((event) => (
          <EventPost key={event.slug} event={event} />
        ))}
      </div>
      {open !== null && (
        <StoryViewer stories={stories} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
      )}
    </Shell>
  );
}
