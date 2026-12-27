// What a page says when there is nothing to show, or not everything could be read.
import type { ReactNode } from 'react';

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">{children}</p>
);

export function InvalidNotice({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <p role="alert" className="text-destructive text-sm">
      {count === 1 ? 'Há 1 registo que não foi possível ler.' : `Há ${count} registos que não foi possível ler.`} Confirme na app.
    </p>
  );
}
