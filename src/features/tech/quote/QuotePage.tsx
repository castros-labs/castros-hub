import { createLazyRoute, useBlocker } from '@tanstack/react-router';
import { CircleAlert, Info } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { AmountField, Check } from '../../../components/fields.tsx';
import { showNotice } from '../../../components/notice.tsx';
import { Section } from '../../../components/Section.tsx';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { Modal, ModalForm } from '../../../components/ui/modal.tsx';
import { useFormFocus } from '../../../components/useFormFocus.ts';
import type { TechPart, TechPriceBookEntry, TechPricing, TechQuoteWarning } from '../../../contracts/index.ts';
import { useAttempt } from '../../../core/attempt.ts';
import type { Docs } from '../../../core/firebase/documents.ts';
import { formatCents } from '../../../core/i18n/format.ts';
import { useLeave } from '../../../core/leave.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { counted } from '../../../domain/shared/text.ts';
import { current } from '../../../domain/tech/parts.ts';
import { DEFAULT_PRICING, priceQuote, toInternal, toQuote, type PricedQuote } from '../../../domain/tech/pricing.ts';
import { EMPTY_QUOTE, MAX_LINES, openingInput, partOfLine } from '../../../domain/tech/quoteInput.ts';
import { canIssue } from '../../../domain/tech/quotes.ts';
import { isApproved } from '../../../domain/tech/status.ts';
import { deviceName, numberOf, type Order } from '../../../domain/tech/workOrders.ts';
import { undo, type Done } from '../data/orderWrites.ts';
import { newLineId, quotingOf, saveDraft, sendQuote, type Sending } from '../data/quoteWrites.ts';
import { clients, parts as partsOf, priceBook, settings, workOrders } from '../data/tech.ts';
import { Amount, BackLink, Missing, OwnerOnly, Waiting } from '../parts.tsx';
import { orderHref } from '../search.ts';
import { errorText, isOutdated, noticeUndo } from '../status/errors.ts';
import { STATUS_LABELS } from '../texts.tsx';
import { ClientQuote, QuoteForecast } from '../workorders/QuoteSection.tsx';
import { hasErrors, inputOf, isTooFar, lineErrors, newLine, quoteText, valueErrors, type LineText, type QuoteText, type Update } from './form.ts';
import { LineCard } from './LineCard.tsx';
import { quoteMessage, whatsAppHref } from './message.ts';
import { ReviewForm, WhatsAppStep } from './ReviewForm.tsx';

export const Route = createLazyRoute('/tech/reparacoes/$id/orcamento')({ component: QuotePage });

/** The quote window (RF-TECH-12, 21, 24, 62…66, 69). It stays as it opened: "Ver como ficou" starts again. */
function QuotePage() {
  const { id } = Route.useParams();
  const orders = useLive(workOrders);
  const book = useLive(priceBook);
  const parts = useLive(partsOf(id));
  const { data: chosen, failed } = useLive(settings);
  const [opened, setOpened] = useState<{ order: Order; turn: number }>();
  const live = orders.data?.find(id);
  if (!opened && live) setOpened({ order: { id, value: live }, turn: 0 });
  const order = opened?.order;
  return (
    <div className="space-y-4">
      <BackLink href={orderHref(id)}>{order ? numberOf(order.value) : 'Reparação'}</BackLink>
      <h1 className="text-2xl font-semibold tracking-tight break-words">Orçamento{order && ` · ${numberOf(order.value)} · ${deviceName(order.value.deviceSnapshot)}`}</h1>
      {orders.data && !order ? (
        <Missing what="Esta reparação" invalid={orders.data.invalid} />
      ) : order && !canIssue(order.value) ? (
        <p className="text-sm">Esta reparação já não aceita um orçamento.</p>
      ) : order && book.data && parts.data && chosen !== undefined ? (
        <QuoteWindow
          key={opened.turn}
          order={order}
          book={book.data}
          parts={parts.data}
          pricing={chosen?.pricing ?? DEFAULT_PRICING}
          onReload={() => live && setOpened({ order: { id, value: live }, turn: opened.turn + 1 })}
        />
      ) : (
        <Waiting failed={orders.failed || book.failed || parts.failed || failed} />
      )}
    </div>
  );
}

type Props = { order: Order; book: Docs<TechPriceBookEntry>; parts: Docs<TechPart>; pricing: TechPricing; onReload: () => void };

type Step = { ask: 'review' } | { ask: 'whatsapp'; done: Done; text: string; href: string } | { ask: 'clear' };

