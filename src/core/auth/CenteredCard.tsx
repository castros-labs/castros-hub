import type { ReactNode } from 'react';

/** Full-screen card used by the sign-in, no-access and lock screens. */
export function CenteredCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <section className="bg-card text-card-foreground w-full max-w-sm space-y-6 rounded-xl border p-8 shadow-sm">
        <header className="space-y-1 text-center">
          <p className="text-muted-foreground text-sm font-medium">Castro&apos;s Hub</p>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        </header>
        {children}
      </section>
    </main>
  );
}
