// /icse-class-10/[subject]/chapter/[chapter] — every past question on one
// chapter (or, for Literature, one text), newest first.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { numericFigures, sectionLabel } from "@/lib/ui";
import { Breadcrumbs, PublicShell } from "@/app/_components/PublicShell";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { JsonLd, breadcrumbNode, webPageNode } from "@/lib/seo/json-ld";
import { SUBJECT_HUB_PATH, getSubjectPage, subjectPath, type SubjectPage } from "@/lib/seo/content/subjects";
import {
  chapterPath,
  chaptersOf,
  chapterWord,
  getSubjectQuestions,
  groupBy,
  questionsHubPath,
  slugify,
  yearsOf,
} from "@/lib/seo/questions";
import { LinkGrid } from "../../_components/LinkGrid";
import { QuestionList } from "../../_components/QuestionList";

type Params = { params: Promise<{ subject: string; chapter: string }> };

export const revalidate = 604800;

export function generateStaticParams() {
  return [];
}

async function load(params: Params["params"]) {
  const { subject, chapter: slug } = await params;
  const page = getSubjectPage(subject);
  if (!page) return null;
  const all = await getSubjectQuestions(page);
  const chapters = chaptersOf(all);
  const chapter = chapters.find((c) => slugify(c.name) === slug)?.name;
  return chapter ? { page, chapters, chapter, questions: all.filter((q) => q.chapter === chapter) } : null;
}

function describe(page: SubjectPage, chapter: string, count: number, years: number[]) {
  const span = years.length > 1 ? `${years[years.length - 1]}–${years[0]}` : String(years[0]);
  return {
    title: `${chapter}: ICSE Class 10 ${page.name} Past Paper Questions`,
    description: `${count} ICSE Class 10 ${page.name} board questions on ${chapter} (${span}). Write an answer to any of them and have it marked against the official CISCE scheme.`,
    path: chapterPath(page.slug, chapter),
  };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const data = await load(params);
  return data
    ? buildPageMetadata(describe(data.page, data.chapter, data.questions.length, yearsOf(data.questions)))
    : {};
}

export default async function ChapterPage({ params }: Params) {
  const data = await load(params);
  if (!data) notFound();
  const { page, chapters, chapter, questions } = data;
  const years = yearsOf(questions);
  const { title, description, path } = describe(page, chapter, questions.length, years);
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "ICSE Class 10", path: SUBJECT_HUB_PATH },
    { name: page.name, path: subjectPath(page.slug) },
    { name: "Past papers", path: questionsHubPath(page.slug) },
    { name: chapter, path },
  ];

  return (
    <PublicShell>
      <JsonLd
        data={[
          webPageNode({ path, name: title, description, type: "CollectionPage", about: chapter }),
          breadcrumbNode(crumbs),
        ]}
      />
      <main className="mx-auto max-w-4xl px-6 pb-24 pt-10 sm:pt-14">
        <Breadcrumbs items={crumbs} />
        <p className={`${sectionLabel} mt-8`}>ICSE Class 10 {page.name}</p>
        <h1 className="display-section mt-3 text-balance">{chapter}: past-paper questions</h1>
        <p className={`mt-6 max-w-[var(--measure)] text-lg leading-relaxed text-muted-foreground ${numericFigures}`}>
          {questions.length} board questions on this {chapterWord(page)}, from the {years.join(", ")}{" "}
          {years.length === 1 ? "paper" : "papers"}. Open one to write an answer and have it marked.
        </p>

        {groupBy(questions, (q) => String(q.year)).map(([year, group]) => (
          <section key={year} aria-labelledby={`y${year}`} className="mt-12">
            <h2 id={`y${year}`} className="mb-4 font-display text-2xl text-foreground">
              {year}
            </h2>
            <QuestionList subjectSlug={page.slug} questions={group} showYear />
          </section>
        ))}

        <section aria-labelledby="other-chapters" className="mt-16 border-t border-border pt-12">
          <h2 id="other-chapters" className="mb-5 font-display text-2xl text-foreground">
            More {page.name} by {chapterWord(page)}
          </h2>
          <LinkGrid
            items={chapters
              .filter((c) => c.name !== chapter)
              .map((c) => ({ href: chapterPath(page.slug, c.name), title: c.name, note: String(c.count) }))}
          />
        </section>
      </main>
    </PublicShell>
  );
}
