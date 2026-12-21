import { LockKeyhole, LogIn } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button.tsx';
import { CenteredCard } from './CenteredCard.tsx';
import { useSignOut } from './SignOut.tsx';
import { dismissNoAccess, signInWithGoogle, unlock } from './session.ts';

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

export function LoadingScreen({ label = 'A carregar…' }: { label?: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center" aria-busy="true">
      <p className="text-muted-foreground text-sm">{label}</p>
    </main>
  );
}

/** Lock screen: the app is unmounted behind it, so nothing is visible or readable (RF-HUB-03). */
export function LockScreen({ message }: { message?: string }) {
  const [busy, setBusy] = useState(false);
  const signOut = useSignOut();
  const onUnlock = () => {
    setBusy(true);
    void unlock().finally(() => setBusy(false));
  };
  return (
    <CenteredCard title="Hub bloqueado">
      <p className="text-muted-foreground text-center text-sm">Bloqueado por inatividade. Os dados por sincronizar continuam guardados.</p>
      <div className="space-y-2">
        <Button className="w-full" onClick={onUnlock} disabled={busy}>
          <LockKeyhole aria-hidden />
          Desbloquear
        </Button>
        <Button variant="ghost" className="w-full" onClick={signOut.request}>
          Terminar sessão
        </Button>
      </div>
      {message && (
        <p role="alert" className="text-destructive text-center text-sm">
          {message}
        </p>
      )}
      {signOut.dialog}
    </CenteredCard>
  );
}
