"use client";

import { InfiniteList } from "@/components/infinite-list";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, getUser, when } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";

type Post = { id: string; caption: string; imageUrl: string; name: string; at: string; status?: string; userId?: string; owned?: boolean };

export function MemoryWall({ eventId, readOnly = false }: { eventId: string; minors?: boolean; readOnly?: boolean }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [queue, setQueue] = useState<Post[]>([]);
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const me = getUser();

  async function load() {
    const d = await api<{ posts: Post[] }>(`/api/v1/events/${eventId}/memories`);
    setPosts(d.posts || []);
    if (getToken() && (me?.role === "organizer" || me?.role === "organiser" || me?.role === "admin")) {
      const q = await api<{ posts: Post[] }>(`/api/v1/organizer/events/${eventId}/memories`).catch(() => ({ posts: [] }));
      setQueue(q.posts || []);
    }
  }

  useEffect(() => {
    load().catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per id; load/send only read state
  }, [eventId]);

  async function moderate(id: string, status: string) {
    await api(`/api/v1/organizer/events/${eventId}/memories/${id}`, {
      method: "POST",
      body: JSON.stringify({ status }),
    });
    load();
  }

  if (readOnly && posts.length === 0 && queue.length === 0) return null;
  return (
    <section className="mt-10 space-y-4">
      <h2 className="font-display text-2xl">{readOnly ? "Earlier memories" : "Memory box"}</h2>
      <p className="text-sm text-muted">
        {readOnly ? "Photos previously shared at this event." : "Checked-in ticket holders can share photos after the event, with organiser approval."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <InfiniteList>
          {posts.map((p) => (
          <figure key={p.id} className="card overflow-hidden">
            {p.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.imageUrl} alt="" className="h-40 w-full object-cover" />
            )}
            <figcaption className="p-3 text-sm">
              <p>{p.caption}</p>
              <p className="mt-1 text-xs text-muted">{[p.name, when(p.at)].filter(Boolean).join(" · ")}</p>
              {(p.owned || (me && p.userId === me.id)) && (
                <button
                  className="mt-2 text-xs text-danger"
                  onClick={async () => {
                    await api(`/api/v1/events/${eventId}/memories/${p.id}`, { method: "DELETE" });
                    load();
                  }}
                >
                  Delete my photo
                </button>
              )}
            </figcaption>
          </figure>
        ))}
        </InfiniteList>
      </div>
      {!readOnly && getToken() && (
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
              load();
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
          <label className="flex items-start gap-2 text-sm text-muted">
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
