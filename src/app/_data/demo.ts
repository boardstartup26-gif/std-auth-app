// The sample answers behind the landing page's "be the examiner" demo and its
// product previews. Everything is precomputed: the page makes no model call.
//
// Two kinds of sample, and the page labels which is which:
//   • "recorded" — a real evaluation BoardEdge returned, saved in
//     src/lib/data/act2-showcase.json (see ./showcase.ts and
//     scripts/validate-showcase.py).
//   • "prepared" — a real past-paper question with its stored scheme, and a
//     sample answer we wrote and marked by hand against that scheme. Not a
//     student's answer and not model output. `source` comments name the file
//     to check against before editing one.
//
// Every rewrite is ours too, and is labelled that way.
//
// Quotes are found with indexOf, never hand-counted offsets, and a quote that
// isn't in the answer throws at build time instead of rendering a wrong
// highlight.

import { SHOWCASE_EVAL } from "./showcase";

export interface DemoPoint {
  point: string;
  status: "awarded" | "missed";
  /** Verbatim from the answer: what earned the mark, or where it was lost. */
  quote: string | null;
  /** One line on why, for a missed point. */
  why?: string;
}

export interface DemoSample {
  id: string;
  tab: string;
  subject: string;
  year: number;
  questionNumber: string;
  question: string;
  kind: "recorded" | "prepared";
  answer: string;
  total: number;
  awarded: number;
  points: DemoPoint[];
  /** The scheme's own words that the answer left out. */
  missingTerms: string[];
  feedback: string;
  modelAnswer: string;
  modelAnswerSource: "verified" | "ai_generated";
  tip: string;
  rewrite: { answer: string; added: string[] };
}

const recorded = SHOWCASE_EVAL;

const SAMPLES: DemoSample[] = [
  // source: boardedge-data/biology/extracted/BioPPA-25_marking_scheme.json, 6(iii)
  {
    id: "biology-2025-6iii",
    tab: "Biology",
    subject: "Biology",
    year: 2025,
    questionNumber: "6(iii)",
    question:
      "Ahmed had a severe throat infection. After a few days he developed an earache too. What could be the reason for the pain in his ears? Explain.",
    kind: "prepared",
    answer:
      "The ear and the throat are connected to each other by a tube. Germs from his throat infection travelled up to his ear and infected it, which caused the pain.",
    total: 2,
    awarded: 1,
    points: [
      {
        point: "The ear and throat are connected by the Eustachian tube.",
        status: "missed",
        quote: "connected to each other by a tube",
        why: "The idea is right, but the scheme gives this mark for naming the tube.",
      },
      {
        point: "Germs travel from the throat to the ear and cause the earache.",
        status: "awarded",
        quote: "Germs from his throat infection travelled up to his ear and infected it",
      },
    ],
    missingTerms: ["Eustachian tube"],
    feedback:
      "You explained how the infection spread, and that earns its mark. “A tube” doesn’t earn the other one: name the Eustachian tube.",
    modelAnswer:
      "The ear and throat are connected by the Eustachian tube. During a throat infection, germs/pathogens can travel through the Eustachian tube from the throat to the middle ear, causing infection and resulting in earache.",
    modelAnswerSource: "verified",
    tip: "In Biology, name the structure. When you write “a tube” or “a part”, stop and check whether it has a proper name.",
    rewrite: {
      answer:
        "The ear and the throat are connected by the Eustachian tube. Germs from his throat infection travelled through this tube to his ear and infected it, which caused the pain.",
      added: ["Eustachian tube"],
    },
  },

  // source: src/lib/data/act2-showcase.json (a real evaluation, saved)
  {
    id: "civics-2024-4i",
    tab: "Civics",
    subject: recorded.subject,
    year: recorded.year,
    questionNumber: recorded.question_number,
    question: recorded.question_text,
    kind: "recorded",
    answer: recorded.student_answer_text,
    total: recorded.total_marks,
    awarded: recorded.marks_awarded,
    points: recorded.marking_points.map((p) => {
      const awarded = p.status === "awarded";
      return {
        point: p.point,
        status: awarded ? ("awarded" as const) : ("missed" as const),
        // The missed point has no matched_text. This is the sentence the
        // recorded conceptual error quotes.
        quote:
          p.matched_text ??
          "The Cabinet advises the President directly, whereas the Council of Ministers does not advise the President",
        why: awarded
          ? undefined
          : "The third point gets the Constitution the wrong way round, so this scheme point was never made.",
      };
    }),
    missingTerms: ["below Cabinet rank", "always consults Cabinet ministers", "bind all ministers"],
    feedback: recorded.examiner_feedback,
    modelAnswer: recorded.model_answer,
    modelAnswerSource: recorded.model_answer_source,
    tip: recorded.improvement_tips[0],
    rewrite: {
      answer:
        "The Council of Ministers is a larger body consisting of all categories of ministers, including Cabinet Ministers, Ministers of State and Deputy Ministers, whereas the Cabinet is a smaller group of senior ministers holding important portfolios. The Cabinet meets frequently to decide important government policies, while the entire Council of Ministers rarely meets as one body. The Prime Minister may or may not consult ministers below Cabinet rank, but always consults Cabinet ministers, whose decisions bind all ministers.",
      added: [
        "The Prime Minister may or may not consult ministers below Cabinet rank, but always consults Cabinet ministers, whose decisions bind all ministers.",
      ],
    },
  },

  // source: boardedge-data/geography/extracted/GeoPPA-24_marking_scheme.json, 4(i)
  {
    id: "geography-2024-4i",
    tab: "Geography",
    subject: "Geography",
    year: 2024,
    questionNumber: "4(i)",
    question: "‘Himalayas act as a climatic divide.’ Justify the statement giving two reasons.",
    kind: "prepared",
    answer:
      "The Himalayas block the cold winds coming from Siberia, so India stays warm. They are also very high mountains, so they affect the rainfall in India.",
    total: 2,
    awarded: 1,
    points: [
      {
        point: "The Himalayas block the cold northern (Siberian) winds, keeping the subcontinent warm.",
        status: "awarded",
        quote: "The Himalayas block the cold winds coming from Siberia, so India stays warm.",
      },
      {
        point: "They stop the monsoon winds and make them bring rain across the country.",
        status: "missed",
        quote: "they affect the rainfall in India",
        why: "“Affect the rainfall” doesn’t say what happens. The scheme wants the monsoon winds being stopped.",
      },
    ],
    missingTerms: ["intercept the monsoons", "cold and dry to the north", "warm and humid to the south"],
    feedback:
      "Your first reason is exact and earns its mark. The second says that rainfall is affected, but not how: say that the mountains stop the monsoon winds and make them bring rain.",
    modelAnswer:
      "The Himalayas act as a climatic divide because they block the cold Siberian winds from entering the Indian subcontinent, keeping it warm. They also intercept the monsoon winds, forcing them to shed rainfall across the country, while the region north of the Himalayas remains cold and dry.",
    modelAnswerSource: "verified",
    tip: "Replace “affects” with what actually happens: the cause, then the effect, then the place.",
    rewrite: {
      answer:
        "The Himalayas block the cold winds coming from Siberia, so India stays warm. They also intercept the monsoon winds and force them to bring rain across India, so it is cold and dry to the north and warm and humid to the south.",
      added: [
        "intercept the monsoon winds and force them to bring rain across India, so it is cold and dry to the north and warm and humid to the south",
      ],
    },
  },
];

