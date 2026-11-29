"use client";

// The landing page's motion helpers. Built on IntersectionObserver and CSS:
// most visitors arrive on a phone, often in an in-app browser, and an
// animation library would be one of the largest things they'd download.

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** True when the visitor asked for less motion. False while server-rendering. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

/**
 * Reveals every `[data-rise]` element as it scrolls into view. Mounted once
 * per page. `--i` on an element staggers it against its siblings.
 *
 * Only elements still below the fold are hidden, and only once this code is
 * running to bring them back. See landing.css.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia(REDUCED).matches || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          // Anything already above the viewport was jumped over by an anchor
          // link, so show it too.
          if (!entry.isIntersecting && entry.boundingClientRect.top > 0) continue;
          (entry.target as HTMLElement).dataset.rise = "in";
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -6% 0px" },
    );

    const waiting: HTMLElement[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("[data-rise]")) {
      if (el.getBoundingClientRect().top <= window.innerHeight) continue;
      el.dataset.rise = "wait";
      waiting.push(el);
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
      for (const el of waiting) el.dataset.rise = "in";
    };
  }, []);

  return null;
}

/** Whether `ref` is on screen. With `once`, stays true after the first time. */
export function useInView<T extends Element>(
  ref: RefObject<T | null>,
  { once = false, rootMargin = "0px 0px -20% 0px" }: { once?: boolean; rootMargin?: string } = {},
): boolean {
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
        if (entry.isIntersecting && once) observer.disconnect();
      },
      { rootMargin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, once, rootMargin]);

  return inView;
}

/**
 * A number that rolls to its new value when `value` changes. The server and
 * the first render show the real figure, so it is never blank or wrong.
 */
export function RollingNumber({ value, prefix = "" }: { value: number; prefix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);

  useEffect(() => {
    const el = ref.current;
    const from = shown.current;
    if (!el || from === value) return;
    shown.current = value;
    if (window.matchMedia(REDUCED).matches) {
      el.textContent = `${prefix}${value}`;
      return;
    }
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / 500);
      const eased = 1 - (1 - t) ** 3;
      el.textContent = `${prefix}${Math.round(from + (value - from) * eased)}`;
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      // A newer value (or an unmount) cut this short: land on this one.
      cancelAnimationFrame(frame);
      el.textContent = `${prefix}${value}`;
    };
  }, [value, prefix]);

  // Text is owned by the effect after mount, so React must not rewrite it.
  const [initial] = useState(`${prefix}${value}`);
  return (
    <>
      <span ref={ref} aria-hidden>
        {initial}
      </span>
      <span className="sr-only">{`${prefix}${value}`}</span>
    </>
  );
}
