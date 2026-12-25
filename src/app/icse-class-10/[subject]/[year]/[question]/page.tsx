// /icse-class-10/[subject]/[year]/[question] — one past-paper question with an
// answer box. A visitor can have one answer marked without an account.
//
// No answer key, scheme or model answer is on this page or in its data: they
// appear only in the reply to an answer that has been marked.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { numericFigures, sectionLabel } from "@/lib/ui";
import { Breadcrumbs, PublicShell } from "@/app/_components/PublicShell";
import { guestMarkingEnabled } from "@/lib/guest-marking/service";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { JsonLd, breadcrumbNode, webPageNode } from "@/lib/seo/json-ld";
import { SUBJECT_HUB_PATH, getSubjectPage, subjectPath, type SubjectPage } from "@/lib/seo/content/subjects";
import {
  chapterPath,
  chapterWord,
  excerpt,
  getSubjectQuestions,
  hasChapterPage,
  mainNumber,
  marksLabel,
  paperPath,
  questionPath,
  type PublicQuestion,
} from "@/lib/seo/questions";
import { QuestionList } from "../../_components/QuestionList";
import { QuestionWorkspace } from "./_components/QuestionWorkspace";

type Params = { params: Promise<{ subject: string; year: string; question: string }> };

export const revalidate = 604800;

export function generateStaticParams() {
  return [];
}

async function load(params: Params["params"]) {
  const { subject, year, question } = await params;
  const page = getSubjectPage(subject);
  if (!page || !/^20\d\d$/.test(year)) return null;
  const all = await getSubjectQuestions(page);
  const paper = all.filter((q) => q.year === Number(year) && q.markable);
  const index = paper.findIndex((q) => q.slug === question);
  return index < 0 ? null : { page, all, paper, index, q: paper[index] };
}

function describe(page: SubjectPage, q: PublicQuestion) {
  const worth = q.marks === null ? "" : `, ${marksLabel(q.marks)}`;
  return {
    title: `${excerpt(q.question_text, 58)} ICSE ${page.name} ${q.year} Q${q.question_number}`,
    description: `ICSE Class 10 ${page.name} ${q.year}, Question ${q.question_number}${worth}: ${excerpt(q.question_text, 90)}`,
    path: questionPath(page.slug, q),
  };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const data = await load(params);
  return data ? buildPageMetadata(describe(data.page, data.q)) : {};
}

export default async function QuestionPage({ params }: Params) {
  const data = await load(params);
  if (!data) notFound();
  const { page, all, paper, index, q } = data;
  const { title, description, path } = describe(page, q);
  const chapterHref = hasChapterPage(all, q.chapter) ? chapterPath(page.slug, q.chapter) : null;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "ICSE Class 10", path: SUBJECT_HUB_PATH },
    { name: page.name, path: subjectPath(page.slug) },
    { name: String(q.year), path: paperPath(page.slug, q.year) },
    { name: `Question ${q.question_number}`, path },
  ];
  const parts = paper.filter((p) => p.id !== q.id && mainNumber(p) === mainNumber(q)).slice(0, 8);
  // The same chapter in other years: how the Board has asked about it before.
  const similar = all
    .filter((p) => p.markable && p.year !== q.year && p.chapter !== null && p.chapter === q.chapter)
    .sort(
      (a, b) =>
        Number(b.question_type === q.question_type) - Number(a.question_type === q.question_type) ||
        Math.abs((a.marks ?? 0) - (q.marks ?? 0)) - Math.abs((b.marks ?? 0) - (q.marks ?? 0)),
    )
    .slice(0, 6);
  const previous = paper[index - 1];
  const next = paper[index + 1];
  const suggested = similar[0] ?? next ?? previous;

  return (
    <PublicShell>
      <JsonLd
        data={[
          webPageNode({ path, name: title, description, about: q.chapter ?? `ICSE Class 10 ${page.name}` }),
          breadcrumbNode(crumbs),
        ]}
      />
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-10 sm:pt-14">
        <Breadcrumbs items={crumbs} />
        <h1 className="mt-8 font-display text-3xl text-foreground sm:text-4xl">
          ICSE {page.name} {q.year}, Question {q.question_number}
        </h1>
        <p className={`mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground ${numericFigures}`}>
          {q.marks !== null ? <span>{marksLabel(q.marks)}</span> : null}
          {q.chapter ? (
            chapterHref ? (
              <Link href={chapterHref} prefetch={false} className="underline decoration-border underline-offset-4 hover:text-foreground">
                {q.chapter}
              </Link>
            ) : (
              <span>{q.chapter}</span>
            )
          ) : null}
        </p>

        <div className="mt-8">
          <QuestionWorkspace
            subject={page.name}
            question={q}
            guestMarking={guestMarkingEnabled()}
            suggested={
              suggested
                ? { href: questionPath(page.slug, suggested), note: `${page.name} ${suggested.year}, Question ${suggested.question_number}` }
                : null
            }
          />
        </div>

        <nav aria-label="Questions in this paper" className="mt-10 flex flex-wrap justify-between gap-4 text-sm font-medium">
          {previous ? (
            <Link href={questionPath(page.slug, previous)} prefetch={false} className="text-accent hover:underline">
              ← Question {previous.question_number}
            </Link>
          ) : (
            <span />
          )}
          <Link href={paperPath(page.slug, q.year)} prefetch={false} className="text-accent hover:underline">
            All {page.name} {q.year} questions
          </Link>
          {next ? (
            <Link href={questionPath(page.slug, next)} prefetch={false} className="text-accent hover:underline">
              Question {next.question_number} →
            </Link>
          ) : (
            <span />
          )}
        </nav>

        {similar.length ? (
          <section aria-labelledby="similar" className="mt-14 max-w-4xl">
            <h2 id="similar" className="mb-4 font-display text-2xl text-foreground">
              This {chapterWord(page)} in other years
            </h2>
            <QuestionList subjectSlug={page.slug} questions={similar} showYear length={160} />
          </section>
        ) : null}
        {parts.length ? (
          <section aria-labelledby="parts" className="mt-14 max-w-4xl">
            <h2 id="parts" className="mb-4 font-display text-2xl text-foreground">
              More of Question {mainNumber(q)}
            </h2>
            <QuestionList subjectSlug={page.slug} questions={parts} length={160} />
          </section>
        ) : null}

        <p className={`${sectionLabel} mt-14`}>{page.name} marking</p>
        <p className="mt-2 max-w-[var(--measure)] text-sm leading-relaxed text-muted-foreground">
          See{" "}
          <Link href={`${subjectPath(page.slug)}#mark-leaks`} prefetch={false} className="text-accent underline underline-offset-2">
            where ICSE {page.name} answers lose marks
          </Link>{" "}
          before you write.
        </p>
      </main>
    </PublicShell>
  );
}
