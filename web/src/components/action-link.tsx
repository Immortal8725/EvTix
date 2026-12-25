import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/components/ui";

/**
 * A link that looks and behaves like a button: border or filled, an icon,
 * and at least a 44px tap target so it is easy to hit on a phone.
 */
export function ActionLink({
  href,
  icon,
  children,
  primary = false,
  className,
}: {
  href: string;
  icon?: ReactNode;
  children: ReactNode;
  primary?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
        primary
          ? "bg-action text-action-fg shadow-sm hover:bg-action-hover"
          : "border border-line bg-input text-paper hover:border-gold",
        className,
      )}
    >
      {icon ? <span aria-hidden="true" className="inline-flex shrink-0">{icon}</span> : null}
      <span>{children}</span>
    </Link>
  );
}

/** Wrapping grid of ActionLinks: two columns on a phone, a row on wider screens. */
export function ActionGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-2 gap-2 sm:flex sm:flex-wrap", className)}>{children}</div>;
}
