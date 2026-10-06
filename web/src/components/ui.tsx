import type { ReactNode } from "react";
import clsx from "clsx";

export function cn(...a: Array<string | false | null | undefined>) {
  return clsx(a);
}

export function Button({
  children,
  className,
  variant = "gold",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "gold" | "ghost" | "ember" | "paper" | "whatsapp" | "danger" }) {
  const styles = {
    gold: "btn-metal",
    ember: "bg-champagne text-ink",
    paper: "bg-paper text-ink hover:bg-white",
    whatsapp: "btn-whatsapp",
    danger: "btn-danger",
    ghost: "bg-transparent border border-[rgba(212,175,55,0.45)] text-paper hover:border-gold",
  }[variant];
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold tracking-wide transition disabled:opacity-50",
        styles,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[11px] uppercase tracking-[0.2em] text-champagne">{label}</span>
      {children}
    </label>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "w-full rounded-xl border border-[rgba(212,175,55,0.35)] bg-black/40 px-3 py-2.5 text-paper outline-none focus:border-gold",
        props.className,
      )}
    />
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "w-full min-h-28 rounded-xl border border-[rgba(212,175,55,0.35)] bg-black/40 px-3 py-2.5 text-paper outline-none focus:border-gold",
        props.className,
      )}
    />
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "w-full rounded-xl border border-[rgba(212,175,55,0.35)] bg-black/40 px-3 py-2.5 text-paper outline-none focus:border-gold",
        props.className,
      )}
    />
  );
}

export function Badge({ children, tone = "gold" }: { children: ReactNode; tone?: "gold" | "moss" | "ember" | "mute" | "danger" }) {
  const map = {
    gold: "bg-gold/15 text-gold",
    moss: "bg-[#145C3A]/50 text-[#3DDC97]",
    ember: "bg-[#FF6B3D]/15 text-[#FF6B3D]",
    danger: "bg-[#FF5A6A]/15 text-[#FF5A6A]",
    mute: "border border-[rgba(212,175,55,0.28)] text-champagne",
  }[tone];
  return <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide", map)}>{children}</span>;
}
