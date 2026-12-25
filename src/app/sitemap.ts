// /sitemap.xml — every public, indexable page, and nothing else.
//
// Not listed on purpose: /login and /signup (noindex utility pages), every
// signed-in route, token links, and /admin. lastModified comes from each
// page's own content date, not the build time, so the sitemap only says a
// page changed when it did. Question, paper and chapter pages carry no
// lastModified: the question bank doesn't record when a row last changed.
//
// Built per request from the cached question reads (src/lib/seo/questions.ts),
// so a build never depends on the database. If a read fails this is a 500,
// which search engines retry, rather than a sitemap missing 3,000 pages.

import type { MetadataRoute } from "next";
import { absoluteUrl, isIndexableDeployment } from "@/lib/seo/site";
import { SUBJECT_HUB_PATH, SUBJECT_PAGES, subjectPath } from "@/lib/seo/content/subjects";
import { GUIDES, GUIDES_HUB_PATH, guidePath } from "@/lib/seo/content/guides";
import { POLICIES } from "@/lib/legal/policies";
import { allQuestionPaths } from "@/lib/seo/questions";

export const dynamic = "force-dynamic";

// Bump when the landing page's copy changes meaningfully.
const HOME_UPDATED = "2026-12-25";

const latest = (dates: string[]) => dates.reduce((a, b) => (a > b ? a : b));

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isIndexableDeployment()) return [];

  const subjectsUpdated = latest(SUBJECT_PAGES.map((s) => s.updated));
  const guidesUpdated = latest(GUIDES.map((g) => g.updated));

  const paths = await allQuestionPaths();
  const entries = (list: string[], priority: number) =>
    list.map((path) => ({ url: absoluteUrl(path), changeFrequency: "monthly" as const, priority }));

  return [
    { url: absoluteUrl("/"), lastModified: HOME_UPDATED, changeFrequency: "weekly", priority: 1 },
    {
      url: absoluteUrl(SUBJECT_HUB_PATH),
      lastModified: subjectsUpdated,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    ...SUBJECT_PAGES.map((s) => ({
      url: absoluteUrl(subjectPath(s.slug)),
      lastModified: s.updated,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    {
      url: absoluteUrl(GUIDES_HUB_PATH),
      lastModified: guidesUpdated,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    ...GUIDES.map((g) => ({
      url: absoluteUrl(guidePath(g.slug)),
      lastModified: g.updated,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...entries(paths.hubs, 0.8),
    ...entries(paths.papers, 0.7),
    ...entries(paths.chapters, 0.7),
    ...entries(paths.questions, 0.5),
    ...Object.values(POLICIES).map((p) => ({
      url: absoluteUrl(p.href),
      lastModified: p.lastUpdated,
      changeFrequency: "yearly" as const,
      priority: 0.2,
    })),
  ];
}
