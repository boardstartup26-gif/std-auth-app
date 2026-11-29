"use client";

// Feature 10: Parent Reports. A parent deciding whether to allow this mostly
// asks what it shares, so the control switches between what the weekly email
// includes and what it leaves out. Both lists restate
// src/lib/parent-report/content.ts and the opt-in page.
//
// `live` mirrors the server switches. While they're off, the section says so
// and describes the feature in the future tense.

import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { EVENTS } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { IllustrativeNote, StatusPill, lead } from "./parts";
import { TabList, TabPanel, pillList, pillTab } from "./Tabs";

type View = "shared" | "private";

const VIEWS: { id: View; content: string }[] = [
  { id: "shared", content: "What’s included" },
  { id: "private", content: "What stays private" },
];

const LISTS: Record<View, string[]> = {
  shared: [
    "How many answers you practised, and your marks",
    "The marks you won back by rewriting answers",
    "Your most common mistakes and weakest chapter",
  ],
  private: ["The answers you wrote", "Your examiner feedback", "Model answers"],
};

const FIGURES = [
  { value: "8", label: "answers practised" },
  { value: "17/24", label: "marks scored" },
  { value: "+2", label: "marks won back" },
];

export function ParentReports({ live }: { live: boolean }) {
  const [view, setView] = useState<View>("shared");

  return (
    <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
      <div>
        {live ? null : (
          <div className="mb-4">
            <StatusPill>Coming soon</StatusPill>
          </div>
        )}
        <h3 className="lp-h2 max-w-[14ch] text-balance">Fewer “how’s revision going?” chats.</h3>
        <p className={`${lead} mt-5 max-w-[48ch]`}>
          {live
            ? "Parent Reports give a parent a short progress update every Monday. They’re only sent if you invite your parent and they turn them on. They can stop them at any time."
            : "Parent Reports will give a parent a short progress update every Monday. They’ll only be sent if you invite your parent and they turn them on. They’ll be able to stop them at any time."}
        </p>
        <div className="mt-8 flex">
          <TabList
            base="parents"
            label="What a Parent Report covers"
            items={VIEWS}
            value={view}
            onSelect={(id) => {
              setView(id);
              track(EVENTS.LANDING_FEATURE_USED, { section: "parents", feature: id });
            }}
            className={pillList}
            tabClassName={pillTab}
          />
        </div>
        <TabPanel base="parents" active={view} className="mt-6 min-h-[8.5rem]">
          <ul key={view} className="space-y-3">
            {LISTS[view].map((item, i) => (
              <li
                key={item}
                className="lp-enter flex items-start gap-3 text-[15.5px] text-ink"
                style={{ "--i": i } as React.CSSProperties}
              >
                {view === "shared" ? (
                  <Check size={18} strokeWidth={2.5} className="mt-0.5 shrink-0 text-awarded" aria-hidden />
                ) : (
                  <Minus size={18} strokeWidth={2.5} className="mt-0.5 shrink-0 text-accent" aria-hidden />
                )}
                {item}
              </li>
            ))}
          </ul>
        </TabPanel>
      </div>

      <div data-rise="">
        <div className="lp-frame p-6 sm:p-9 lg:rotate-1">
          <p className="text-[13.5px] text-ink-muted">Weekly summary for parents</p>
          <p className="lp-h3 mt-2">This week’s practice</p>
          <dl className="mt-6 grid grid-cols-3 gap-4 border-y border-rule py-5">
            {FIGURES.map((f) => (
              <div key={f.label} className="flex flex-col-reverse justify-end gap-1">
                <dt className="text-[13px] leading-snug text-ink-muted">{f.label}</dt>
                <dd className="font-display text-[1.75rem] font-semibold tabular-nums leading-none tracking-[-0.02em] text-ink sm:text-4xl">
                  {f.value}
                </dd>
              </div>
            ))}
          </dl>
          <dl className="mt-5 space-y-3 text-[14.5px]">
            <div className="flex justify-between gap-6">
              <dt className="text-ink-muted">Most common mistake</dt>
              <dd className="text-right font-medium text-ink">Scheme point not made</dd>
            </div>
            <div className="flex justify-between gap-6">
              <dt className="text-ink-muted">Weakest chapter</dt>
              <dd className="text-right font-medium text-ink">Light (Physics)</dd>
            </div>
            <div className="flex justify-between gap-6">
              <dt className="text-ink-muted">Board plan</dt>
              <dd className="text-right font-medium text-ink">2 of 3 tasks done</dd>
            </div>
          </dl>
        </div>
        <div className="mt-6">
          <IllustrativeNote>Example summary with illustrative data.</IllustrativeNote>
        </div>
      </div>
    </div>
  );
}
