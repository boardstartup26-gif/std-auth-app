// A list of past-paper questions, each linking to its own page. Shared by the
// paper and chapter pages. Drawing questions are listed so the paper is shown
// as it was set, but have no link: they can't be marked yet.

import Link from "next/link";
import { numericFigures } from "@/lib/ui";
import { excerpt, marksLabel, questionPath, type PublicQuestion } from "@/lib/seo/questions";

export function QuestionList({
  subjectSlug,
  questions,
  showYear = false,
  length = 220,
}: {
  subjectSlug: string;
  questions: PublicQuestion[];
  showYear?: boolean;
  length?: number;
}) {
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
      {questions.map((q) => {
        const label = `${showYear ? `${q.year} · ` : ""}Question ${q.question_number}`;
        return (
          <li key={q.id} className="px-5 py-4">
            <p className={`flex flex-wrap gap-x-3 text-xs text-muted-foreground ${numericFigures}`}>
              <span className="font-semibold text-foreground">{label}</span>
              {q.marks !== null ? <span>{marksLabel(q.marks)}</span> : null}
              {!q.markable ? <span>Needs a drawing, so it can’t be marked here yet</span> : null}
            </p>
            {q.markable ? (
              <Link
                href={questionPath(subjectSlug, q)}
                prefetch={false}
                className="mt-1.5 block leading-relaxed text-foreground/90 underline decoration-border underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
              >
                {excerpt(q.question_text, length)}
              </Link>
            ) : (
              <p className="mt-1.5 leading-relaxed text-muted-foreground">{excerpt(q.question_text, length)}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