// ─── Highlighting ────────────────────────────────────────────────────────────

export interface AnswerRun {
  text: string;
  /** Index into the list of quotes this run came from; null for plain text. */
  mark: number | null;
}

/** Splits `text` into plain and marked runs, one marked run per quote. */
export function markRuns(text: string, quotes: (string | null)[]): AnswerRun[] {
  const spans = quotes
    .map((quote, mark) => ({ quote, mark }))
    .filter((q): q is { quote: string; mark: number } => q.quote !== null)
    .map(({ quote, mark }) => ({ start: text.indexOf(quote), length: quote.length, mark }))
    .sort((a, b) => a.start - b.start);

  const runs: AnswerRun[] = [];
  let cursor = 0;
  for (const { start, length, mark } of spans) {
    if (start < cursor) throw new Error(`Demo quote missing or overlapping: "${quotes[mark]}"`);
    if (start > cursor) runs.push({ text: text.slice(cursor, start), mark: null });
    runs.push({ text: text.slice(start, start + length), mark });
    cursor = start + length;
  }
  if (cursor < text.length) runs.push({ text: text.slice(cursor), mark: null });
  return runs;
}

// Fails the build, not the visitor, if an edit breaks a quote or a total.
for (const s of SAMPLES) {
  markRuns(s.answer, s.points.map((p) => p.quote));
  markRuns(s.rewrite.answer, s.rewrite.added);
  const earned = s.points.filter((p) => p.status === "awarded").length;
  if (earned !== s.awarded || s.points.length !== s.total) {
    throw new Error(`Demo sample ${s.id}: its points don’t add up to ${s.awarded}/${s.total}`);
  }
}

export const DEMO_SAMPLES: readonly DemoSample[] = SAMPLES;