function QuoteWindow({ order, book, parts, pricing, onReload }: Props) {
  const { id, value } = order;
  const { category } = value.deviceSnapshot;
  const model = deviceName(value.deviceSnapshot);
  const today = useToday();
  const online = useOnline();
  const phone = useLive(clients).data?.find(value.clientId)?.phoneE164;
  const leave = useLeave(orderHref(id));
  const { attempt, isBusy, error, clear, isHere } = useAttempt(errorText);
  const [quoting] = useState(() => quotingOf(order));
  const [text, setText] = useState(() => quoteText(openingInput(value, parts.list, book.find), category, pricing));
  /** As it is stored, or as it opened. */
  const [saved, setSaved] = useState(text);
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [step, setStep] = useState<Step>();
  const isDone = useRef(false);
  const form = useFormFocus(attempts);

  const partOf = (line: LineText) => ({ ...partOfLine(parts.list, line.id), state: current(parts.list).find((part) => part.id === line.id)?.value.state });
  const errors = new Map(text.lines.map((line) => [line.id, lineErrors(line, partOf(line).purchased?.quantity, pricing)]));
  const isReady = ({ id: lineId }: LineText) => !hasErrors(errors.get(lineId) ?? { shops: {} });
  const unready = text.lines.filter((line) => !isReady(line));
  const ofValues = valueErrors(text, pricing);
  const priced = priceQuote(inputOf(text, isReady, today, pricing), pricing);
  const isWrong = unready.length > 0 || Object.keys(ofValues).length > 0;
  const isFar = isTooFar(priced.adjustments);
  const isDirty = stable(text) !== stable(saved);
  const shown = attempts > 0 ? ofValues : {};

  const blocker = useBlocker({
    shouldBlockFn: () => !isDone.current && (isDirty || isBusy),
    enableBeforeUnload: () => !isDone.current && (isDirty || isBusy),
    withResolver: true,
  });

  const set = (next: Partial<QuoteText>) => setText((now) => ({ ...now, ...next }));
  const change = (lineId: string, update: Update) => setText((now) => ({ ...now, lines: now.lines.map((line) => (line.id === lineId ? update(line) : line)) }));
  const toggle = (lineId: string) => setOpen((now) => (now.has(lineId) ? new Set([...now].filter((each) => each !== lineId)) : new Set([...now, lineId])));
  const add = () => {
    const line = newLine(newLineId(), model);
    set({ lines: [...text.lines, line] });
    setAdded(new Set([...added, line.id]));
    setOpen(new Set([line.id]));
  };

  /** Says what is wrong. True when nothing is. */
  const validate = () => {
    if (!isWrong) return true;
    setOpen(new Set([...open, ...unready.map((line) => line.id)]));
    setAttempts(attempts + 1);
    return false;
  };

  const review = (event: FormEvent) => {
    event.preventDefault();
    clear();
    if (online && !isBusy && validate() && !isFar) setStep({ ask: 'review' });
  };

  const store = async () => {
    const isEmpty = stable(priced.input) === stable(EMPTY_QUOTE);
    await saveDraft(quoting, isEmpty ? undefined : priced.input);
    setSaved(text);
    showNotice(isEmpty ? 'Rascunho apagado' : 'Rascunho guardado');
  };

  /** Back to where it was opened from, with what can still be undone. */
  const finish = (done: Done) => {
    const { before, outcome } = done;
    const after = outcome.order;
    if (before.status === after.status) showNotice('Orçamento gravado');
    else noticeUndo(`${numberOf(after)}: ${STATUS_LABELS[after.status]}`, () => undo(id, done));
    if (isHere.current) leave();
  };

  const send = (sending: Sending) =>
    void attempt(async () => {
      const done = await sendQuote(quoting, priced, sending);
      isDone.current = true;
      const { quote } = done.outcome.order;
      if (sending.channel !== 'whatsapp' || !phone || !quote || !isHere.current) return finish(done);
      const message = quoteMessage(value, quote);
      setStep({ ask: 'whatsapp', done, text: message, href: whatsAppHref(phone, message) });
    });

  const about = [numberOf(value), model].join(' · ');
  const problem = online ? error : 'Sem ligação. O Hub só guarda com ligação; a app funciona sem rede.';
  const frame = { about, onCancel: () => !isBusy && setStep(undefined), isBusy, disabled: !online, error: problem };
  const kept = new Set(text.lines.map((line) => line.id));
  const leftOut = current(parts.list).flatMap(({ id: partId, value: part }) => (part.state === 'planned' || part.isExtra || kept.has(partId) ? [] : [part.description]));

  return (
    <>
      <form ref={form} onSubmit={review} noValidate className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          <Section title={`Peças${text.lines.length > 0 ? ` · ${text.lines.length}` : ''}`}>
            {text.lines.length === 0 && <p className="text-muted-foreground text-sm">Sem peças: o orçamento é só mão de obra.</p>}
            <ul className="space-y-2">
              {text.lines.map((line) => (
                <LineCard
                  key={line.id}
                  line={line}
                  priced={priced.lines.find(({ input }) => input.id === line.id)}
                  errors={errors.get(line.id) ?? { shops: {} }}
                  showsErrors={attempts > 0}
                  isOpen={open.has(line.id)}
                  isNew={added.has(line.id)}
                  part={partOf(line)}
                  hosts={text.lines.filter((other) => other.id !== line.id && !other.isGift)}
                  category={category}
                  pricing={pricing}
                  book={book}
                  today={today}
                  onToggle={() => toggle(line.id)}
                  onChange={(update) => change(line.id, update)}
                  onRemove={() => set({ lines: text.lines.filter((other) => other.id !== line.id) })}
                />
              ))}
            </ul>
            <Button variant="outline" disabled={text.lines.length >= MAX_LINES} onClick={add}>
              Juntar peça
            </Button>
          </Section>
          <Section title="Valores">
            <div className="grid gap-4 sm:grid-cols-2">
              <AmountField label="Mão de obra de partida" value={text.labor} hint={`Se ficar vazio: ${formatCents(pricing.defaultLaborCents)}`} error={shown.labor} onChange={(labor) => set({ labor })} />
              <AmountField label="Custo dos portes (opcional)" value={text.shipping} error={shown.shipping} onChange={(shipping) => set({ shipping })} />
              <Check label="Escrever o total" hint="Sem ajuste automático." checked={text.isTyped} onChange={(isTyped) => set({ isTyped })} />
              {text.isTyped && (
                <AmountField label="Total" value={text.total} hint={`Múltiplo de ${formatCents(pricing.totalStepCents)}`} error={shown.total} autoFocus={text.total === ''} onChange={(total) => set({ total })} />
              )}
            </div>
          </Section>
        </div>

        <div className="min-w-0 space-y-4 lg:sticky lg:top-20">
          <Section title="Para o cliente">
            <ClientQuote quote={toQuote(priced, today, 'inPerson')} />
            <Warnings priced={priced} unready={unready.length} isFar={isFar} pricing={pricing} />
          </Section>
          <Internal priced={priced} pricing={pricing} />
          <div className="space-y-2">
            <p role="alert" className="text-destructive text-sm empty:hidden">
              {step ? '' : problem}
            </p>
            {isOutdated(error) && (
              <div className="space-y-2">
                <p className="text-sm">Ao ver como ficou, perde o que escreveu aqui e ainda não guardou.</p>
                <Button variant="outline" size="sm" onClick={onReload}>
                  Ver como ficou
                </Button>
              </div>
            )}
            <div className="flex flex-col gap-2">
              <Button type="submit" disabled={!online || isBusy}>
                Rever e enviar
              </Button>
              <Button variant="outline" disabled={!online || isBusy || !isDirty} onClick={() => validate() && void attempt(store)}>
                {isBusy && !step ? 'A guardar…' : 'Guardar rascunho'}
              </Button>
              <Button variant="ghost" disabled={isBusy} onClick={() => setStep({ ask: 'clear' })}>
                Começar de novo
              </Button>
            </div>
          </div>
        </div>
      </form>

      <Modal open={step?.ask === 'review' || step?.ask === 'whatsapp'} onClose={() => (step?.ask === 'whatsapp' ? finish(step.done) : frame.onCancel())}>
        {step?.ask === 'review' && (
          <ReviewForm frame={frame} quote={toQuote(priced, today, 'inPerson')} hasPhone={phone !== undefined} needsReason={isApproved(value)} leftOut={leftOut} onSend={send} />
        )}
        {step?.ask === 'whatsapp' && <WhatsAppStep about={about} text={step.text} href={step.href} onDone={() => finish(step.done)} />}
      </Modal>
      <ConfirmDialog
        open={step?.ask === 'clear'}
        onOpenChange={(isOpen) => !isOpen && setStep(undefined)}
        title="Começar de novo?"
        description="As peças e os valores desta página são apagados. O que já foi enviado ao cliente fica."
        confirmLabel="Começar de novo"
        destructive
        onConfirm={() => {
          setText(quoteText(EMPTY_QUOTE, category, pricing));
          setAttempts(0);
        }}
      />
      <Modal open={blocker.status === 'blocked'} onClose={() => blocker.reset?.()}>
        <ModalForm
          about={about}
          title="Sair do orçamento?"
          submitLabel="Guardar rascunho"
          cancelLabel="Continuar aqui"
          isBusy={isBusy}
          disabled={!online}
          error={problem}
          onCancel={() => blocker.reset?.()}
          onSubmit={() => {
            if (!validate()) return blocker.reset?.();
            void attempt(async () => {
              await store();
              isDone.current = true;
              blocker.proceed?.();
            });
          }}
          extra={
            <Button variant="destructive" onClick={() => blocker.proceed?.()}>
              Sair sem guardar
            </Button>
          }
        >
          <p className="text-sm">{isBusy ? 'O orçamento está a ser guardado e pode ficar gravado na mesma.' : 'Há alterações por guardar.'}</p>
        </ModalForm>
      </Modal>
    </>
  );
}

