// src/lib/seo/questions.ts
//
// The question bank as public pages read it: /icse-class-10/[subject]/questions,
// /[year], /[year]/[question], /chapter/[chapter], and the sitemap.
//
// Two rules:
//   • No answers. PUBLIC_SELECT names question columns only, and toPublic()
//     copies fields one by one. Picture questions store a description of the
//     picture (often the answer itself); it stays on the server.
//   • Reads go through the service role because `anon` has no access to
//     `questions` at all. Keep that grant closed: it is what stops the bank
//     being copied straight from the database API.
//
// One cached read per subject serves every page about it. A failed read throws,
// so a cached page is kept rather than replaced by an empty one.
//
// Server-only.

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/server";
import { SUBJECT_PAGES, subjectPath, type SubjectPage } from "@/lib/seo/content/subjects";
import {
  displayPaper,
  isDiagramBlocked,
  QUESTION_SELECT,
  totalMarksOf,
  type Question,
} from "@/app/(protected)/evaluate/_lib/question";

export interface PublicQuestion extends Question {
  /** From the question number: "5(iii)(a)" → "5-iii-a". Unique within a subject and year. */
  slug: string;
  marks: number | null;
  /** False when the answer is a drawing (or the figure is missing). No page of its own. */
  markable: boolean;
}

const WEEK = 7 * 24 * 60 * 60;
const PAGE_SIZE = 1000;
/** Fewer questions than this isn't a page worth publishing. */
const MIN_CHAPTER_QUESTIONS = 3;

// ─── Addresses ───────────────────────────────────────────────────────────────

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const questionsHubPath = (subjectSlug: string) => `${subjectPath(subjectSlug)}/questions`;
export const paperPath = (subjectSlug: string, year: number) => `${subjectPath(subjectSlug)}/${year}`;
export const questionPath = (subjectSlug: string, q: { year: number; slug: string }) =>
  `${paperPath(subjectSlug, q.year)}/${q.slug}`;
export const chapterPath = (subjectSlug: string, chapter: string) =>
  `${subjectPath(subjectSlug)}/chapter/${slugify(chapter)}`;

// ─── Reading ─────────────────────────────────────────────────────────────────

function toPublic(q: Question): PublicQuestion {
  return {
    id: q.id,
    question_number: q.question_number,
    question_text: q.question_text?.trim() ?? "",
    is_subjective: q.is_subjective,
    question_type: q.question_type,
    options: q.options?.map((o) => (typeof o === "string" ? o : { key: o.key, text: o.text })) ?? null,
    paper: q.paper,
    year: q.year,
    chapter: q.chapter,
    diagram_required: q.diagram_required,
    diagram_url: q.diagram_url,
    diagram_source: q.diagram_source,
    topic: null,
    extract: q.extract
      ? {
          text: q.extract.text,
          speaker: q.extract.speaker,
          reference: q.extract.reference,
          context_before: q.extract.context_before,
        }
      : null,
    stimulus:
      q.stimulus?.type === "passage"
        ? { type: "passage", text: q.stimulus.text, source: q.stimulus.source }
        : null,
    literary_work: q.literary_work ? { title: q.literary_work.title, author: q.literary_work.author } : null,
    table_data: q.table_data ? { headers: q.table_data.headers, rows: q.table_data.rows } : null,
    question_marks: null,
    slug: slugify(q.question_number),
    marks: totalMarksOf(q),
    markable: !isDiagramBlocked(q),
  };
}

async function readSubject(subjectName: string): Promise<PublicQuestion[]> {
  const admin = createAdminClient();
  const { data: subject, error: subjectError } = await admin
    .from("subjects")
    .select("id")
    .eq("name", subjectName)
    .single();
  if (subjectError) throw new Error(`Public questions: subject read failed: ${subjectError.message}`);

  const rows: Question[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("questions")
      .select(QUESTION_SELECT)
      .eq("subject_id", subject.id)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`Public questions: read failed: ${error.message}`);
    rows.push(...((data ?? []) as unknown as Question[]));
    if ((data?.length ?? 0) < PAGE_SIZE) break;
  }
  if (!rows.length) throw new Error(`Public questions: none returned for ${subjectName}`);

  return rows
    .map(toPublic)
    .filter((q) => q.question_text && q.slug)
    .sort((a, b) => b.year - a.year || compareNumbers(a.question_number, b.question_number));
}

