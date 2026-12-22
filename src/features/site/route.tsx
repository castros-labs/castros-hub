import { createLazyRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '../../components/ui/button.tsx';
import { usePublicSession } from '../../core/auth/publicSession.ts';
import { connectSite } from '../../core/auth/session.ts';
import { MessagesPage } from './MessagesPage.tsx';

export const Route = createLazyRoute('/site')({ component: SitePage });

/** The public project has its own session: without it, only this module stops (RF-HUB-44). */
function SitePage() {
  const session = usePublicSession();
  const [message, setMessage] = useState<string>();
  if (session === 'ready') return <MessagesPage />;
  if (session === 'connecting') return <p className="text-muted-foreground p-6 text-sm">A ligar ao site…</p>;
  return (
    <section className="mx-auto max-w-md space-y-4 p-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Ligar ao site</h1>
      <p className="text-muted-foreground text-sm">
        {session === 'noClaim'
          ? 'Esta conta ainda não é a dona do projeto do site. Aplique a claim de dono (RB-01) e volte a ligar.'
          : 'O site guarda os dados num projeto à parte. Confirme a sua conta Google para o abrir. O resto do Hub continua a funcionar.'}
      </p>
      <Button onClick={() => void connectSite().then(setMessage)}>Ligar ao site</Button>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {message}
      </p>
    </section>
  );
}