const WARNINGS: Record<TechQuoteWarning, (pricing: TechPricing) => string> = {
  belowMinProfit: ({ minProfitCents }) => `Lucro abaixo de ${formatCents(minProfitCents)}`,
  negativeLabor: () => 'Mão de obra negativa: o total fica abaixo das peças',
  aboveCompetitor: () => 'Preço acima da concorrência',
  referenceMissing: () => 'Sem referência completa: faltam preços das lojas',
};

function Warnings({ priced, unready, isFar, pricing }: { priced: PricedQuote; unready: number; isFar: boolean; pricing: TechPricing }) {
  const texts = [
    ...(unready > 0 ? [`Falta completar ${counted(unready, 'peça, que ainda não conta', 'peças, que ainda não contam')} no total`] : []),
    ...(isFar ? ['O preço das lojas é muito maior do que este orçamento. Confirme-o, ou escreva o total.'] : []),
    ...priced.warnings.map((warning) => WARNINGS[warning](pricing)),
  ];
  return (
    <ul role="status" className="space-y-1 text-sm empty:hidden">
      {texts.map((text) => {
        const Icon = text === WARNINGS.referenceMissing(pricing) ? Info : CircleAlert;
        return (
          <li key={text} className="flex items-start gap-2">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0">{text}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Costs, profit and shops, and why the total is not simply the sum. */
function Internal({ priced, pricing }: { priced: PricedQuote; pricing: TechPricing }) {
  const { comparison, perShop } = priced;
  const why = explanation(priced, pricing);
  return (
    <OwnerOnly about="Custos, margem, lucro e lojas">
      <QuoteForecast quote={toQuote(priced, '', 'inPerson')} internal={toInternal(priced)} pricing={pricing} />
      {perShop.length > 0 && (
        <dl className="space-y-1">
          {perShop.map(({ shop, total }) => (
            <Amount key={shop.id} label={shop.name} value={total === undefined ? 'Sem preço' : formatCents(total)} />
          ))}
          {comparison?.targetCents !== undefined && <Amount label="Alvo" value={formatCents(comparison.targetCents)} />}
          {comparison?.ceilingCents !== undefined && <Amount label="Teto" value={formatCents(comparison.ceilingCents)} />}
        </dl>
      )}
      {why && <p className="text-muted-foreground text-xs">{why}</p>}
    </OwnerOnly>
  );
}

function explanation({ adjustments, roundedTotal, total, comparison, profit }: PricedQuote, { competitorStepCents }: TechPricing): string | undefined {
  const { targetCents, ceilingCents } = comparison ?? {};
  if (roundedTotal === undefined || targetCents === undefined || ceilingCents === undefined) return undefined;
  const [from, to, target, ceiling, step] = [roundedTotal, total, targetCents, ceilingCents, competitorStepCents].map(formatCents);
  switch (adjustments.at(-1)?.reason) {
    case 'belowTarget':
      return `Total de ${from} para ${to}, para chegar ao alvo de ${target}.`;
    case 'aboveTarget':
      return `Total de ${from} para ${to}: estava acima do teto de ${ceiling}.`;
    case 'plus5WouldExceedCeiling':
      return `Fica em ${to}, abaixo do alvo de ${target}: mais ${step} passaria o teto de ${ceiling}.`;
    case 'minProfitFloor':
      return `Fica em ${to}: menos ${step} deixaria um lucro de ${formatCents(profit - competitorStepCents)}, abaixo do mínimo.`;
    default:
      return undefined;
  }
}
