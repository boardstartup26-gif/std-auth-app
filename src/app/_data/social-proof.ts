// Social proof for the landing page. Everything the section can show is edited
// here, and nothing here may be invented.
//
// ─── To change a testimonial ─────────────────────────────────────────────────
// Edit an entry in TESTIMONIALS, or use `null` to empty its slot:
//
//   {
//     quote: "Their words. Trim them or fix typos, nothing more.",
//     name: "First name or initials",   // optional
//     detail: "Class 10, Kolkata",      // optional
//     permission: "WhatsApp, 2 Dec 2026; parent agreed the same day", // optional
//   },
//
// Only add a quote when the student (and, if they are under 18, a parent or
// guardian) has agreed to it being public, and to the name if there is one.
// Without a name, the quote is shown with no attribution. `permission` is your
// record of that agreement. It is never rendered.
//
// There are exactly four slots. Production shows only the filled ones, and
// drops the whole section when nothing in this file is filled. `npm run dev`
// shows the empty slots as dashed placeholders, so you can see the layout.
//
// ─── To show a student count ─────────────────────────────────────────────────
// Set STUDENT_COUNT from a figure you have checked. Leave out your own, test,
// friends' and other-class accounts, and round down. Example:
//
//   { value: 250, label: "ICSE students have had answers marked", checkedOn: "2026-12-01" }

export interface Testimonial {
  quote: string;
  name?: string;
  detail?: string;
  /** How and when permission was given. Internal record only. */
  permission?: string;
}

type Slot = Testimonial | null;

// Supplied by the founder on 30 November 2026, without names. One typo was
// fixed ("wwnd" to "and" in the second), and "ai" became "AI" in the third.
// The founder supplied the first quote's wording, name and score on
// 31 December 2026.
export const TESTIMONIALS: readonly [Slot, Slot, Slot, Slot] = [
  {
    quote:
      "It corrected each and every one of my errors. The feedback is phenomenal for ICSE standards, as it gives you conceptual clarity for your mistake as well as points out the keywords to be used!",
    name: "Sohom Banerjee",
    detail: "ICSE 2026 · 97% overall",
    permission: "Founder confirmed on 31 December 2026 that the student and a parent or guardian agreed",
  },
  {
    quote:
      "The tool successfully caught that I missed a point and specified that point with keywords. The tool is worth it.",
  },
  { quote: "The AI is absolutely right" },
  { quote: "The progress features are actually beneficial in my studies. Great app!" },
];

export interface VerifiedCount {
  value: number;
  label: string;
  /** YYYY-MM-DD the figure was last checked. */
  checkedOn: string;
}

// The cast keeps the type as a union while the value is null.
export const STUDENT_COUNT = null as VerifiedCount | null;
