import type { ReactNode } from 'react';

/** A page that is only a form. */
export function FormPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight break-words">{title}</h1>
      {children}
    </div>
  );
}

export const Waiting = ({ failed }: { failed: boolean }) => (
  <p className="text-muted-foreground text-sm">
    {failed ? 'Não foi possível ler os dados. Verifique a ligação e volte a abrir a página.' : 'A carregar…'}
  </p>
);
