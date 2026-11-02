"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { askConfirm } from "@/components/dialog";
import { Button, Field, Input } from "@/components/ui";

type Writer = { id: string; name?: string; phone: string; grantedAt: string };

/** Super admin only: who may write on the Azantix blog. The API re-checks super admin on every call. */
export default function BlogWritersPage() {
  const [writers, setWriters] = useState<Writer[]>([]);
  const [phone, setPhone] = useState("");

  async function load() {
    try {
      setWriters(await api<Writer[]>("/api/v1/super/blog-writers"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function grant() {
    try {
      await api("/api/v1/super/blog-writers", { method: "POST", body: JSON.stringify({ phone }) });
      setPhone("");
      toast.success("Blog writer added");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function revoke(w: Writer) {
    if (!(await askConfirm(`Remove blog writing for ${w.name || w.phone}?`, { confirmLabel: "Remove", danger: true }))) return;
    try {
      await api(`/api/v1/super/blog-writers?phone=${encodeURIComponent(w.phone)}`, { method: "DELETE" });
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="grid max-w-2xl gap-6">
      <div>
        <h1 className="font-display text-3xl">Blog writers</h1>
        <p className="mt-1 text-sm text-muted">Only people on this list (and super admins) can write and publish on the <Link href="/blog/write" className="text-gold underline">blog</Link>.</p>
      </div>
      <div className="flex items-end gap-2">
        <Field label="Phone number"><Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="082 123 4567" inputMode="tel" /></Field>
        <Button onClick={grant} disabled={!phone.trim()}>Add writer</Button>
      </div>
      <ul className="grid gap-2">
        {writers.map((w) => (
          <li key={w.id} className="flex items-center justify-between rounded-xl border border-line p-3 text-sm">
            <span>{w.name || "No name yet"} · {w.phone}</span>
            <Button variant="ghost" onClick={() => revoke(w)}>Remove</Button>
          </li>
        ))}
        {writers.length === 0 ? <li className="text-sm text-muted">No blog writers yet.</li> : null}
      </ul>
    </div>
  );
}
