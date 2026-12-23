import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { Shell } from "@/components/azantix/shell";
import { EMPTY_NOTES, sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/inbox")({ component: InboxPage });

function InboxPage() {
  const person = useAz(sessionPerson);
  const notes = useAz((s) => (person ? s.notes?.[person.id] ?? EMPTY_NOTES : EMPTY_NOTES));
  const mark = useAz((s) => s.markNotesRead);

  useEffect(() => {
    mark();
  }, [mark]);

  return (
    <Shell>
      <div className="space-y-3 px-4 py-5">
        <h1 className="font-display text-4xl">Notifications</h1>
        {!person && <p className="text-sm text-muted">Sign in to see your notices.</p>}
        {person && notes.length === 0 && <p className="text-sm text-muted">Nothing yet.</p>}
        {[...notes].reverse().map((item) => (
          <article key={item.id} className="rounded-2xl border border-line p-3 text-sm">
            <p>{item.text}</p>
            <p className="mt-1 text-xs text-muted">{new Date(item.at).toLocaleString("en-ZA")}</p>
          </article>
        ))}
      </div>
    </Shell>
  );
}
