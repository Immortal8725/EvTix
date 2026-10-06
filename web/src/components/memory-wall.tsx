"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, getUser, when } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";

type Post = { id: string; caption: string; imageUrl: string; name: string; at: string; status?: string; userId?: string };

export function MemoryWall({ eventId, minors }: { eventId: string; minors?: boolean }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [queue, setQueue] = useState<Post[]>([]);
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [me, setMe] = useState<ReturnType<typeof getUser>>(null);
  const [signedIn, setSignedIn] = useState(false);

  async function load(viewer: ReturnType<typeof getUser>) {
    const d = await api<{ posts: Post[] }>(`/api/v1/events/${eventId}/memories`);
    setPosts(d.posts || []);
    if (getToken() && (viewer?.role === "organizer" || viewer?.role === "organiser" || viewer?.role === "admin")) {
      const q = await api<{ posts: Post[] }>(`/api/v1/organizer/events/${eventId}/memories`).catch(() => ({ posts: [] }));
      setQueue(q.posts || []);
    }
  }

  useEffect(() => {
    const viewer = getUser();
    setMe(viewer);
    setSignedIn(Boolean(getToken()));
    load(viewer).catch(() => {});
  }, [eventId]);

  async function moderate(id: string, status: string) {
    await api(`/api/v1/organizer/events/${eventId}/memories/${id}`, {
      method: "POST",
      body: JSON.stringify({ status }),
    });
    load(me);
  }

  return (
    <section className="mt-10 space-y-4">
      <h2 className="font-display text-3xl">Memory box</h2>
      <p className="text-sm text-champagne">
        Ticket holders can add a photo after the night. Photos are stripped of location data. Names stay off the wall.
        {minors ? " This event may include minors, so uploads stay hidden until the organiser approves them." : ""}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {posts.map((p) => (
          <figure key={p.id} className="card overflow-hidden">
            {p.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.imageUrl} alt="" className="h-40 w-full object-cover" />
            )}
            <figcaption className="p-3 text-sm">
              <p>{p.caption}</p>
              <p className="mt-1 text-xs text-champagne">{[p.name, when(p.at)].filter(Boolean).join(" · ")}</p>
              {me && p.userId === me.id && (
                <button
                  className="mt-2 text-xs text-danger"
                  onClick={async () => {
                    await api(`/api/v1/events/${eventId}/memories/${p.id}`, { method: "DELETE" });
                    load(me);
                  }}
                >
                  Delete my photo
                </button>
              )}
            </figcaption>
          </figure>
        ))}
      </div>
      {signedIn && (
        <form
          className="card space-y-3 p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!file) {
              toast.error("Choose a photo");
              return;
            }
            if (!consent) {
              toast.error("Tick the consent box");
              return;
            }
            if (file.size > 1_500_000) {
              toast.error("Photos must be under 1.5 MB");
              return;
            }
            const image = await fileToData(file);
            try {
              const saved = await api<{ status?: string }>(`/api/v1/events/${eventId}/memories`, {
                method: "POST",
                body: JSON.stringify({ caption, image, consent: true }),
              });
              setCaption("");
              setFile(null);
              setConsent(false);
              load(me);
              toast.success(saved.status === "pending" ? "Saved. It stays hidden until the organiser approves it." : "Posted to the memory box");
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        >
          <Field label="Caption">
            <Input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="The drop at 1am" />
          </Field>
          <Field label="Photo">
            <input
              className="block w-full text-sm"
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </Field>
          <label className="flex items-start gap-2 text-sm text-champagne">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            I took this photo, the people in it are fine with it being shown, and it has no one else’s private details.
          </label>
          <Button type="submit">Add memory</Button>
        </form>
      )}
      {!!queue.length && (
        <div className="card space-y-3 p-4">
          <h3 className="font-display text-2xl">Moderation</h3>
          {queue.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 text-sm">
              <span>{p.caption || "Photo"} · {p.status}</span>
              <span className="flex gap-2">
                <button className="text-gold" onClick={() => moderate(p.id, "approved")}>Approve</button>
                <button className="text-danger" onClick={() => moderate(p.id, "rejected")}>Hide</button>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function fileToData(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
