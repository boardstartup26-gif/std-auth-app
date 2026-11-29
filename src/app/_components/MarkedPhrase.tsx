// A phrase in the headline with a teacher's-red stroke drawn under it, the way
// a marker underlines the thing that matters on a script.
//
// Plain CSS and server-rendered: the stroke draws on load without waiting for
// hydration, and is simply there under reduced motion (see landing.css).
//
// The phrase must be short enough never to wrap: the mark sits under one
// inline-block box, so a phrase broken across two lines would only be
// underlined on the first.

// Drawn in a 200x12 box and stretched to the phrase's width. No
// vector-effect="non-scaling-stroke": combined with a dash pattern under a
// non-uniform scale, Chromium stops the line partway across.
const STROKE = "M2,9 C34,4.2 78,3.1 120,4.4 C152,5.4 180,6.8 198,5";

export function MarkedPhrase({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative inline-block whitespace-nowrap">
      {children}
      {/* Placed in ems from the top, not `top-full`: the headline's line-height
          is tighter than its em box, so the box's bottom edge sits well below
          the baseline. */}
      <svg
        aria-hidden
        viewBox="0 0 200 12"
        preserveAspectRatio="none"
        className="pointer-events-none absolute left-0 top-[0.9em] h-[0.16em] w-full overflow-visible"
      >
        <path
          className="lp-pen"
          style={{ "--d": "650ms" } as React.CSSProperties}
          pathLength={1}
          d={STROKE}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={5}
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
