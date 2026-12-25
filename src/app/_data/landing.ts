// Facts and FAQ copy for the landing page. Limits come from the constants the
// app enforces and coverage from the subject registry, so neither can drift
// from the product. FAQ_ITEMS feeds both the visible accordion and the
// FAQPage structured data.
//
// Server-only: it reads server switches. Pass values from here to client
// components as props.

import {
  CREDIT_COST_OBJECTIVE,
  CREDIT_COST_SUBJECTIVE,
  REFERRAL_QUALIFY_AT,
  REFERRAL_WEEKLY_BONUS,
  WEEKLY_CREDIT_LIMIT,
} from "@/lib/constants";
import { guestMarkingEnabled } from "@/lib/guest-marking/service";
import { canGradePhotos } from "@/lib/evaluation/providers";
import { parentConsentFlowEnabled } from "@/lib/parent-consent/service";
import { parentReportsLive } from "@/lib/parent-report/service";
import { SUBJECT_PAGES, corpusTotals } from "@/lib/seo/content/subjects";

const totals = corpusTotals();

export const CORPUS = {
  questions: totals.questions.toLocaleString("en-IN"),
  subjects: SUBJECT_PAGES.map((s) => s.name),
  // A span, not a claim of every year: 2021 was cancelled and 2022 ran as two
  // semesters. The FAQ and the subject pages list the years one by one.
  years: `${totals.years[0]}–${totals.years[totals.years.length - 1]}`,
};

/**
 * Features that sit behind a server switch, read when the page is built. The
 * page is static, so changing one needs a redeploy (as Vercel env changes do
 * anyway).
 *
 * Parent Reports need both switches: only a parent who has confirmed consent
 * can get them, and no new parent can confirm while the consent flow is off.
 */
export const LIVE = {
  photos: canGradePhotos(),
  parentReports: parentReportsLive() && parentConsentFlowEnabled(),
  /** One marked answer without an account, on the public question pages. */
  guestMarking: guestMarkingEnabled(),
};

export const FREE_PLAN = {
  credits: WEEKLY_CREDIT_LIMIT,
  writtenCost: CREDIT_COST_SUBJECTIVE,
  objectiveCost: CREDIT_COST_OBJECTIVE,
  referralBonus: REFERRAL_WEEKLY_BONUS,
  referralAnswers: REFERRAL_QUALIFY_AT,
};

export const FAQ_ITEMS = [
  {
    question: "Is BoardEdge free?",
    answer: `Yes. Every student gets ${WEEKLY_CREDIT_LIMIT} free credits a week. Marking a written answer uses ${CREDIT_COST_SUBJECTIVE} credit, and objective questions don’t use any. There is no paid plan right now, and we don’t ask for payment details. Credits come back seven days after you use them.`,
  },
  {
    question: "How does BoardEdge evaluate my answers?",
    answer:
      "You choose a past-paper question and write your answer. AI marks it against the official CISCE marking scheme stored for that exact question. You see the marks awarded, which scheme points you made or missed, any conceptual errors, examiner-style feedback and a model answer. Objective questions are checked against the answer key without AI.",
  },
  {
    question: "How accurate is the marking?",
    answer:
      "Written answers are marked by AI using only that question’s scheme, and the total can’t go above the marks for the question. Where possible, each awarded point quotes the words in your answer that earned it, so you can check the decision yourself. AI can still make mistakes, and BoardEdge marks are for practice. They aren’t official CISCE marks or a prediction of your board result.",
  },
  {
    question: "Why not just ask ChatGPT or another AI chatbot?",
    answer:
      "Unless you find and paste in the right marking scheme, a general chatbot has to guess what earns marks. BoardEdge already has the official scheme for every question it offers. It marks against that scheme, then uses the marks you lose to build your Leakage Map, Fix List and weekly plan.",
  },
  {
    question: "Which subjects and years are available?",
    answer: `Nine subjects: Physics, Chemistry, Biology, Geography, History & Civics, Economics, Environmental Science, English Language and English Literature. There are ${totals.questions.toLocaleString("en-IN")} past-paper questions from 2018, 2019, 2020, 2023, 2024 and 2025, plus the 2026 Economics, Environmental Science and English Language papers. Not every subject has every year, so each subject page lists its own. Every question has its official marking scheme.`,
  },
  {
    question: "Can I submit handwritten answers?",
    answer: LIVE.photos
      ? "Yes. Take a photo of up to three pages for each answer. BoardEdge shows you what it read, so you can correct any mistakes before you see your marks. It uses one credit, the same as a typed answer, and we don’t keep your photos."
      : "Photo marking is built but paused at the moment, so please type your answers for now. When it’s on, you can photograph up to three pages and correct anything BoardEdge misread before you see your marks.",
  },
  {
    question: "Are the questions AI-generated? Can I add my own?",
    answer:
      "The questions aren’t AI-generated. Every question, including those in your practice papers, comes from a real ICSE past paper. You can’t add your own questions yet, because BoardEdge needs an official marking scheme to mark against.",
  },
  {
    question: "Can it mark diagrams and map work?",
    answer:
      "No. BoardEdge can’t mark questions that need you to draw something. If only part of a question needs a drawing, it marks the written part and tells you what it couldn’t assess.",
  },
  {
    question: "Who sees my answers?",
    answer:
      "Other students can’t see them, and we don’t sell your data or show ads. Written answers go to our AI provider to be marked, without your name or email attached. You can delete your account, along with your answers, at any time. The Privacy Policy has the full details.",
  },
  {
    question: "Is BoardEdge for Class 9 or ISC students?",
    answer:
      "BoardEdge is built for ICSE Class 10. All its questions and marking schemes come from the Class 10 board exams. We don’t cover Class 9, ISC or other boards yet.",
  },
];
