"use client";

// Features 1–3: answer evaluation, handwritten answers and practice papers.
// The tabs carry each feature's benefit as visible text, so it can be read
// (and crawled) without opening anything. The preview beside them changes.
//
// The previews follow the real flows: a photo becomes a transcript the
// student checks before any marks appear (evaluate/_components/
// HandwrittenAnswer.tsx), and the paper sizes are the builder's own presets.

import { useEffect, useRef, useState } from "react";
import { Camera, Check, PenLine, ScrollText, X } from "lucide-react";
import { DEMO_SAMPLES } from "@/app/_data/demo";
import { EVENTS } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { LENGTH_PRESETS, SET_TYPES } from "@/lib/practice-sets/constants";
import { RollingNumber, useInView, useReducedMotion } from "./motion";
import { IllustrativeNote, QuestionTag, ScoreRing, StatusPill } from "./parts";
import { TabList, TabPanel } from "./Tabs";

type Feature = "evaluation" | "handwriting" | "papers";

const opt =
  "min-h-11 cursor-pointer rounded-xl border px-4 text-[14.5px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const optState = (on: boolean) =>
  on ? "border-accent bg-accent-subtle text-ink" : "border-rule bg-surface text-ink-muted hover:border-ink/40 hover:text-ink";

// ─── Answer evaluation ───────────────────────────────────────────────────────

const civics = DEMO_SAMPLES.find((s) => s.kind === "recorded") ?? DEMO_SAMPLES[0];
// Short labels for this preview. The full scheme points are in the demo above.
const CIVICS_POINTS = ["Who belongs to each body", "How often each one meets", "Whom the Prime Minister must consult"];

