// What is free, and where the limits are. The limits come from the constants
// the app enforces, so this can't promise more than the product gives.
//
// No paid plan exists, so none is priced or hinted at here.

import { Check } from "lucide-react";
import { FREE_PLAN, LIVE } from "@/app/_data/landing";
import { LENGTH_PRESETS } from "@/lib/practice-sets/constants";
import { Cta, PRIMARY_CTA } from "./Cta";
import { container, lead } from "./parts";

const { credits, writtenCost, referralBonus, referralAnswers } = FREE_PLAN;

const paperCredits = (p: keyof typeof LENGTH_PRESETS) =>
  (LENGTH_PRESETS[p].short + LENGTH_PRESETS[p].long) * writtenCost;

// One way to spend a week's credits. Any remainder is single answers.
const standard = paperCredits("standard");
const quick = paperCredits("quick");
const SPEND = [
  { credits: standard, label: "One Standard practice paper", tint: "bg-accent" },
  { credits: quick, label: "One Quick practice paper", tint: "bg-accent/55" },
  { credits: credits - standard - quick, label: "Single written answers", tint: "bg-accent/25" },
];
const DOTS = SPEND.flatMap((s) => Array.from({ length: s.credits }, () => s.tint));

const INCLUDED = [
  "All nine subjects",
  LIVE.photos ? "Typed and handwritten answers" : "Marking for typed answers",
  "Practice papers and Fix Lists",
  "Leakage Map, weekly plan and progress tracking",
];

export function Pricing() {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-20 border-t border-rule bg-surface">
      <div
        className={`${container} grid grid-cols-1 gap-x-20 gap-y-14 py-20 sm:py-28 lg:grid-cols-2 lg:items-center lg:py-36`}
      >
        <div>
          <h2 id="pricing-title" data-rise="" className="lp-h2">
            <span className="block">Free to use.</span> <span className="block">No card needed.</span>
          </h2>
          <p data-rise="" className={`${lead} mt-5 max-w-[48ch]`}>
            You get {credits} credits a week, and each written answer uses {writtenCost}. Objective questions don’t use any
            credits. There’s no paid plan right now.
          </p>

          <div data-rise="" className="mt-10">
            <p className="text-[15px] font-semibold text-ink">One way to use your {credits} credits</p>
            <div className="mt-4 grid max-w-md grid-cols-10 gap-1.5" aria-hidden>
              {DOTS.map((tint, i) => (
                <span key={i} className={`aspect-square rounded-md ${tint}`} />
              ))}
            </div>
            <ul className="mt-5 space-y-2.5 text-[15px]">
              {SPEND.map((s) => (
                <li key={s.label} className="flex max-w-md items-center gap-3">
                  <span aria-hidden className={`h-3.5 w-3.5 shrink-0 rounded-sm ${s.tint}`} />
                  <span className="flex-1 text-ink">{s.label}</span>
                  <span className="tabular-nums text-ink-muted">
                    {s.credits}
                    <span className="sr-only"> credits</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-5 max-w-md text-[13.5px] leading-relaxed text-ink-muted">
              Papers use credits only for the written answers you attempt. Paper sizes can vary by subject.
            </p>
          </div>
        </div>

        <div data-rise="" className="rounded-3xl border-2 border-ink bg-bg p-5 sm:p-10">
          <p className="text-[17px] font-semibold text-ink">Free plan</p>
          <p className="mt-3 flex items-baseline gap-3">
            <span className="font-display text-7xl font-semibold tracking-[-0.04em] text-ink sm:text-8xl">₹0</span>
            <span className="text-[15px] text-ink-muted">No payment details needed</span>
          </p>
          <ul className="mt-8 space-y-3.5">
            {[`${credits} written answers marked a week`, "Objective questions without using credits", ...INCLUDED].map(
              (item) => (
                <li key={item} className="flex items-start gap-3 text-[16px] text-ink">
                  <Check size={19} strokeWidth={2.5} className="mt-0.5 shrink-0 text-awarded" aria-hidden />
                  {item}
                </li>
              ),
            )}
          </ul>
          <div data-cta-zone className="mt-9">
            <Cta placement="pricing" className="w-full">
              {PRIMARY_CTA}
            </Cta>
          </div>
          <p className="mt-5 text-[14px] leading-relaxed text-ink-muted">
            Want more? Invite a friend. Once they’ve had {referralAnswers} written answers marked, you each get{" "}
            {referralBonus} extra credits every week. Referral limits apply.
          </p>
        </div>
      </div>
    </section>
  );
}
