// /icse-class-10/[subject]/questions — every paper and chapter for a subject.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sectionLabel } from "@/lib/ui";
import { Breadcrumbs, PublicShell } from "@/app/_components/PublicShell";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { JsonLd, breadcrumbNode, itemListNode, webPageNode } from "@/lib/seo/json-ld";
import { SUBJECT_HUB_PATH, getSubjectPage, subjectPath, type SubjectPage } from "@/lib/seo/content/subjects";
import {
  chapterPath,
  chaptersOf,
  chapterWord,
  getSubjectQuestions,
  paperPath,
  questionsHubPath,
  yearsOf,
} from "@/lib/seo/questions";
import { LinkGrid } from "../_components/LinkGrid";

type Params = { params: Promise<{ subject: string }> };

export const revalidate = 604800;

// Rendered on first visit, then cached, so a build never waits on the database.
export function generateStaticParams() {
  return [];
}

function describe(page: SubjectPage) {
  return {
    title: `ICSE Class 10 ${page.name} Past Papers by Year and ${page.slug === "english-literature" ? "Text" : "Chapter"}`,
    description: `Browse ICSE Class 10 ${page.name} past-paper questions by year or by ${chapterWord(page)}, then write an answer and have it marked against the official CISCE scheme.`,
    path: questionsHubPath(page.slug),
  };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const page = getSubjectPage((await params).subject);
  return page ? buildPageMetadata(describe(page)) : {};
}

export default async function SubjectQuestionsPage({ params }: Params) {
  const page = getSubjectPage((await params).subject);
  if (!page) notFound();
  const questions = await getSubjectQuestions(page);
  const { title, description, path } = describe(page);
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "ICSE Class 10", path: SUBJECT_HUB_PATH },
    { name: page.name, path: subjectPath(page.slug) },
    { name: "Past papers", path },
  ];
  const papers = yearsOf(questions).map((year) => ({
    href: paperPath(page.slug, year),
    title: `${page.name} ${year}`,
    note: `${questions.filter((q) => q.year === year).length} questions`,
  }));
  const chapters = chaptersOf(questions).map((c) => ({
    href: chapterPath(page.slug, c.name),
    title: c.name,
    note: `${c.count} questions`,
  }));

  return (
    <PublicShell>
      <JsonLd
        data={[
          webPageNode({ path, name: title, description, type: "CollectionPage", about: `ICSE Class 10 ${page.name}` }),
          breadcrumbNode(crumbs),
          itemListNode([...papers, ...chapters].map((i) => ({ name: i.title, path: i.href }))),
        ]}
      />
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-10 sm:pt-14">
        <Breadcrumbs items={crumbs} />
        <p className={`${sectionLabel} mt-8`}>ICSE Class 10 · {page.paper}</p>
        <h1 className="display-section mt-3 max-w-[22ch] text-balance">{page.name} past-paper questions</h1>
        <p className="mt-6 max-w-[var(--measure)] text-lg leading-relaxed text-muted-foreground">
          Choose a year to work through a paper, or a {chapterWord(page)} to see how the Board has asked about it.
          Every question that doesn’t need a drawing can be answered on its page.
        </p>

        <section aria-labelledby="by-year" className="mt-12">
          <h2 id="by-year" className="mb-5 font-display text-2xl text-foreground sm:text-[1.75rem]">
            By year
          </h2>
          <LinkGrid items={papers} />
        </section>
        <section aria-labelledby="by-chapter" className="mt-14">
          <h2 id="by-chapter" className="mb-5 font-display text-2xl text-foreground sm:text-[1.75rem]">
            By {chapterWord(page)}
          </h2>
          <LinkGrid items={chapters} />
        </section>
      </main>
    </PublicShell>
  );
}
