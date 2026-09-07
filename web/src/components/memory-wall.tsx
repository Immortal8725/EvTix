"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, when } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";

type Post = { id: string; caption: string; imageUrl: string; name: string; at: string };

export function MemoryWall({ eventId }: { eventId: string }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [caption, setCaption] = useState("");
  const [url, setUrl] = useState("https://images.unsplash.com/photo-1470229722913-7c0e2dbb8e76?auto=format&fit=crop&w=900&q=80");

  async function load() {
    const d = await api<{ posts: Post[] }>(`/api/v1/events/${eventId}/memories`);
    setPosts(d.posts || []);
  }

  useEffect(() => {
    load().catch(() => {});
  }, [eventId]);

  return (
    <section className="mt-10 space-y-4">
      <h2 className="font-display text-3xl">Memory box</h2>
      <p className="text-sm text-paper/55">Crowd photos from last time. Organisers keep the night after the PA comes down.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {posts.map((p) => (
          <figure key={p.id} className="card overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.imageUrl} alt="" className="h-40 w-full object-cover" />
            <figcaption className="p-3 text-sm">
              <p>{p.caption}</p>
              <p className="mt-1 text-xs text-paper/45">
                {p.name} · {when(p.at)}
              </p>
            </figcaption>
          </figure>
        ))}
      </div>
      {getToken() && (
        <form
          className="card space-y-3 p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api(`/api/v1/events/${eventId}/memories`, {
                method: "POST",
                body: JSON.stringify({ caption, imageUrl: url }),
              });
              setCaption("");
              load();
              toast.success("Posted to the memory box");
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        >
          <Field label="Caption">
            <Input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="The drop at 1am" />
          </Field>
          <Field label="Image URL">
            <Input value={url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
          <Button type="submit">Add memory</Button>
        </form>
      )}
    </section>
  );
}
