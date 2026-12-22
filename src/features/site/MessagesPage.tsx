import { useEffect, useState } from 'react';
import { cn } from '../../components/cn.ts';
import { ConfirmDialog } from '../../components/ui/alert-dialog.tsx';
import { Button } from '../../components/ui/button.tsx';
import type { SiteMessage } from '../../contracts/index.ts';
import { formatInstant } from '../../core/i18n/format.ts';
import {
  answerLinks,
  cleanUp,
  deleteMessage,
  KEEP_DAYS,
  setMessagesOpen,
  setStatus,
  watchMessages,
  watchMessagesOpen,
  type Entry,
} from './messages.ts';

const PAGE = 50;

/** Messages sent from the contact page of the site (RF-HUB-55). */
export function MessagesPage() {
  const [max, setMax] = useState(PAGE);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState('');
  const [toDelete, setToDelete] = useState<string | null>(null);

  useEffect(
    () =>
      watchMessages(
        max,
        (next) => {
          setEntries(next);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [max],
  );
  // The next visit tries again.
  useEffect(() => void cleanUp().catch(() => undefined), []);

  const run = (write: Promise<void>) => {
    setNotice('');
    write.catch(() => setNotice('A alteração não foi guardada. Tente de novo.'));
  };
  const waiting = entries?.filter((e) => e.message?.status === 'received').length ?? 0;

  return (
    <section className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Mensagens do site</h1>
        <p className="text-muted-foreground text-sm">
          Enviadas na página Contactos do castrosfix.pt. São apagadas ao fim de {KEEP_DAYS} dias.
        </p>
      </header>

      <OpenSwitch onChange={(open) => run(setMessagesOpen(open))} />

      <p role="alert" className="text-destructive text-sm empty:hidden">
        {failed ? 'Não foi possível ler as mensagens. Verifique a ligação e volte a abrir a página.' : notice}
      </p>

      {entries === null ? (
        !failed && <p className="text-muted-foreground text-sm">A carregar…</p>
      ) : entries.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">Ainda não há mensagens.</p>
      ) : (
        <>
          <h2 className="font-medium">{waiting === 0 ? 'Tudo respondido' : `${waiting} por responder`}</h2>
          <ul className="space-y-3">
            {entries.map(({ id, message }) => (
              <li key={id}>
                {message ? (
                  <MessageCard
                    message={message}
                    onToggle={() => run(setStatus(id, message.status === 'received' ? 'answered' : 'received'))}
                    onDelete={() => setToDelete(id)}
                  />
                ) : (
                  <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
                    <p className="text-sm">Mensagem com dados inválidos. Só pode ser apagada.</p>
                    <Button variant="ghost" size="sm" onClick={() => setToDelete(id)}>
                      Apagar
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {entries.length === max && (
            <Button variant="outline" onClick={() => setMax(max + PAGE)}>
              Mostrar mais
            </Button>
          )}
        </>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Apagar a mensagem?"
        description="O nome, o contacto e o texto são apagados. Não é possível recuperá-los."
        confirmLabel="Apagar"
        destructive
        onConfirm={() => {
          if (toDelete) run(deleteMessage(toDelete));
          setToDelete(null);
        }}
      />
    </section>
  );
}

function OpenSwitch({ onChange }: { onChange: (open: boolean) => void }) {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => watchMessagesOpen(setOpen, () => setOpen(null)), []);
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
      <div>
        <p id="messages-open" className="font-medium">
          Receber mensagens do site
        </p>
        <p id="messages-open-help" className="text-muted-foreground text-sm">
          {open === false ? 'Desligado: o site propõe o WhatsApp.' : 'Tem efeito imediato. Máximo de 50 mensagens por dia.'}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={open === true}
        aria-labelledby="messages-open"
        aria-describedby="messages-open-help"
        disabled={open === null}
        onClick={() => onChange(!open)}
        className={cn(
          'focus-visible:ring-ring/50 relative h-7 w-12 shrink-0 rounded-full border transition-colors outline-none focus-visible:ring-[3px] disabled:opacity-50',
          open ? 'bg-primary' : 'bg-muted',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'absolute top-1/2 left-1 size-5 -translate-y-1/2 rounded-full transition-transform',
            open ? 'bg-primary-foreground translate-x-[1.125rem]' : 'bg-muted-foreground',
          )}
        />
      </button>
    </div>
  );
}

function MessageCard({ message, onToggle, onDelete }: { message: SiteMessage; onToggle: () => void; onDelete: () => void }) {
  const answered = message.status === 'answered';
  return (
    <article className={cn('bg-card space-y-3 rounded-lg border p-4', !answered && 'border-l-4 border-l-module')}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-medium break-words" lang={message.lang}>
          {message.name}
        </h3>
        <p className="text-muted-foreground text-xs">
          {answered ? 'Respondida' : 'Por responder'} · {message.lang === 'en' ? 'Em inglês · ' : ''}
          <time dateTime={message.createdAt}>{formatInstant(new Date(message.createdAt))}</time>
        </p>
      </header>
      <p className="text-sm break-words whitespace-pre-wrap" lang={message.lang}>
        {message.message}
      </p>
      <p className="text-muted-foreground text-sm break-all">{message.email ?? message.phoneE164}</p>
      <div className="flex flex-wrap gap-2">
        {answerLinks(message).map(({ label, href }) => (
          <a
            key={label}
            href={href}
            {...(href.startsWith('https:') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className="bg-background hover:bg-accent focus-visible:ring-ring/50 inline-flex h-10 items-center rounded-md border px-4 text-sm font-medium outline-none focus-visible:ring-[3px]"
          >
            {label}
          </a>
        ))}
        <Button variant="ghost" onClick={onToggle}>
          {answered ? 'Marcar por responder' : 'Marcar como respondida'}
        </Button>
        <Button variant="ghost" onClick={onDelete}>
          Apagar
        </Button>
      </div>
    </article>
  );
}
