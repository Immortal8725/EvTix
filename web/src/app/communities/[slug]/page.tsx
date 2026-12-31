"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Send, Users } from "lucide-react";
import { toast } from "sonner";
import { getToken, when } from "@/lib/api";
import {
  categoryLabel,
  createCommunityPost,
  fetchCommunity,
  fetchCommunityPosts,
  joinCommunity,
  leaveCommunity,
  type CommunityItem,
  type CommunityPost,
} from "@/lib/social-phases";
import { SocialAvatar } from "@/components/social-ui";
import { MentionText, SharedEventPreview } from "@/components/social-phases-ui";

export default function CommunityFeedPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = typeof params?.slug === "string" ? decodeURIComponent(params.slug) : "";

  const [club, setClub] = useState<CommunityItem | null>(null);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (!slug) return;
    fetchCommunity(slug).then(setClub).catch(() => setClub(null));
    fetchCommunityPosts(slug).then((r) => setPosts(r.posts || [])).catch(() => setPosts([]));
  }, [slug]);

  if (!club) return <p className="py-10 text-center text-sm text-muted">Loading community…</p>;

  async function toggleJoin() {
    if (!club) return;
    if (!getToken()) {
      router.push("/login?next=" + encodeURIComponent("/communities/" + club.slug));
      return;
    }
    try {
      const updated = club.joined ? await leaveCommunity(club.slug) : await joinCommunity(club.slug);
      setClub(updated);
    } catch (e) {
      toast.error((e as Error).message || "Could not update membership.");
    }
  }

  async function submitPost(e: React.FormEvent) {
    e.preventDefault();
    if (!club || !body.trim()) return;
    if (!getToken()) {
      router.push("/login?next=" + encodeURIComponent("/communities/" + club.slug));
      return;
    }
    setPosting(true);
    try {
      const res = await createCommunityPost(club.slug, { body: body.trim() });
      setPosts(res.posts || []);
      setBody("");
      if (!club.joined) setClub({ ...club, joined: true, memberCount: club.memberCount + 1 });
    } catch (err) {
      toast.error((err as Error).message || "Could not post update.");
    } finally {
      setPosting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link href="/communities" className="inline-flex items-center gap-1.5 text-sm font-semibold text-paper hover:text-gold">
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Communities</span>
        </Link>
        <button
          type="button"
          onClick={toggleJoin}
          className={"min-h-9 rounded-lg px-4 text-xs font-semibold " + (club.joined ? "border border-line bg-[var(--surface)] text-paper" : "bg-action text-action-fg")}
        >
          {club.joined ? "Joined" : "Join club"}
        </button>
      </div>

      <header className="card space-y-2 p-4">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold">
            {categoryLabel(club.category)}
          </span>
          {club.city && <span className="text-xs text-muted">{club.city}</span>}
        </div>
        <h1 className="font-display text-3xl text-paper">{club.name}</h1>
        {club.description && <p className="text-sm text-paper/80">{club.description}</p>}
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Users className="size-3.5 text-gold" aria-hidden="true" />
          <span>{club.memberCount} {club.memberCount === 1 ? "member" : "members"}</span>
        </p>
      </header>

      <form onSubmit={submitPost} className="card space-y-2 p-4">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={1000}
          rows={3}
          placeholder="Share an upcoming gig, recap or tag a friend with @handle…"
          className="w-full rounded-xl border border-line bg-input p-3 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
        />
        <div className="flex justify-end">
          <button type="submit" disabled={posting || !body.trim()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-action px-4 text-xs font-semibold text-action-fg disabled:opacity-50">
            <Send className="size-3.5" />
            <span>{posting ? "Posting…" : "Post"}</span>
          </button>
        </div>
      </form>

      {posts.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No posts yet. Start the conversation in {club.name}!</p>
      ) : (
        <ul className="space-y-3">
          <InfiniteList as="li">
            {posts.map((p) => (
            <li key={p.id} className="card space-y-2 p-4">
              <Link href={"/u/" + encodeURIComponent(p.author.handle)} className="flex items-center gap-2.5">
                <SocialAvatar name={p.author.displayName} src={p.author.avatarUrl} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-paper">{p.author.displayName}</p>
                  <p className="truncate text-xs text-muted">@{p.author.handle} · {when(p.createdAt)}</p>
                </div>
              </Link>
              <p className="whitespace-pre-wrap text-sm text-paper">
                <MentionText text={p.body} />
              </p>
              {p.event && <SharedEventPreview card={p.event} />}
            </li>
          ))}
          </InfiniteList>
        </ul>
      )}
    </div>
  );
}
