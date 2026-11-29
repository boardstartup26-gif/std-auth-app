"use client";

// Every conversion link on the landing page, so each one is tracked the same
// way. `placement` says where on the page it was. The click is sent as a
// beacon, which survives the navigation it triggers.
//
// Signed-in visitors need no special case: middleware sends /signup and
// /login to /dashboard.

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EVENTS } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";

export const PRIMARY_CTA = "Start Preparing for Free";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const VARIANTS = {
  primary: `lp-btn inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold ${focusRing}`,
  secondary: `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-rule bg-surface font-medium text-ink transition-colors hover:border-ink/40 ${focusRing}`,
  text: `inline-flex items-center rounded font-medium text-ink-muted transition-colors hover:text-ink ${focusRing}`,
} as const;

const SIZES = {
  sm: "h-10 px-4 text-[13.5px]",
  lg: "h-14 px-5 text-base sm:px-7",
  none: "",
} as const;

export function Cta({
  href = "/signup",
  placement,
  variant = "primary",
  size = "lg",
  arrow = false,
  className = "",
  children,
}: {
  href?: string;
  placement: string;
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  arrow?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const props = {
    href,
    className: `${VARIANTS[variant]} ${SIZES[size]} ${className}`,
    onClick: () => track(EVENTS.LANDING_CTA_CLICKED, { placement, target: href }),
  };
  const content = (
    <>
      {children}
      {arrow ? <ArrowRight size={18} strokeWidth={2.25} className="lp-arrow" aria-hidden /> : null}
    </>
  );
  // In-page anchors are plain links, so the browser's own scroll and focus
  // handling applies.
  return href.startsWith("#") ? <a {...props}>{content}</a> : <Link {...props}>{content}</Link>;
}
