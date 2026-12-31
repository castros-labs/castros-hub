import { defaultParseSearch, Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

/** A link inside the Hub from a whole address. Link takes the path and the search apart. */
export function HrefLink({ href, className, draggable, children }: { href: string; className?: string; draggable?: boolean; children: ReactNode }) {
  const [path = '/', query] = href.split('?', 2);
  return (
    <Link to={path} search={query ? defaultParseSearch(`?${query}`) : {}} className={className} draggable={draggable}>
      {children}
    </Link>
  );
}
