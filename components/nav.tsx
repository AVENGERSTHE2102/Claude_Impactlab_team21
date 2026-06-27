'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/v2', label: 'Overview', exact: true },
  { href: '/v2/operator', label: 'Operator' },
  { href: '/v2/review', label: 'Review' },
  { href: '/v2/dashboard', label: 'Registry' },
  { href: '/v2/map', label: 'Map' },
];

export function Nav() {
  const pathname = usePathname();

  function isActive(href: string, exact: boolean | undefined) {
    if (exact) return pathname === href;
    return pathname.startsWith(href);
  }

  return (
    <nav className="bg-canvas border-b border-hairline px-4 h-16 flex items-center sticky top-0 z-50">
      <div className="max-w-6xl mx-auto w-full flex items-center justify-between">
        <Link href="/v2" className="flex items-baseline gap-2 shrink-0">
          <span className="text-primary text-lg leading-none select-none">✳</span>
          <span className="font-display text-xl text-ink">JeevSamveda</span>
          <span className="hidden sm:inline text-muted-soft text-xs font-mono">· Setu</span>
          <span className="hidden md:inline ml-1 text-[10px] uppercase tracking-wider bg-primary/10 text-primary px-1.5 py-0.5 rounded-full font-sans font-medium">
            v2
          </span>
        </Link>

        <div className="flex items-center gap-0.5 sm:gap-1 text-sm">
          {LINKS.map((l) => {
            const active = isActive(l.href, l.exact);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors text-sm ${
                  active
                    ? 'bg-surface-card text-ink'
                    : 'text-body hover:text-ink hover:bg-surface-soft'
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