// The commit is part of the key, so a deploy always starts from fresh data
// (Vercel's data cache otherwise outlives deployments).
const readSubjectCached = unstable_cache(
  readSubject,
  ["public-questions-v1", process.env.VERCEL_GIT_COMMIT_SHA ?? "local"],
  { revalidate: WEEK, tags: ["public-questions"] },
);

/** Every question for a subject, newest paper first, in paper order. */
export const getSubjectQuestions = cache((page: SubjectPage) => readSubjectCached(page.name));

// ─── Ordering ────────────────────────────────────────────────────────────────

const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10 };

function partValue(part: string): number {
  if (/^\d+$/.test(part)) return Number(part);
  if (/^[ivx]+$/.test(part)) {
    return [...part].reduce((sum, ch, i) => {
      const next = ROMAN[part[i + 1]] ?? 0;
      return sum + (ROMAN[ch] < next ? -ROMAN[ch] : ROMAN[ch]);
    }, 0);
  }
  return part.charCodeAt(0) - 96;
}

/** "2(ii)" before "2(x)" before "10(a)". */
export function compareNumbers(a: string, b: string): number {
  const split = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const pa = split(a);
  const pb = split(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if (pa[i] === undefined) return -1;
    if (pb[i] === undefined) return 1;
    const diff = partValue(pa[i]) - partValue(pb[i]);
    if (diff) return diff;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

// ─── Grouping ────────────────────────────────────────────────────────────────

/** "5(iii)(a)" → "5". */
export const mainNumber = (q: PublicQuestion) => q.question_number.match(/\d+/)?.[0] ?? q.question_number;

export function groupBy<T>(items: T[], key: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return [...groups];
}

export function yearsOf(questions: PublicQuestion[]): number[] {
  return [...new Set(questions.map((q) => q.year))].sort((a, b) => b - a);
}

/** Chapters big enough for a page, most-examined first. */
export function chaptersOf(questions: PublicQuestion[]): { name: string; count: number }[] {
  return groupBy(
    questions.filter((q) => q.chapter),
    (q) => q.chapter!,
  )
    .map(([name, qs]) => ({ name, count: qs.length }))
    .filter((c) => c.count >= MIN_CHAPTER_QUESTIONS)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function hasChapterPage(questions: PublicQuestion[], chapter: string | null): chapter is string {
  return chapter !== null && questions.filter((q) => q.chapter === chapter).length >= MIN_CHAPTER_QUESTIONS;
}

// ─── Wording ─────────────────────────────────────────────────────────────────

export function excerpt(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.(–-]+$/, "")}…`;
}

export const marksLabel = (marks: number | null) =>
  marks === null ? null : `${marks} ${marks === 1 ? "mark" : "marks"}`;

/** "Paper 2" where a subject has two, otherwise nothing worth saying. */
export const paperLabel = (q: PublicQuestion) => `Paper ${displayPaper(q.paper)}`;

export const chapterWord = (page: SubjectPage) => (page.slug === "english-literature" ? "text" : "chapter");

// ─── Every address, for the sitemap ──────────────────────────────────────────

export async function allQuestionPaths(): Promise<{ hubs: string[]; papers: string[]; chapters: string[]; questions: string[] }> {
  const out = { hubs: [] as string[], papers: [] as string[], chapters: [] as string[], questions: [] as string[] };
  const bySubject = await Promise.all(SUBJECT_PAGES.map(getSubjectQuestions));
  SUBJECT_PAGES.forEach((page, i) => {
    const questions = bySubject[i];
    out.hubs.push(questionsHubPath(page.slug));
    out.papers.push(...yearsOf(questions).map((y) => paperPath(page.slug, y)));
    out.chapters.push(...chaptersOf(questions).map((c) => chapterPath(page.slug, c.name)));
    out.questions.push(...questions.filter((q) => q.markable).map((q) => questionPath(page.slug, q)));
  });
  return out;
}
