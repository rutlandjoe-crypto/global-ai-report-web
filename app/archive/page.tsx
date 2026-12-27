import type { Metadata } from "next";
import Link from "next/link";
import { publicationTime, getEditorialItems, SITE_URL } from "../lib/editorial-archive";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Editorial Archive | Global AI Report",
  description: "Permanent Global AI Report editorial coverage and source links.",
  alternates: { canonical: `${SITE_URL}/archive` },
};

export default async function ArchivePage() {
  const items = await getEditorialItems();

  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <Link href="/" className="text-blue-700">Back to Global AI Report</Link>
      <h1 className="my-6 text-3xl font-bold">Global AI Report Editorial Archive</h1>
      <ul>
        {items.map((item) => (
          <li className="border-b border-slate-200 py-4" key={item.slug}>
            <Link className="font-semibold hover:underline" href={`/editorial/${item.slug}`}>{item.headline}</Link>
            <br />
            <time className="text-sm text-slate-600" dateTime={new Date(item.published).toISOString()}>
              {publicationTime(item.published)}
            </time>
          </li>
        ))}
      </ul>
    </main>
  );
}

