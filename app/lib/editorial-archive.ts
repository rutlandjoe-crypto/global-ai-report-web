import { cache } from "react";
import { list } from "@vercel/blob";
import report from "../../public/latest_report.json";
import archivedReportItems from "../../public/editorial-archive.json";

export const SITE_URL = "https://www.globalaireport.news";

export type EditorialItem = {
  slug: string;
  headline: string;
  context: string;
  keyData: string[];
  whyItMatters: string[];
  whatToWatch: string[];
  storyAngles: string[];
  sourceName: string;
  sourceUrl: string;
  published: string;
};

type ReportItem = {
  headline?: string;
  snapshot?: string;
  url?: string;
  source_name?: string;
  published?: string;
  key_data?: unknown;
  why_it_matters?: unknown;
  what_to_watch?: unknown;
  story_angles?: unknown;
};

function toTextList(value: unknown): string[] {
  if (!value) return [];

  const values = Array.isArray(value)
    ? value
    : typeof value === "object"
      ? Object.values(value)
      : String(value).split(/\n|\u2022|\|/);

  return values
    .map((item) => String(item).replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function slugFor(item: ReportItem): string {
  const date = item.published
    ? new Date(item.published).toISOString().slice(0, 10)
    : "undated";
  const headline = (item.headline ?? "editorial")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72);
  const source = item.url
    ? new URL(item.url).hostname.replace(/^www\./, "").replace(/[^a-z0-9]+/g, "-")
    : "source";

  return `${date}-${headline}-${source}`;
}

export function toEditorialItem(item: ReportItem): EditorialItem | null {
  if (
    !item.headline ||
    !item.snapshot ||
    !item.url ||
    !item.source_name ||
    !item.published
  ) {
    return null;
  }

  return {
    slug: slugFor(item),
    headline: item.headline,
    context: item.snapshot,
    keyData: toTextList(item.key_data),
    whyItMatters: toTextList(item.why_it_matters),
    whatToWatch: toTextList(item.what_to_watch),
    storyAngles: toTextList(item.story_angles),
    sourceName: item.source_name,
    sourceUrl: item.url,
    published: item.published,
  };
}

export const seededEditorialItems: EditorialItem[] = (
  report.live_newsroom as ReportItem[]
)
  .map(toEditorialItem)
  .filter((item): item is EditorialItem => item !== null);

export const archivedEditorialItems: EditorialItem[] = (
  archivedReportItems as ReportItem[]
)
  .map(toEditorialItem)
  .filter((item): item is EditorialItem => item !== null);


const repeats = new Map<string, Set<string>>();
for (const row of archivedEditorialItems) {
  for (const line of [...row.whyItMatters, ...row.storyAngles, ...row.whatToWatch]) {
    const group = repeats.get(line) ?? new Set<string>();
    group.add(row.slug);
    repeats.set(line, group);
  }
}

export function readerSummary(value: string) {
  const text = value.trim();
  const match = /\s+(?:The story matters because AI is moving deeper into legal and regulatory territory|The competitive question is whether this changes the model race|The larger angle is AI infrastructure: compute capacity|The business angle is capital allocation: inv)[^.!?]*(?:\.{1,3}|…)?$/i.exec(text);
  return match ? text.slice(0, match.index).trim() : text;
}

export function publicationTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }).format(new Date(value));
}

export function readerNotes(lines: string[]) {
  const generated = /^(?:Key people or organizations:|Story focus:|Source context:|AI desk signal:|Market context: major AI platform|Watch for follow-up statements, product details or customer evidence from |Editors (?:should|need|must) )/i;
  return lines.map(line => line.trim()).filter(line =>
    line && !generated.test(line) && (repeats.get(line)?.size ?? 0) < 10
  );
}

export async function getStoredEditorialItems(): Promise<EditorialItem[]> {
  const items: EditorialItem[] = [];
  const cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    let page;
    try {
      page = await list({ prefix: "editorial/", cursor, limit: 250 });
    } catch {
      console.error("Editorial listing unavailable. Using available records", items.length);
      break;
    }
    const files = page.blobs.filter(b => b.pathname.endsWith(".json"));
    let failed = 0;
    for (let i = 0; i < files.length; i += 16) {
      const batch = await Promise.allSettled(files.slice(i, i + 16).map(async b => {
        const res = await fetch(b.url, { next: { revalidate: 300 } });
        if (!res.ok) throw new Error("Article unavailable");
        const row = await res.json() as EditorialItem;
        if (!row?.slug || !row.headline || !row.context ||
            !Number.isFinite(Date.parse(row.published))) throw new Error("Invalid article");
        return row;
      }));
      for (const result of batch) {
        if (result.status === "fulfilled") items.push(result.value);
        else failed++;
      }
    }
    if (failed) console.warn("Editorial records unavailable", failed);
    if (!page.hasMore) break;
    cursor = page.cursor;
    if (!cursor || cursors.has(cursor)) {
      console.error("Invalid editorial cursor");
      break;
    }
    cursors.add(cursor);
  } while (cursor);
  return items;
}

export const getEditorialItems = cache(async function getEditorialItems(): Promise<EditorialItem[]> {
  const stored = await getStoredEditorialItems();
  const unique = new Map<string, EditorialItem>();

  [...archivedEditorialItems, ...seededEditorialItems, ...stored].forEach((item) => {
    const existing = unique.get(item.slug);
    unique.set(item.slug, {
      ...existing,
      ...item,
      keyData: item.keyData?.length ? item.keyData : existing?.keyData ?? [],
      whyItMatters: item.whyItMatters?.length
        ? item.whyItMatters
        : existing?.whyItMatters ?? [],
      whatToWatch: item.whatToWatch?.length
        ? item.whatToWatch
        : existing?.whatToWatch ?? [],
      storyAngles: item.storyAngles?.length
        ? item.storyAngles
        : existing?.storyAngles ?? [],
    });
  });

  return [...unique.values()].map(row => ({
    ...row,
    context: readerSummary(row.context),
    keyData: readerNotes(row.keyData),
    whyItMatters: readerNotes(row.whyItMatters),
    whatToWatch: readerNotes(row.whatToWatch),
    storyAngles: readerNotes(row.storyAngles),
  })).sort(
    (a, b) => new Date(b.published).getTime() - new Date(a.published).getTime(),
  );
});
