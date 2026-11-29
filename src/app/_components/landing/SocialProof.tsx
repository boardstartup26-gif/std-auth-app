// Student quotes and a verified student count, both edited in
// src/app/_data/social-proof.ts. Production renders only what is filled in,
// and nothing at all while both are empty. Development also shows the empty
// slots, so the layout can be checked before there are quotes.

import { STUDENT_COUNT, TESTIMONIALS } from "@/app/_data/social-proof";
import { container } from "./parts";

const SHOW_EMPTY = process.env.NODE_ENV !== "production";

// Offsets alternate slots on wide screens, so four quotes don't sit in a rigid
// grid. Applied by position, so it still works with fewer than four.
const OFFSET = ["", "md:mt-16", "", "md:mt-16"];

function checkedOn(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function SocialProof() {
  const slots = SHOW_EMPTY ? TESTIMONIALS : TESTIMONIALS.filter((t) => t !== null);
  if (!slots.length && !STUDENT_COUNT) return null;

  return (
    <section aria-labelledby="proof-title" className="border-t border-rule">
      <div className={`${container} py-20 sm:py-28 lg:py-32`}>
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
          <h2 id="proof-title" data-rise="" className="lp-h2 max-w-[14ch] text-balance">
            {slots.length ? "What students say" : "Students preparing with BoardEdge"}
          </h2>
          {STUDENT_COUNT ? (
            <p data-rise="" className="max-w-[28ch]">
              <span className="block font-display text-6xl font-semibold tabular-nums tracking-[-0.03em] text-accent">
                {STUDENT_COUNT.value.toLocaleString("en-IN")}+
              </span>
              <span className="mt-2 block text-[15px] text-ink">{STUDENT_COUNT.label}</span>
              <span className="mt-1 block text-[13px] text-ink-muted">Checked {checkedOn(STUDENT_COUNT.checkedOn)}</span>
            </p>
          ) : null}
        </div>

        {slots.length ? (
          <ul className={`mt-14 grid gap-x-10 gap-y-12 ${slots.length > 1 ? "md:grid-cols-2" : ""}`}>
            {slots.map((t, i) => (
              <li
                key={i}
                data-rise=""
                style={{ "--i": i } as React.CSSProperties}
                className={slots.length > 1 ? OFFSET[i] : ""}
              >
                {t ? (
                  <figure className="border-t-2 border-accent pt-6">
                    <blockquote className="lp-h3 text-pretty">“{t.quote}”</blockquote>
                    {t.name || t.detail ? (
                      <figcaption className="mt-5 text-[15px]">
                        {t.name ? <span className="block font-semibold text-ink">{t.name}</span> : null}
                        {t.detail ? <span className="block text-ink-muted">{t.detail}</span> : null}
                      </figcaption>
                    ) : null}
                  </figure>
                ) : (
                  <div className="rounded-2xl border border-dashed border-rule p-6 text-[14px] leading-relaxed text-ink-muted">
                    Testimonial {i + 1} is empty. Add it in src/app/_data/social-proof.ts. Visitors won’t see this box.
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
