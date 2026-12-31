// What the pages that edit something share.
import { useState, type ReactNode } from 'react';
import { showNotice } from '../../components/notice.tsx';
import { Button } from '../../components/ui/button.tsx';
import { useAttempt } from '../../core/attempt.ts';
import { EditForm } from '../../core/EditForm.tsx';
import type { Docs } from '../../core/firebase/documents.ts';
import { useLeave } from '../../core/leave.ts';
import { useLive, type LiveStore } from '../../core/live.ts';
import { Missing, Waiting } from './parts.tsx';
import { errorText, isOutdated } from './status/errors.ts';

type FormProps<T> = { id: string; shown: T; onReload: () => void };

/** The form keeps what it started with: only what the owner changes against it is written. "Ver como ficou" starts again. */
export function EditPage<T>({ id, store, title, what, children }: { id: string; store: LiveStore<Docs<T>>; title: (value: T | undefined) => string; what: string; children: (props: FormProps<T>) => ReactNode }) {
  const { data, failed } = useLive(store);
  const [opened, setOpened] = useState<{ value: T; turn: number }>();
  const live = data?.find(id);
  if (!opened && live !== undefined) setOpened({ value: live, turn: 0 });
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight break-words">{title(opened?.value)}</h1>
      {opened ? (
        <div key={opened.turn}>{children({ id, shown: opened.value, onReload: () => live !== undefined && setOpened({ value: live, turn: opened.turn + 1 }) })}</div>
      ) : data ? (
        <Missing what={what} invalid={data.invalid} />
      ) : (
        <Waiting failed={failed} />
      )}
    </div>
  );
}

/** `save` is undefined while something is wrong. */
export function SaveForm({ href, save, onReload, onAttempt, children }: { href: string; save: (() => Promise<void>) | undefined; onReload: () => void; onAttempt: () => void; children: ReactNode }) {
  const leave = useLeave(href);
  const [attempts, setAttempts] = useState(0);
  const { attempt, isBusy, error } = useAttempt(errorText, leave);
  const submit = () => {
    setAttempts(attempts + 1);
    onAttempt();
    if (!save) return;
    void attempt(async () => {
      await save();
      showNotice('Guardado');
    });
  };
  return (
    <EditForm
      attempts={attempts}
      error={error}
      isBusy={isBusy}
      onSubmit={submit}
      onCancel={leave}
      onError={
        isOutdated(error) && (
          <Button variant="outline" size="sm" onClick={onReload}>
            Ver como ficou
          </Button>
        )
      }
    >
      {children}
    </EditForm>
  );
}
