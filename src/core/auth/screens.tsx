import { LogIn } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button.tsx';
import { CenteredCard } from './CenteredCard.tsx';
import { dismissNoAccess, signInWithGoogle } from './session.ts';

export function LoginScreen({ message }: { message?: string }) {
  const [busy, setBusy] = useState(false);
  const onClick = () => {
    setBusy(true);
    void signInWithGoogle().finally(() => setBusy(false));
  };
  return (
    <CenteredCard title="Entrar">
      <Button className="w-full" onClick={onClick} disabled={busy}>
        <LogIn aria-hidden />
        Entrar com Google
      </Button>
      {message && (
        <p role="alert" className="text-destructive text-center text-sm">
          {message}
        </p>
      )}
    </CenteredCard>
  );
}

export function NoAccessScreen({ email }: { email: string | null }) {
  return (
    <CenteredCard title="Sem acesso">
      <p className="text-muted-foreground text-center text-sm">
        {email ? (
          <>
            A conta <span className="text-foreground font-medium break-all">{email}</span> não tem acesso a este Hub.
          </>
        ) : (
          'Esta conta não tem acesso a este Hub.'
        )}{' '}
        A sessão foi terminada.
      </p>
      <Button variant="outline" className="w-full" onClick={dismissNoAccess}>
        Usar outra conta
      </Button>
    </CenteredCard>
  );
}

export function LoadingScreen() {
  return (
    <main className="flex min-h-dvh items-center justify-center" aria-busy="true">
      <p className="text-muted-foreground text-sm">A carregar…</p>
    </main>
  );
}
