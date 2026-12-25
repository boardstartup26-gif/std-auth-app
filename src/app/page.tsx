// The landing page: what BoardEdge is, a demo to try, then each part of the
// product shown working.
//
// It stays a static prerender with no data fetching. Copy and figures live in
// src/app/_data/:
//   • landing.ts      facts, limits, feature switches and the FAQ
//   • demo.ts         the sample answers behind the demo
//   • illustrative.ts example figures for the product previews
//   • social-proof.ts testimonials and the student count
// Client components are limited to the parts that respond to the visitor.
// Motion is CSS plus IntersectionObserver (see _components/landing/landing.css).

import type { Metadata } from "next";
import { Kalam } from "next/font/google";
import Link from "next/link";
import { FaqAccordion } from "@/app/_components/FaqAccordion";
import { MarkedPhrase } from "@/app/_components/MarkedPhrase";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { Cta, PRIMARY_CTA } from "@/app/_components/landing/Cta";
import { ExaminerDemo } from "@/app/_components/landing/ExaminerDemo";
import { HeroPreview } from "@/app/_components/landing/HeroPreview";
import { Journey } from "@/app/_components/landing/Journey";
import { LandingNav, MobileCtaBar } from "@/app/_components/landing/LandingNav";
import { LeakLab } from "@/app/_components/landing/LeakLab";
import { MarksLost } from "@/app/_components/landing/MarksLost";
import { ParentReports } from "@/app/_components/landing/ParentReports";
import { PracticeStudio } from "@/app/_components/landing/PracticeStudio";
import { Pricing } from "@/app/_components/landing/Pricing";
import { RecoveryBoard } from "@/app/_components/landing/RecoveryBoard";
import { SocialProof } from "@/app/_components/landing/SocialProof";
import { Comparison, Subjects } from "@/app/_components/landing/Subjects";
import { ScrollReveal } from "@/app/_components/landing/motion";
import { container, lead } from "@/app/_components/landing/parts";
import { CORPUS, FAQ_ITEMS, FREE_PLAN, LIVE } from "@/app/_data/landing";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/seo/site";
import { SUBJECT_HUB_PATH } from "@/lib/seo/content/subjects";
import {
  JsonLd,
  faqNode,
  organizationNode,
  webApplicationNode,
  webPageNode,
  websiteNode,
} from "@/lib/seo/json-ld";
import "@/app/_components/landing/landing.css";

// Handwriting for the sample answers, on this page only. Not preloaded, so it
// never competes with the headline font.
const hand = Kalam({ variable: "--font-hand", subsets: ["latin"], weight: "400", preload: false });

export const metadata: Metadata = buildPageMetadata({
  title: "BoardEdge — ICSE Class 10 Answers Marked Against the Official Scheme",
  description: SITE.description,
  path: "/",
  absoluteTitle: true,
});

const FACTS = [
  { value: CORPUS.questions, label: "real past-paper questions" },
  { value: "1:1", label: "questions to official schemes" },
  { value: String(CORPUS.subjects.length), label: "ICSE Class 10 subjects" },
  { value: CORPUS.years, label: "board papers" },
];

/** Opens one part of the features section: its outcome, then its demo. */
function FeatureIntro({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-10 grid gap-x-12 gap-y-4 sm:mb-14 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-end">
      <h3 data-rise="" className="lp-h2 max-w-[16ch] text-balance">
        {title}
      </h3>
      <p data-rise="" className={`${lead} max-w-[46ch]`}>
        {children}
      </p>
    </div>
  );
}

