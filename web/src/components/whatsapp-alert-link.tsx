import { MessageCircle } from "lucide-react";
import { whatsAppLink } from "@/lib/whatsapp";

/**
 * One-tap WhatsApp alert / confirmation link. Opens WhatsApp with a pre-filled message
 * (to a South African number when one is known, otherwise WhatsApp's contact picker).
 */
export function WhatsAppAlertLink({
  text,
  phone,
  label,
  variant = "solid",
  className = "",
}: {
  text: string;
  phone?: string | null;
  label: string;
  variant?: "solid" | "outline";
  className?: string;
}) {
  const base = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold";
  const style =
    variant === "solid"
      ? "bg-[#25D366] text-[#0B1A10] hover:brightness-95"
      : "border border-[#25D366]/60 bg-[#25D366]/10 text-paper hover:border-[#25D366]";
  return (
    <a
      href={whatsAppLink(text, phone)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} (opens WhatsApp)`}
      className={`${base} ${style} ${className}`}
    >
      <MessageCircle className="size-3.5" aria-hidden="true" />
      {label}
    </a>
  );
}
