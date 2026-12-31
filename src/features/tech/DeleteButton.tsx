import { useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { showNotice } from '../../components/notice.tsx';
import { ConfirmDialog } from '../../components/ui/alert-dialog.tsx';
import { Button } from '../../components/ui/button.tsx';
import { useAttempt } from '../../core/attempt.ts';
import { useOnline } from '../../core/online.ts';
import type { TechIssue } from '../../domain/tech/refusal.ts';
import { errorText, issueText } from './status/errors.ts';

type Props = {
  label: string;
  title: string;
  description: string;
  /** Known before asking. The server checks again: another device may have created something. */
  issue: TechIssue | undefined;
  remove: () => Promise<void>;
  done: string;
  /** Where to go afterwards. */
  href: string;
};

/** Deletes for good, after a confirmation. */
export function DeleteButton({ label, title, description, issue, remove, done, href }: Props) {
  const online = useOnline();
  const router = useRouter();
  const [step, setStep] = useState<'ask' | 'refused'>();
  const { attempt, isBusy, error, clear } = useAttempt(errorText);
  return (
    <>
      <Button
        variant="outline"
        disabled={!online || isBusy}
        onClick={() => {
          clear();
          setStep(issue ? 'refused' : 'ask');
        }}
      >
        {isBusy ? 'A eliminar…' : label}
      </Button>
      <p role="alert" className="text-destructive w-full text-sm empty:hidden">
        {error || (step === 'refused' && issue && issueText(issue))}
      </p>
      <ConfirmDialog
        open={step === 'ask'}
        onOpenChange={(isOpen) => !isOpen && setStep(undefined)}
        title={title}
        description={description}
        confirmLabel="Eliminar"
        destructive
        onConfirm={() =>
          void attempt(async () => {
            const { pathname } = router.state.location;
            await remove();
            showNotice(done);
            // The page may already be saying that it no longer exists.
            if (router.state.location.pathname === pathname) await router.navigate({ href, replace: true });
          })
        }
      />
    </>
  );
}
