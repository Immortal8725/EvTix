"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Input, Textarea } from "@/components/ui";

type Req = {
  title: string;
  label?: string;
  initial?: string;
  confirmLabel?: string;
  danger?: boolean;
  multiline?: boolean;
  required?: boolean;
  /** No text field: a plain yes/no. */
  confirmOnly?: boolean;
  resolve: (v: string | null) => void;
};

let push: ((r: Req) => void) | null = null;

/** Styled replacement for window.prompt. Resolves to the text, or null when cancelled. */
export function askText(title: string, opts: Omit<Req, "title" | "resolve"> = {}): Promise<string | null> {
  return new Promise((resolve) => {
    if (!push) return resolve(null);
    push({ required: true, ...opts, title, resolve });
  });
}

/** Styled replacement for window.confirm. */
export async function askConfirm(title: string, opts: { confirmLabel?: string; danger?: boolean } = {}) {
  return new Promise<boolean>((resolve) => {
    if (!push) return resolve(false);
    push({ ...opts, title, confirmOnly: true, resolve: (v) => resolve(v !== null) });
  });
}

/** Mount once per page tree (the admin layout does). */
export function DialogHost() {
  const [req, setReq] = useState<Req | null>(null);
  const [value, setValue] = useState("");
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    push = (r) => {
      setValue(r.initial ?? "");
      setReq(r);
    };
    return () => {
      push = null;
    };
  }, []);

  useEffect(() => {
    if (req && ref.current && !ref.current.open) ref.current.showModal();
  }, [req]);

  function close(v: string | null) {
    req?.resolve(v);
    ref.current?.close();
    setReq(null);
  }

  const blocked = !!req && !req.confirmOnly && req.required !== false && !value.trim();

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close(null);
      }}
      style={{ position: "fixed", inset: 0, margin: "auto", height: "fit-content" }}
      className="w-[min(92vw,30rem)] rounded-2xl border border-line bg-[var(--card-bg)] p-0 text-paper backdrop:bg-black/60"
    >
      {req && (
        <form
          method="dialog"
          className="space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!blocked) close(req.confirmOnly ? "" : value.trim());
          }}
        >
          <h2 className="font-display text-2xl">{req.title}</h2>
          {!req.confirmOnly && (
            <label className="block space-y-1.5">
              {req.label && <span className="text-sm text-paper/70">{req.label}</span>}
              {req.multiline ? (
                <Textarea autoFocus rows={3} value={value} onChange={(e) => setValue(e.target.value)} />
              ) : (
                <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
              )}
            </label>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => close(null)}>
              Cancel
            </Button>
            <Button type="submit" variant={req.danger ? "ember" : "gold"} disabled={blocked}>
              {req.confirmLabel ?? "OK"}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
