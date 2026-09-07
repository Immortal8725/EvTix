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
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "gold" | "ghost" | "ember" | "paper" }) {
  const styles = {
    gold: "bg-gold text-ink hover:bg-[#f3d27a]",
    ember: "bg-ember text-paper hover:brightness-110",
    paper: "bg-paper text-ink hover:bg-white",
    ghost: "bg-transparent border border-[var(--line)] text-paper hover:border-gold/50",
  }[variant];
  return (
    <button
      className={cn("inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:opacity-50", styles, className)}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs uppercase tracking-[0.18em] text-paper/55">{label}</span>
      {children}
    </label>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn("w-full rounded-xl border border-[var(--line)] bg-black/30 px-3 py-2.5 text-paper outline-none focus:border-gold/70", props.className)}
    />
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn("w-full rounded-xl border border-[var(--line)] bg-black/30 px-3 py-2.5 text-paper outline-none focus:border-gold/70 min-h-28", props.className)}
    />
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn("w-full rounded-xl border border-[var(--line)] bg-black/30 px-3 py-2.5 text-paper outline-none focus:border-gold/70", props.className)}
    />
  );
}

export function Badge({ children, tone = "gold" }: { children: ReactNode; tone?: "gold" | "moss" | "ember" | "mute" }) {
  const map = {
    gold: "bg-gold/15 text-gold",
    moss: "bg-[#2f6a4a]/25 text-[#9ee0b8]",
    ember: "bg-ember/20 text-[#ffb089]",
    mute: "bg-white/8 text-paper/70",
  }[tone];
  return <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", map)}>{children}</span>;
}
