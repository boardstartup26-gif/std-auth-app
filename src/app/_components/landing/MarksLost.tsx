// The problem and the answer to it, on a dark band. Each row is an answer a
// student could write knowing the topic, struck through, beside the wording
// that earns the mark. The stroke draws as the row scrolls in.
//
// The examples restate the mark leaks on the subject pages
// (src/lib/seo/content/subjects.ts), which mirror the grader's own rules. The
// CISCE finding paraphrases the examiner's note on that question
// (boardedge-data/biology/extracted/BioPPA-25_marking_scheme.json, 6(iii)).

import { container, lead } from "./parts";

const EXAMPLES = [
  {
    leak: "You named the product, not the observation",
    subject: "Chemistry",
    wrote: "Nitrogen dioxide is formed.",
    earns: "Reddish-brown fumes are evolved.",
  },
  {
    leak: "You were too vague",
    subject: "Biology",
    wrote: "It helps the leaf make food.",
    earns: "It absorbs light energy for photosynthesis.",
  },
  {
    leak: "You left out the condition",
    subject: "Economics",
    wrote: "When price rises, demand falls.",
    earns: "Other things being equal, when price rises, quantity demanded falls.",
  },
];

const FIXES = [
  {
    title: "It shows the exact point you missed",
    body: "You get more than a score. You see which marking scheme points your answer made, and which it didn’t.",
  },
  {
    title: "It spots the pattern",
    body: "One lost mark could be a slip. Your Leakage Map shows the chapters and mistakes that keep costing you.",
  },
  {
    title: "It brings you back to fix it",
    body: "You get focused practice on those chapters, and reminders to try the answers that fell short again.",
  },
];

export function MarksLost() {
  return (
    <section className="lp-ink" aria-labelledby="problem-title">
      <div className={`${container} py-20 sm:py-28 lg:py-36`}>
        <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-end">
          <h2 id="problem-title" data-rise="" className="lp-h2 max-w-[15ch] text-balance">
            You knew the answer. The marks still went.
          </h2>
          <p data-rise="" className={`${lead} max-w-[46ch]`}>
            ICSE answers are marked point by point. If a key term or condition is missing, you can lose the mark even when
            you understand the topic.
          </p>
        </div>

        <ul className="mt-14 border-t border-rule sm:mt-20">
          {EXAMPLES.map((e) => (
            <li
              key={e.leak}
              data-rise=""
              className="grid gap-x-12 gap-y-5 border-b border-rule py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]"
            >
              <div>
                <p className="text-[15px] font-medium text-ink">{e.leak}</p>
                <p className="mt-1 text-[13.5px] text-ink-muted">{e.subject}</p>
              </div>
              <div className="space-y-4">
                <p className="lp-hand text-xl leading-relaxed text-ink-muted sm:text-2xl">
                  <span className="sr-only">Loses the mark: </span>
                  <span className="lp-strike">{e.wrote}</span>
                </p>
                <p className="lp-credit font-display text-xl leading-snug text-awarded sm:text-[1.75rem]">
                  <span className="sr-only">Earns the mark: </span>
                  {e.earns}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <figure data-rise="" className="mt-16 max-w-4xl sm:mt-24">
          <p className="lp-h3 text-balance">
            CISCE’s report on the 2025 Biology paper found the same thing. On the earache question, most candidates didn’t
            name the Eustachian tube.
          </p>
          <figcaption className="mt-4 text-[14px] leading-relaxed text-ink-muted">
            Paraphrased from the CISCE Analysis of Pupil Performance, Biology 2025, Q6(iii).{" "}
            <a
              href="#demo"
              className="rounded font-medium text-ink underline decoration-accent decoration-2 underline-offset-4 hover:text-accent"
            >
              Try that question
            </a>
          </figcaption>
        </figure>

        <div className="mt-20 sm:mt-28">
          <h3 data-rise="" className="lp-h3">
            How BoardEdge helps you get them back
          </h3>
          <ol className="mt-8 grid gap-10 md:grid-cols-3 md:gap-8">
            {FIXES.map((f, i) => (
              <li
                key={f.title}
                data-rise=""
                style={{ "--i": i } as React.CSSProperties}
                className="border-t-2 border-accent pt-5"
              >
                <p className="text-[17px] font-semibold text-ink">{f.title}</p>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{f.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
