"use client";

import type { ComponentProps } from "react";
import { useChromeProps } from "@/lib/use-auto-hide-chrome";

/** Secondary sticky page headers move together with the main site header. */
export function AutoHideHeader(props: ComponentProps<"header">) {
  const chrome = useChromeProps("top");
  return <header {...props} {...chrome} />;
}
