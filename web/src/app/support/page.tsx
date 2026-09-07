"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";

export default function SupportPage() {
  const [q, setQ] = useState("VLATHABO1");
  const [res, setRes] = useState<unknown>(null);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="font-display text-4xl">Support lookup</h1>
      <p className="text-paper/65">Find a booking by reference or phone. Admin only.</p>
      <Field label="Query">
        <Input value={q} onChange={(e) => setQ(e.target.value)} />
      </Field>
      <Button
        onClick={async () => {
          try {
            setRes(await api(`/api/v1/support/lookup?q=${encodeURIComponent(q)}`));
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
      >
        Search
      </Button>
      {res != null && <pre className="card overflow-auto p-4 text-xs">{JSON.stringify(res, null, 2)}</pre>}
    </div>
  );
}
