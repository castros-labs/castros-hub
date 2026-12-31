import { useState } from 'react';
import { TextField, REQUIRED } from '../../../components/fields.tsx';
import { Button, buttonClass } from '../../../components/ui/button.tsx';
import { ModalTitle } from '../../../components/ui/modal.tsx';
import { useFormFocus } from '../../../components/useFormFocus.ts';
import type { TechQuote, TechQuoteChannel } from '../../../contracts/index.ts';
import type { Sending } from '../data/quoteWrites.ts';
import type { Frame } from '../status/dialogs.tsx';
import { NO_PERSONAL_DATA } from '../texts.tsx';
import { ClientQuote } from '../workorders/QuoteSection.tsx';

type Props = {
  frame: Frame;
  quote: TechQuote;
  hasPhone: boolean;
  /** It replaces one that the client had accepted. */
  needsReason: boolean;
  /** Parts already bought, or here, that are not in this quote. */
  leftOut: readonly string[];
  onSend: (sending: Sending) => void;
};

/** The quote as the client sees it, and how it reaches them. It can be shown to the client: nothing internal gets here. */
export function ReviewForm({ frame, quote, hasPhone, needsReason, leftOut, onSend }: Props) {
  const [reason, setReason] = useState('');
  const [attempts, setAttempts] = useState(0);
  const ref = useFormFocus(attempts);
  const error = needsReason && !reason.trim() ? REQUIRED : undefined;
  const send = (channel: TechQuoteChannel) => {
    setAttempts(attempts + 1);
    if (!error) onSend({ channel, reason: needsReason ? reason : undefined });
  };
  const isOff = frame.disabled || frame.isBusy;
  return (
    <form ref={ref} onSubmit={(event) => event.preventDefault()} noValidate className="space-y-4">
      <ModalTitle about={frame.about}>Rever orçamento</ModalTitle>
      <ClientQuote quote={quote} />
      <p className="text-sm">O orçamento é gratuito.</p>
      {needsReason && (
        <TextField
          label="Porque mudou?"
          value={reason}
          maxLength={140}
          hint={`Fica no histórico, com o total aprovado antes. ${NO_PERSONAL_DATA}`}
          error={attempts > 0 ? error : undefined}
          onChange={setReason}
        />
      )}
      {leftOut.length > 0 && (
        <p className="text-sm">
          Já foi comprado ou já chegou, e não está neste orçamento: {leftOut.join(', ')}. Se o cliente aprovar, fica na reparação sem ser cobrado.
        </p>
      )}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {frame.error}
      </p>
      <div className="flex flex-col gap-2">
        <Button disabled={isOff || !hasPhone} onClick={() => send('whatsapp')}>
          {frame.isBusy ? 'A guardar…' : 'Gravar e enviar por WhatsApp'}
        </Button>
        {!hasPhone && <p className="text-muted-foreground text-xs">O cliente não tem telefone na ficha.</p>}
        <Button variant="outline" disabled={isOff} onClick={() => send('call')}>
          Disse por chamada
        </Button>
        <Button variant="outline" disabled={isOff} onClick={() => send('inPerson')}>
          Disse pessoalmente
        </Button>
        <Button variant="ghost" disabled={frame.isBusy} onClick={frame.onCancel}>
          Voltar ao orçamento
        </Button>
      </div>
    </form>
  );
}

/** Saved: the browser only opens another window from a click, and the owner is the one who sends. */
export function WhatsAppStep({ about, text, href, onDone }: { about: string; text: string; href: string; onDone: () => void }) {
  return (
    <div className="space-y-4">
      <ModalTitle about={about}>Orçamento gravado</ModalTitle>
      <p className="text-sm">A mensagem abre já escrita no WhatsApp. Só segue quando a enviar.</p>
      <blockquote className="bg-muted rounded-md p-3 text-sm break-words">{text}</blockquote>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onDone}>
          Agora não
        </Button>
        {/* After the click: closing this at once would take the link away before it opens. */}
        <a href={href} target="_blank" rel="noreferrer" autoFocus onClick={() => setTimeout(onDone)} className={buttonClass()}>
          Abrir WhatsApp
        </a>
      </div>
    </div>
  );
}
