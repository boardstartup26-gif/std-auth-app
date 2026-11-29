"use client";

// The floating header, and the phone-only action bar that takes over once the
// hero's button has scrolled away.

import Image from "next/image";
import { useEffect, useState } from "react";
import { HomeLogoLink } from "@/app/_components/HomeLogoLink";
import { Cta, PRIMARY_CTA } from "./Cta";

const LINKS = [
  { id: "demo", label: "Try it" },
  { id: "features", label: "Features" },
  { id: "subjects", label: "Subjects" },
  { id: "pricing", label: "Pricing" },
  { id: "faq", label: "FAQs" },
];

/**
 * The section being read. Found by watching the sections rather than the URL
 * hash, because the hash only changes when a link is clicked.
 */
function useActiveSection(): string | null {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(e.target.id);
          else setActive((current) => (current === e.target.id ? null : current));
        }
      },
      // One thin line a quarter of the way down: at most one section crosses
      // it, so two can't be active at once.
      { rootMargin: "-25% 0px -75% 0px" },
    );
    for (const { id } of LINKS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  return active;
}

export function LandingNav() {
  const active = useActiveSection();

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-2xl border border-rule bg-surface py-2 pl-4 pr-2 shadow-[0_6px_20px_-12px_rgb(22_24_29/0.25)]">
        <HomeLogoLink className="shrink-0 rounded py-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
          <Image src="/logo-lockup.png" alt="BoardEdge" width={101} height={30} priority />
        </HomeLogoLink>

        <nav aria-label="Page sections" className="hidden items-center gap-7 text-sm lg:flex">
          {LINKS.map(({ id, label }) => {
            const current = active === id;
            return (
              <a
                key={id}
                href={`#${id}`}
                aria-current={current ? "true" : undefined}
                className={`group relative rounded py-1.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent ${
                  current ? "text-ink" : "text-ink-muted hover:text-ink"
                }`}
              >
                {label}
                <span
                  aria-hidden
                  className={`absolute inset-x-0 bottom-0 h-0.5 origin-left rounded-full bg-accent transition-transform duration-300 ease-editorial ${
                    current ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
                  }`}
                />
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-3">
          <Cta href="/login" placement="nav" variant="text" size="none" className="h-10 px-2 text-[13.5px]">
            Log in
          </Cta>
          <Cta placement="nav" size="sm">
            Start free
          </Cta>
        </div>
      </div>
    </header>
  );
}

/**
 * Phones only. Hidden while a section's own button (inside `data-cta-zone`) is
 * on screen, so the two don't compete.
 */
export function MobileCtaBar() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScreen = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) onScreen.add(e.target);
        else onScreen.delete(e.target);
      }
      setVisible(onScreen.size === 0);
    });
    document.querySelectorAll("[data-cta-zone]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div
      // `inert` while off screen: it must not be reachable by keyboard or
      // announced by a screen reader when it can't be seen.
      inert={!visible}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-editorial md:hidden ${
        visible ? "translate-y-0" : "translate-y-full"
      }`}
    >
      <Cta placement="mobile_bar" className="h-12 w-full">
        {PRIMARY_CTA}
      </Cta>
    </div>
  );
}