function EvaluationPreview() {
  const [open, setOpen] = useState(2);
  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <QuestionTag {...civics} />
          <p className="mt-2 max-w-[34ch] text-[15px] font-semibold leading-snug text-ink">{civics.question}</p>
        </div>
        <ScoreRing awarded={civics.awarded} total={civics.total} delay={300} />
      </div>
      <ul className="mt-6 divide-y divide-rule border-y border-rule">
        {civics.points.map((p, i) => {
          const awarded = p.status === "awarded";
          const isOpen = open === i;
          return (
            <li key={p.point} className="lp-enter" style={{ "--i": i + 1 } as React.CSSProperties}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`studio-point-${i}`}
                onClick={() => setOpen(isOpen ? -1 : i)}
                className="flex min-h-13 w-full cursor-pointer items-center gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className={awarded ? "text-awarded" : "text-accent"}>
                  {awarded ? (
                    <Check size={18} strokeWidth={2.75} aria-label="Awarded" />
                  ) : (
                    <X size={18} strokeWidth={2.75} aria-label="Missed" />
                  )}
                </span>
                <span className="flex-1 text-[14.5px] font-medium text-ink">{CIVICS_POINTS[i]}</span>
                <span className="text-sm font-semibold tabular-nums text-ink-muted">{awarded ? "1/1" : "0/1"}</span>
              </button>
              <div id={`studio-point-${i}`} hidden={!isOpen} className="pb-4 pl-[1.875rem] text-[14px] leading-relaxed">
                <p className="text-ink-muted">{awarded ? "Earned by these words:" : p.why}</p>
                <p className="mt-1.5 text-ink">{awarded ? `“${p.quote}”` : `The scheme wanted: ${p.point}`}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[12.5px] text-ink-muted">A real BoardEdge evaluation, saved earlier. Tap a point to see why.</p>
    </div>
  );
}

// ─── Handwritten answers ─────────────────────────────────────────────────────

const PAGE_TEXT = "Transpiration helps in the ascent of sap and has a cooling effect on the plant.";
const [BEFORE_WORD, AFTER_WORD] = PAGE_TEXT.split("ascent");

function HandwritingPreview() {
  const [stage, setStage] = useState<"photo" | "reading" | "check" | "ready">("photo");
  const reduced = useReducedMotion();

  useEffect(() => {
    if (stage !== "reading") return;
    const timer = window.setTimeout(() => setStage("check"), 1800);
    return () => window.clearTimeout(timer);
  }, [stage]);

  function read() {
    setStage(reduced ? "check" : "reading");
    track(EVENTS.LANDING_FEATURE_USED, { section: "practice", feature: "handwriting_read" });
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border border-rule bg-bg p-5">
        <div className="lp-script border-l-2 border-accent/50 pl-4">
          <p className="lp-hand -rotate-[0.6deg] text-lg text-ink">{PAGE_TEXT}</p>
        </div>
        {stage === "reading" ? (
          <span
            aria-hidden
            className="lp-scan absolute inset-x-0 top-0 h-0.5 bg-accent"
            style={{ "--scan": "8.5rem" } as React.CSSProperties}
          />
        ) : null}
      </div>

      <div className="mt-5 min-h-[14.5rem]" aria-live="polite">
        {stage === "photo" || stage === "reading" ? (
          <>
            <p className="text-[15px] font-semibold text-ink">Your page</p>
            <p className="mt-1 text-[14.5px] leading-relaxed text-ink-muted">
              Write on paper, as you will in the exam, then take a photo. You can add up to three pages for each answer.
            </p>
            <button
              type="button"
              onClick={read}
              disabled={stage === "reading"}
              className="mt-5 inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl bg-ink px-5 text-[15px] font-medium text-bg transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-60"
            >
              <Camera size={17} aria-hidden />
              {stage === "reading" ? "Reading the page…" : "Read this sample page"}
            </button>
          </>
        ) : (
          <>
            <p className="text-[15px] font-semibold text-ink">Check what we read</p>
            <p className={`mt-2 rounded-xl border border-rule bg-surface p-4 text-[15px] leading-relaxed text-ink ${stage === "check" ? "lp-wipe" : ""}`}>
              {BEFORE_WORD}
              <span
                className={`rounded px-1 font-medium ${stage === "check" ? "bg-withheld-subtle" : "bg-awarded-subtle"}`}
              >
                ascent{stage === "check" ? " [?]" : ""}
              </span>
              {AFTER_WORD}
            </p>
            {stage === "check" ? (
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
                <p className="text-[14.5px] text-ink-muted">We’re not sure about one word. Is it “ascent”?</p>
                <button type="button" onClick={() => setStage("ready")} className={`${opt} ${optState(true)}`}>
                  Yes, that’s right
                </button>
              </div>
            ) : (
              <p className="lp-enter mt-4 text-[14.5px] leading-relaxed text-ink-muted">
                <span className="font-semibold text-awarded">Ready to mark.</span> You only see your marks after you’ve
                checked the text, and we don’t keep your photos.{" "}
                <button
                  type="button"
                  onClick={() => setStage("photo")}
                  className="cursor-pointer rounded font-medium text-ink underline underline-offset-4 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                >
                  Show me again
                </button>
              </p>
            )}
          </>
        )}
      </div>
      <IllustrativeNote>Sample page. No photo is taken or uploaded here.</IllustrativeNote>
    </div>
  );
}

// ─── Practice papers ─────────────────────────────────────────────────────────

const PRESETS = [
  { id: "quick", label: "Quick" },
  { id: "standard", label: "Standard" },
] as const;

const TYPE_TINT = { objective: "bg-rule", short: "bg-accent/45", long: "bg-accent" } as const;

function PaperPreview() {
  const [length, setLength] = useState<"quick" | "standard">("standard");
  const counts = LENGTH_PRESETS[length];
  const total = counts.objective + counts.short + counts.long;
  const credits = counts.short + counts.long;

  return (
    <div>
      <p className="text-[15px] font-semibold text-ink">Choose a length</p>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={length === p.id}
            onClick={() => {
              setLength(p.id);
              track(EVENTS.LANDING_FEATURE_USED, { section: "practice", feature: `paper_${p.id}` });
            }}
            className={`${opt} ${optState(length === p.id)}`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="mt-6 flex items-baseline justify-between gap-4" aria-live="polite">
        <p className="font-display text-4xl font-semibold tabular-nums tracking-[-0.02em] text-ink">
          <RollingNumber value={total} /> <span className="text-xl font-normal text-ink-muted">questions</span>
        </p>
        <p className="text-right text-[14px] tabular-nums text-ink-muted">up to {credits} credits</p>
      </div>

      <ul className="mt-5 space-y-4">
        {SET_TYPES.map((t) => (
          <li key={t.key}>
            <div className="flex items-baseline justify-between gap-4 text-[14px]">
              <span className="font-medium text-ink">
                {t.label}
                {t.key === "objective" ? <span className="font-normal text-ink-muted"> (no credits)</span> : null}
              </span>
              <span className="font-semibold tabular-nums text-ink">{counts[t.key]}</span>
            </div>
            <div className="mt-2 flex h-5 gap-1" aria-hidden>
              {Array.from({ length: counts[t.key] }, (_, i) => (
                <span
                  key={`${length}-${i}`}
                  className={`lp-enter w-full max-w-8 rounded ${TYPE_TINT[t.key]}`}
                  style={{ "--i": i / 2 } as React.CSSProperties}
                />
              ))}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-6 border-t border-rule pt-4 text-[12.5px] leading-relaxed text-ink-muted">
        Custom papers let you set the number of questions and total marks. The mix depends on the questions each subject
        has.
      </p>
    </div>
  );
}

// ─── Section ─────────────────────────────────────────────────────────────────

const FEATURES: { id: Feature; icon: typeof PenLine; name: string; benefit: string }[] = [
  {
    id: "evaluation",
    icon: PenLine,
    name: "AI answer evaluation",
    benefit: "See which of your points earned marks, and which the examiner would still be looking for.",
  },
  {
    id: "handwriting",
    icon: Camera,
    name: "Handwritten answer scanning",
    benefit: "Practise with pen and paper, as you will in the exam. Take a photo, check the text, then see your marks.",
  },
  {
    id: "papers",
    icon: ScrollText,
    name: "Question Set Generator",
    benefit: "Build a practice paper from real ICSE questions. Choose the chapters, length and difficulty, then get it all marked.",
  },
];

export function PracticeStudio({ photosLive }: { photosLive: boolean }) {
  const [feature, setFeature] = useState<Feature>("evaluation");
  const root = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  // Holds the first preview's entrance until it can be seen.
  const seen = useInView(root, { once: true });

  function choose(id: Feature) {
    setFeature(id);
    track(EVENTS.LANDING_FEATURE_USED, { section: "practice", feature: id });
    // Stacked layout: the preview can be below the fold, so a tap would seem
    // to do nothing. `nearest` doesn't move the page if it's already in view.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() =>
        preview.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" }),
      );
    }
  }

  return (
    <div ref={root} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-14">
      <TabList
        base="practice"
        label="Practice features"
        vertical
        value={feature}
        onSelect={choose}
        className="flex flex-col"
        tabClassName={(selected) =>
          `group border-l-2 py-5 pl-5 text-left transition-colors sm:pl-7 ${
            selected ? "border-accent" : "border-rule hover:border-ink/40"
          }`
        }
        items={FEATURES.map(({ id, icon: Icon, name, benefit }) => {
          const selected = id === feature;
          return {
            id,
            content: (
              <>
                <span className="flex items-baseline gap-3">
                  <Icon
                    size={20}
                    strokeWidth={1.75}
                    className={`shrink-0 translate-y-0.5 transition-colors ${selected ? "text-accent" : "text-ink-muted"}`}
                    aria-hidden
                  />
                  <span
                    className={`font-display text-xl font-semibold tracking-[-0.01em] transition-colors sm:text-2xl ${
                      selected ? "text-ink" : "text-ink-muted group-hover:text-ink"
                    }`}
                  >
                    {name}
                  </span>
                </span>
                {id === "handwriting" && !photosLive ? (
                  <span className="mt-2 block">
                    <StatusPill>Paused for now</StatusPill>
                  </span>
                ) : null}
                <span className="mt-2 block max-w-[46ch] text-[15px] leading-relaxed text-ink-muted">{benefit}</span>
              </>
            ),
          };
        })}
      />

      {/* scroll-mb clears the phone action bar. */}
      <div ref={preview} className="scroll-mb-28 scroll-mt-24 self-start">
        <TabPanel base="practice" active={feature} className="lp-frame min-h-[30rem] p-5 sm:p-8">
          <div key={`${feature}-${seen}`} className="lp-enter">
            {feature === "evaluation" ? <EvaluationPreview /> : null}
            {feature === "handwriting" ? <HandwritingPreview /> : null}
            {feature === "papers" ? <PaperPreview /> : null}
          </div>
        </TabPanel>
      </div>
    </div>
  );
}
