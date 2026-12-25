"use client";

import { toast } from "sonner";
import { absUrl, ticketButtonSnippet } from "@/lib/seo";

/** Lets organisers put a "Get tickets on Azantix" button on their own site. Each one is a link back to the event page. */
export function TicketButton({ slug, title }: { slug: string; title: string }) {
  const snippet = ticketButtonSnippet(slug, title);
  const link = `${absUrl(`/events/${slug}`)}?src=link`;
  const copy = (text: string, what: string) =>
    navigator.clipboard.writeText(text).then(
      () => toast.success(`${what} copied`),
      () => toast.error("Could not copy. Select the text and copy it yourself."),
    );
  return (
    <div className="card space-y-3 p-5">
      <h2 className="font-display text-2xl">Get tickets on Azantix button</h2>
      <p className="text-sm text-paper/75">
        Paste this on your website, church or society page. People land straight on your event, and the link helps your
        event show up on Google.
      </p>
      <div dangerouslySetInnerHTML={{ __html: snippet }} />
      <textarea readOnly value={snippet} rows={4} className="w-full rounded-xl border border-line bg-transparent p-3 font-mono text-xs" aria-label="Button code" />
      <div className="flex flex-wrap gap-3 text-sm">
        <button type="button" className="rounded-full bg-action px-4 py-1.5 font-semibold text-action-fg" onClick={() => copy(snippet, "Button code")}>
          Copy button code
        </button>
        <button type="button" className="rounded-full border border-line px-4 py-1.5" onClick={() => copy(link, "Link")}>
          Copy plain link
        </button>
      </div>
    </div>
  );
}
