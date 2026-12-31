import { defaultParseSearch, Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

/** A link inside the Hub from a whole address. Link takes the path and the search apart. */
export function HrefLink({ href, className, title, draggable, children }: { href: string; className?: string; title?: string; draggable?: boolean; children: ReactNode }) {
  const [path = '/', query] = href.split('?', 2);
  return (
    <Link to={path} search={query ? defaultParseSearch(`?${query}`) : {}} className={className} title={title} draggable={draggable}>
      {children}
    </Link>
  );
}
