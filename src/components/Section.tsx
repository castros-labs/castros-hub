import type { ReactNode } from 'react';
import { cn } from './cn.ts';

/** A titled card. `action` goes to the right of the title. */
export function Section({
  title,
  action,
  className,
  children,
}: {
  title: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn('bg-card min-w-0 space-y-3 rounded-lg border p-4', className)}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
