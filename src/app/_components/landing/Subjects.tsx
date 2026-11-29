// Subjects and syllabus coverage, then the comparison with general chatbots.
// Server-rendered: the subject rows are the landing page's crawlable links
// into /icse-class-10/*.
//
// No question counts per subject, on purpose. "History & Civics 273" beside
// "Geography 506" makes one look thin, when what matters is that its papers
// are there. Each row shows that subject's most common way to lose marks.

import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { CORPUS } from "@/app/_data/landing";
import { SUBJECT_HUB_PATH, SUBJECT_PAGES, subjectPath } from "@/lib/seo/content/subjects";
import { container, lead } from "./parts";

const ALIGNMENT = [
  {
    title: "Real ICSE Class 10 questions",
    body: `${CORPUS.questions} questions from ${CORPUS.years} board papers. None are AI-generated.`,
  },
  {
    title: "A marking scheme for every question",
    body: "Each written answer is marked against the official CISCE scheme for that exact question.",
  },
  {
    title: "Each subject marked its own way",
    body: "Working and units in Physics. Precise terms in Biology. One mark for each valid point in History & Civics.",
  },
  {
    title: "Organised by chapter",
    body: "Practise what you’ve just revised, or build a paper from several chapters.",
  },
];

const COMPARISON = [
  {
    topic: "Marking scheme",
    generic: "You need to find the right one and paste it in",
    boardedge: "The official scheme is already stored with every question",
  },
  {
    topic: "Your marks",
    generic: "Without the scheme, it has to guess what earns marks",
    boardedge: "Awarded for each scheme point and capped at the question’s total",
  },
  {
    topic: "Practice questions",
    generic: "May be made up, with no official scheme",
    boardedge: "From real ICSE past papers, with their schemes",
  },
  {
    topic: "What happens next",
    generic: "You have to spot your own patterns and plan your revision",
    boardedge: "Your lost marks build your Leakage Map, Fix List and weekly plan",
  },
];

export function Subjects() {
  return (
    <section id="subjects" aria-labelledby="subjects-title" className="scroll-mt-20 border-t border-rule bg-surface">
      <div
        className={`${container} grid gap-x-20 gap-y-14 py-20 sm:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:py-36`}
      >
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 id="subjects-title" data-rise="" className="lp-h2">
            <span className="block">Nine subjects.</span> <span className="block">Built for your board.</span>
          </h2>
          <dl className="mt-10 space-y-6">
            {ALIGNMENT.map((a, i) => (
              <div key={a.title} data-rise="" style={{ "--i": i } as React.CSSProperties}>
                <dt className="text-[16px] font-semibold text-ink">{a.title}</dt>
                <dd className="mt-1 max-w-[46ch] text-[15px] leading-relaxed text-ink-muted">{a.body}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div>
          <ul className="border-t border-rule">
            {SUBJECT_PAGES.map((s) => (
              <li key={s.slug} data-rise="" className="border-b border-rule">
                <Link
                  href={subjectPath(s.slug)}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent sm:py-5"
                >
                  <span className="min-w-0 transition-transform duration-300 ease-editorial group-hover:translate-x-2">
                    <span className="block font-display text-[1.375rem] font-semibold tracking-[-0.015em] text-ink transition-colors group-hover:text-accent sm:text-[1.75rem]">
                      {s.name}
                    </span>
                    <span className="mt-1 block text-[14px] leading-snug text-ink-muted">
                      Common mistake: {s.markLeaks[0].title.toLowerCase()}
                    </span>
                  </span>
                  <span className="flex items-center gap-4 text-[13.5px] tabular-nums text-ink-muted">
                    <span className="hidden sm:inline">
                      {s.coverage.years[0]}–{s.coverage.years[s.coverage.years.length - 1]}
                    </span>
                    <ArrowUpRight size={20} className="transition-colors group-hover:text-accent" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={SUBJECT_HUB_PATH}
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded text-[15px] font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            See all ICSE Class 10 subjects <ArrowRight size={17} className="lp-arrow" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function Comparison() {
  return (
    <section aria-labelledby="compare-title" className="border-t border-rule">
      <div className={`${container} py-20 sm:py-28 lg:py-36`}>
        <h2 id="compare-title" data-rise="" className="lp-h2 max-w-[17ch] text-balance">
          Why not just ask a chatbot?
        </h2>
        <p data-rise="" className={`${lead} mt-5 max-w-[54ch]`}>
          A general chatbot can explain a topic. To mark your answer properly, it also needs the right marking scheme.
        </p>

        {/* A real table. On phones each row stacks and the two cells carry
            their own labels, because the header row is hidden. */}
        <table data-rise="" className="mt-12 block w-full text-left md:table">
          <thead className="sr-only md:not-sr-only md:table-header-group">
            <tr className="md:border-b md:border-ink">
              <th scope="col" className="w-1/5 pb-4">
                <span className="sr-only">Topic</span>
              </th>
              <th scope="col" className="w-2/5 pb-4 pr-10 text-[15px] font-medium text-ink-muted">
                General AI chatbot
              </th>
              <th scope="col" className="w-2/5 pb-4 text-[15px] font-semibold text-accent">
                BoardEdge
              </th>
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {COMPARISON.map((row) => (
              <tr
                key={row.topic}
                className="block border-t border-rule py-6 first:border-t-0 md:table-row md:border-b md:border-t-0 md:py-0"
              >
                <th scope="row" className="block text-[16px] font-semibold text-ink md:table-cell md:py-6 md:pr-8">
                  {row.topic}
                </th>
                <td className="mt-3 block text-[15.5px] leading-relaxed text-ink-muted md:table-cell md:py-6 md:pr-10">
                  <span className="block text-[13px] font-medium md:hidden">General AI chatbot</span>
                  {row.generic}
                </td>
                <td className="mt-3 block text-[15.5px] font-medium leading-relaxed text-ink md:table-cell md:py-6">
                  <span className="block text-[13px] font-semibold text-accent md:hidden">BoardEdge</span>
                  {row.boardedge}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