export default function Home() {
  return (
    <div className={`${hand.variable} min-h-dvh bg-bg font-body text-ink`}>
      {/* The FAQ node is built from FAQ_ITEMS, the same array the accordion
          renders, so the structured data can't drift from the visible page. */}
      <JsonLd
        data={[
          organizationNode(),
          websiteNode(),
          webApplicationNode(CORPUS.subjects),
          webPageNode({ path: "/", name: SITE.name, description: SITE.description }),
          faqNode(FAQ_ITEMS),
        ]}
      />
      <ScrollReveal />
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-ink px-4 py-3 text-sm font-medium text-bg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <LandingNav />

      <main id="main">
        {/* ─── Hero ────────────────────────────────────────────────────────── */}
        <section className={`${container} pb-16 pt-10 sm:pt-16 lg:pb-24 lg:pt-20`}>
          <div className="grid items-center gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
            <div>
              <p className="lp-enter text-[15px] font-semibold text-accent">AI-powered ICSE Class 10 exam prep</p>
              <h1 className="lp-h1 mt-4 max-w-[12ch]">
                Stop losing ICSE marks on answers <MarkedPhrase>you know</MarkedPhrase>.
              </h1>
              <p
                className={`lp-enter ${lead} mt-6 max-w-[46ch] sm:mt-8`}
                style={{ "--i": 1 } as React.CSSProperties}
              >
                Practise real board questions, see where every mark went, and get a weekly plan to win them back.
              </p>
              <div data-cta-zone className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Cta placement="hero" arrow>
                  {PRIMARY_CTA}
                </Cta>
                <Cta href="#demo" placement="hero" variant="secondary">
                  Mark a sample answer
                </Cta>
              </div>
              <p className="mt-4 text-[14px] text-ink-muted">
                {FREE_PLAN.credits} written answers marked free every week. No card needed.
              </p>
              <p className="mt-2 text-[14px] text-ink-muted">
                <Link href={SUBJECT_HUB_PATH} className="font-medium text-accent underline underline-offset-4">
                  {LIVE.guestMarking ? "Pick a past question" : "Browse past papers"}
                </Link>
                {LIVE.guestMarking ? " and get one answer marked before you sign up." : " by subject and year."}
              </p>
            </div>

            <div className="lp-enter min-w-0" style={{ "--i": 3 } as React.CSSProperties}>
              <HeroPreview />
            </div>
          </div>

          <dl className="mt-14 grid grid-cols-2 gap-x-6 gap-y-7 border-t border-rule pt-8 lg:mt-20 lg:grid-cols-4">
            {FACTS.map((f) => (
              <div key={f.label} className="flex flex-col-reverse justify-end gap-1">
                <dt className="text-[14px] leading-snug text-ink-muted">{f.label}</dt>
                <dd className="font-display text-[1.75rem] font-semibold tabular-nums tracking-[-0.02em] text-ink sm:text-4xl">
                  {f.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ─── Demo ────────────────────────────────────────────────────────── */}
        <section
          id="demo"
          aria-labelledby="demo-title"
          className="scroll-mt-20 border-t border-rule bg-surface py-20 sm:py-28"
        >
          <div className={container}>
            <div className="mb-10 sm:text-center">
              <h2 id="demo-title" data-rise="" className="lp-h2 text-balance">
                Would you give it full marks?
              </h2>
              <p data-rise="" className={`${lead} mt-4 max-w-[50ch] sm:mx-auto`}>
                Read the answer, guess its mark, then see how it scores. You don’t need to sign up.
              </p>
            </div>
            <ExaminerDemo />
          </div>
        </section>

        {/* ─── Problem and solution ────────────────────────────────────────── */}
        <MarksLost />

        {/* ─── Features ────────────────────────────────────────────────────── */}
        <section id="features" aria-labelledby="features-title" className="scroll-mt-20">
          <h2 id="features-title" className="sr-only">
            BoardEdge features
          </h2>

          <div className={`${container} py-20 sm:py-28 lg:py-36`}>
            <FeatureIntro title="Practise like it’s the real paper.">
              Type your answer or write it by hand. Do one question, or sit a whole paper.
            </FeatureIntro>
            <PracticeStudio photosLive={LIVE.photos} />
          </div>

          <div className="border-t border-rule bg-surface">
            <div className={`${container} py-20 sm:py-28 lg:py-36`}>
              <FeatureIntro title="Know what to fix first.">
                When time is short, start where you’re losing the most marks. BoardEdge finds those chapters and plans your
                week around them.
              </FeatureIntro>
              <LeakLab />
              <div data-cta-zone className="mt-10 flex sm:justify-center">
                <Cta placement="features" arrow className="w-full sm:w-auto">
                  Find where you lose marks
                </Cta>
              </div>
            </div>
          </div>

          <div className="border-t border-rule">
            <div className={`${container} py-20 sm:py-28 lg:py-36`}>
              <FeatureIntro title="Watch your marks come back.">
                Try an answer again and see what changed. Your progress is measured in marks, not hours or logins.
              </FeatureIntro>
              <RecoveryBoard />
            </div>
          </div>

          <div className="border-t border-rule bg-surface">
            <div className={`${container} py-20 sm:py-28 lg:py-36`}>
              <ParentReports live={LIVE.parentReports} />
            </div>
          </div>
        </section>

        {/* ─── Preparation journey ─────────────────────────────────────────── */}
        <section aria-labelledby="journey-title" className="border-t border-rule">
          <div className={`${container} py-20 sm:py-28 lg:py-36`}>
            <h2 id="journey-title" data-rise="" className="lp-h2 max-w-[18ch] text-balance">
              How one lost mark becomes a mark won back
            </h2>
            <div className="mt-12 sm:mt-16">
              <Journey />
            </div>
          </div>
        </section>

        {/* Renders nothing in production until social-proof.ts has real entries. */}
        <SocialProof />

        <Subjects />
        <Comparison />
        <Pricing />

        {/* ─── FAQ ─────────────────────────────────────────────────────────── */}
        <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 border-t border-rule">
          <div
            className={`${container} grid gap-x-20 gap-y-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:py-36`}
          >
            <div className="lg:sticky lg:top-28 lg:self-start">
              <h2 id="faq-title" data-rise="" className="lp-h2 max-w-[10ch] text-balance">
                Questions, answered
              </h2>
              <p data-rise="" className={`${lead} mt-5`}>
                Have another question? Email{" "}
                <a
                  href={`mailto:${SITE.email}`}
                  className="break-words font-medium text-ink underline decoration-accent decoration-2 underline-offset-4 hover:text-accent"
                >
                  {SITE.email}
                </a>
              </p>
            </div>
            <FaqAccordion items={FAQ_ITEMS} />
          </div>
        </section>

        {/* ─── Close ───────────────────────────────────────────────────────── */}
        <section data-cta-zone className="lp-ink" aria-labelledby="close-title">
          <div className={`${container} py-24 sm:py-32 lg:py-44`}>
            <h2 id="close-title" data-rise="" className="lp-h1 max-w-[15ch] text-balance">
              Find a lost mark today, not on results day.
            </h2>
            <p data-rise="" className={`${lead} mt-7 max-w-[48ch]`}>
              Choose a question, write your answer and see what to fix. It’s one less mistake to take into the exam.
            </p>
            <div data-rise="" className="mt-10 flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-center">
              <Cta placement="close" arrow>
                {PRIMARY_CTA}
              </Cta>
              <p className="text-[14px] text-ink-muted">{FREE_PLAN.credits} free credits a week. No card needed.</p>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter faqHref="#faq" />
      <MobileCtaBar />
    </div>
  );
}
