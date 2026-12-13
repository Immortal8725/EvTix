import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { ACCOUNT_ROLES, EMPTY_REQUESTS, ROLE_LABEL, sessionPerson, useAz, type AccountRole } from "@/lib/azantix/store";

export const Route = createFileRoute("/applications")({ component: ApplicationsPage });

function ApplicationsPage() {
  const person = useAz(sessionPerson);
  const request = useAz((s) => s.requestRole);
  const mine = useAz((s) => s.requests ?? EMPTY_REQUESTS).filter((item) => item.personId === person?.id);
  const [role, setRole] = useState<AccountRole>("crew");
  const [note, setNote] = useState("");
  const open = ACCOUNT_ROLES.filter((item) => item !== "buyer" && !person?.roles.includes(item));

  return (
    <Shell>
      <div className="space-y-4 px-4 py-5">
        <h1 className="font-display text-4xl">Ask for a role</h1>
        <p className="text-sm text-muted">Buyer is already yours. Other roles wait for a superadmin.</p>
        {!person && <p className="text-sm text-muted">Sign in first.</p>}
        {person && open.length === 0 && <p className="text-sm">You already hold every role.</p>}
        {person && open.length > 0 && (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              request(role, note);
              setNote("");
            }}
          >
            <div className="flex flex-wrap gap-2">
              {open.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={role === item}
                  onClick={() => setRole(item)}
                  className={`min-h-11 rounded-full px-4 text-sm font-semibold ${role === item ? "bg-gold text-ink" : "border border-line"}`}
                >
                  {ROLE_LABEL[item]}
                </button>
              ))}
            </div>
            <label className="block text-sm">
              Why you
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={300}
                className="mt-1 min-h-20 w-full rounded-xl border border-line bg-raised px-3 py-2"
              />
            </label>
            <button type="submit" className="min-h-11 rounded-full bg-gold px-5 text-sm font-semibold text-ink">
              Send
            </button>
          </form>
        )}
        <ul className="space-y-2">
          {mine.map((item) => (
            <li key={item.id} className="text-sm">
              {ROLE_LABEL[item.role]} · {item.status}
            </li>
          ))}
        </ul>
      </div>
    </Shell>
  );
}
