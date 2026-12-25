// /icse-class-10/[subject]/[year] — one past paper, in the order it was set.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { numericFigures, sectionLabel } from "@/lib/ui";
import { Breadcrumbs, PublicShell } from "@/app/_components/PublicShell";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { JsonLd, breadcrumbNode, webPageNode } from "@/lib/seo/json-ld";
import { SUBJECT_HUB_PATH, getSubjectPage, subjectPath, type SubjectPage } from "@/lib/seo/content/subjects";
import {
  getSubjectQuestions,
  groupBy,
  mainNumber,
  paperLabel,
  paperPath,
  questionsHubPath,
  yearsOf,
} from "@/lib/seo/questions";
import { LinkGrid } from "../_components/LinkGrid";
import { QuestionList } from "../_components/QuestionList";

type Params = { params: Promise<{ subject: string; year: string }> };

export const revalidate = 604800;

export function generateStaticParams() {
  return [];
}

async function load(params: Params["params"]) {
  const { subject, year } = await params;
  const page = getSubjectPage(subject);
  if (!page || !/^20\d\d$/.test(year)) return null;
  const all = await getSubjectQuestions(page);
  const questions = all.filter((q) => q.year === Number(year));
  return questions.length ? { page, all, questions, year: Number(year) } : null;
}

function describe(page: SubjectPage, year: number, count: number) {
  return {
    title: `ICSE Class 10 ${page.name} ${year} Past Paper Questions`,
    description: `${count} questions from the ICSE Class 10 ${page.name} ${year} board paper. Open one, write your answer and have it marked against the official CISCE marking scheme.`,
    path: paperPath(page.slug, year),
  };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const data = await load(params);
  return data ? buildPageMetadata(describe(data.page, data.year, data.questions.length)) : {};
}

export default async function PaperPage({ params }: Params) {
  const data = await load(params);
  if (!data) notFound();
  const { page, all, questions, year } = data;
  const { title, description, path } = describe(page, year, questions.length);
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "ICSE Class 10", path: SUBJECT_HUB_PATH },
    { name: page.name, path: subjectPath(page.slug) },
    { name: "Past papers", path: questionsHubPath(page.slug) },
    { name: String(year), path },
  ];

  return (
    <PublicShell>
      <JsonLd
        data={[
          webPageNode({ path, name: title, description, type: "CollectionPage", about: `ICSE Class 10 ${page.name}` }),
          breadcrumbNode(crumbs),
        ]}
      />
      <main className="mx-auto max-w-4xl px-6 pb-24 pt-10 sm:pt-14">
        <Breadcrumbs items={crumbs} />
        <p className={`${sectionLabel} mt-8`}>
          ICSE Class 10 · {year} · {paperLabel(questions[0])}
        </p>
        <h1 className="display-section mt-3 text-balance">
          ICSE {page.name} {year} past paper
        </h1>
        <p className={`mt-6 max-w-[var(--measure)] text-lg leading-relaxed text-muted-foreground ${numericFigures}`}>
          {questions.length} questions from the {year} board exam. Open one to write an answer and have it marked
          against the official scheme for that question.
        </p>

        {groupBy(questions, mainNumber).map(([number, group]) => (
          <section key={number} aria-labelledby={`q${number}`} className="mt-12">
            <h2 id={`q${number}`} className="mb-4 font-display text-2xl text-foreground">
              Question {number}
            </h2>
            <QuestionList subjectSlug={page.slug} questions={group} />
          </section>
        ))}

        <section aria-labelledby="other-years" className="mt-16 border-t border-border pt-12">
          <h2 id="other-years" className="mb-5 font-display text-2xl text-foreground">
            Other {page.name} papers
          </h2>
          <LinkGrid
            items={yearsOf(all)
              .filter((y) => y !== year)
              .map((y) => ({ href: paperPath(page.slug, y), title: `${page.name} ${y}` }))}
          />
        </section>
      </main>
    </PublicShell>
  );
}
