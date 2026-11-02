import Link from "next/link";
import { BlogPost, blogDate, blogPath } from "@/lib/blog";

export function BlogCard({ post }: { post: BlogPost }) {
  return (
    <Link href={blogPath(post.slug)} className="group block overflow-hidden rounded-2xl border border-line bg-card transition hover:border-gold">
      <div className="aspect-[16/9] w-full bg-input">
        {post.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.coverUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full items-center justify-center font-display text-3xl text-gold/70">Azantix Stories</div>
        )}
      </div>
      <div className="p-4">
        {post.tags.length ? <p className="text-xs uppercase tracking-wide text-gold">{post.tags.slice(0, 2).join(" · ")}</p> : null}
        <h2 className="mt-1 font-display text-xl leading-snug group-hover:text-gold">{post.title}</h2>
        {post.excerpt ? <p className="mt-2 line-clamp-3 text-sm text-muted">{post.excerpt}</p> : null}
        <p className="mt-3 text-xs text-muted">{blogDate(post.publishedAt)}</p>
      </div>
    </Link>
  );
}
