import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** First, last, and the pages around the current one; `null` marks a gap. */
function pageList(page: number, totalPages: number): (number | null)[] {
  const wanted = [1, page - 1, page, page + 1, totalPages].filter((n) => n >= 1 && n <= totalPages);
  const pages = [...new Set(wanted)].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  pages.forEach((n, i) => {
    const gap = i > 0 ? n - pages[i - 1] : 1;
    if (gap === 2) out.push(n - 1); // "1 … 3" is no shorter than "1 2 3"
    else if (gap > 2) out.push(null);
    out.push(n);
  });
  return out;
}

const cell =
  'flex h-10 min-w-10 items-center justify-center rounded-full border px-3 text-sm font-semibold transition-colors';
const idle = 'border-gray-300 bg-white text-gray-900 hover:border-[#854cbc] hover:text-[#854cbc]';

/**
 * Page links under a product grid. Real links rather than a "load more"
 * button, so every page has its own URL that crawlers and the back button
 * can reach.
 */
export default function Pagination({
  page,
  totalPages,
  hrefFor,
}: {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-center gap-2 px-4 pb-6 pt-2">
      {page > 1 && (
        <Link href={hrefFor(page - 1)} rel="prev" aria-label="Previous page" className={`${cell} ${idle}`}>
          <ChevronLeft className="h-4 w-4" />
        </Link>
      )}
      {pageList(page, totalPages).map((n, i) =>
        n === null ? (
          <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-gray-500">…</span>
        ) : n === page ? (
          <span key={n} aria-current="page" className={`${cell} border-[#854cbc] bg-[#854cbc] text-white`}>{n}</span>
        ) : (
          <Link key={n} href={hrefFor(n)} aria-label={`Page ${n}`} className={`${cell} ${idle}`}>{n}</Link>
        ),
      )}
      {page < totalPages && (
        <Link href={hrefFor(page + 1)} rel="next" aria-label="Next page" className={`${cell} ${idle}`}>
          <ChevronRight className="h-4 w-4" />
        </Link>
      )}
    </nav>
  );
}
