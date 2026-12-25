import Link from "next/link";
import { numericFigures } from "@/lib/ui";

/** Compact cards linking to papers or chapters. */
export function LinkGrid({ items }: { items: { href: string; title: string; note?: string; current?: boolean }[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            prefetch={false}
            aria-current={item.current ? "page" : undefined}
            className={`flex h-full items-baseline justify-between gap-4 rounded-xl border bg-card px-4 py-3 transition-colors hover:border-accent/40 ${
              item.current ? "border-accent/40" : "border-border"
            }`}
          >
            <span className="font-medium text-foreground">{item.title}</span>
            {item.note ? (
              <span className={`shrink-0 text-sm text-muted-foreground ${numericFigures}`}>{item.note}</span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
