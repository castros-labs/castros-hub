// Recommendations of a client: who recommended them, whom they brought, and the thank-yous (RF-TECH-87…89).
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { DateField, dateError, REQUIRED, TextField } from '../../../components/fields.tsx';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { showNotice } from '../../../components/notice.tsx';
import { Section } from '../../../components/Section.tsx';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { Modal, ModalForm } from '../../../components/ui/modal.tsx';
import type { TechClient, TechReferralReward } from '../../../contracts/index.ts';
import { useAttempt } from '../../../core/attempt.ts';
import type { Docs } from '../../../core/firebase/documents.ts';
import { formatDate, formatInstantDate } from '../../../core/i18n/format.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { recommendedBy } from '../../../domain/tech/clients.ts';
import { saveReferral, saveReward, type RewardChange } from '../data/clientWrites.ts';
import { Field, linkClass } from '../parts.tsx';
import { clientHref } from '../search.ts';
import { errorText } from '../status/errors.ts';
import { referralText } from '../texts.tsx';
import { ReferralFields, referralAnswer, referralError, referralFields } from './ReferralFields.tsx';

const OFFLINE = 'Sem ligação. O Hub só guarda com ligação; a app funciona sem rede.';

/** Long texts, on a narrow page with large letters. */
const wrapping = 'h-auto min-h-8 max-w-full shrink whitespace-normal';

type DialogProps = { id: string; client: TechClient; onClose: () => void };

export function ReferralSection({ id, client, all }: { id: string; client: TechClient; all: Docs<TechClient> }) {
  const online = useOnline();
  const [open, setOpen] = useState<'referral' | 'reward'>();
  const [removing, setRemoving] = useState<RewardChange>();
  const { attempt, isBusy, error } = useAttempt(errorText);
  const brought = recommendedBy(all.list, id);
  const { answer, history } = client.referral;
  const referrer = answer.referredByClientId;
  const rewards = client.referralRewards ?? [];
  const close = () => setOpen(undefined);
  return (
    <Section title="Recomendações">
      <dl className="space-y-3">
        <Field label="Recomendado por">
          {referrer !== undefined && all.find(referrer) ? (
            <HrefLink href={clientHref(referrer)} className={linkClass}>
              {referralText(answer, all.find)}
            </HrefLink>
          ) : (
            referralText(answer, all.find)
          )}
        </Field>
        {(history?.length ?? 0) > 0 && (
          <Field label="Respostas anteriores">
            {history
              ?.map(({ at, from, to }) => `${formatInstantDate(new Date(at))} · ${referralText(from, all.find)} → ${referralText(to, all.find)}`)
              .reverse()
              .join('\n')}
          </Field>
        )}
        {brought.length > 0 && (
          <Field label={`Recomendou · ${brought.length}`}>
            <span className="flex flex-col items-start">
              {brought.map((other) => (
                <HrefLink key={other.id} href={clientHref(other.id)} className={linkClass}>
                  {other.value.name}
                </HrefLink>
              ))}
            </span>
          </Field>
        )}
      </dl>
      {rewards.length > 0 && (
        <div>
          <h3 className="text-muted-foreground text-xs">Agradecimentos</h3>
          <ul className="text-sm">
            {rewards.map((reward, i) => (
              <li key={`${reward.on}${i}`} className="flex items-center justify-between gap-2">
                <span className="min-w-0 break-words">
                  {formatDate(reward.on)} · {reward.note}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={!online || isBusy}
                  aria-label={`Eliminar agradecimento de ${formatDate(reward.on)}`}
                  onClick={() => setRemoving({ reward, isRemoved: true, tried: new Set() })}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" className={wrapping} disabled={!online} onClick={() => setOpen('referral')}>
          Alterar quem recomendou
        </Button>
        <Button variant="outline" size="sm" className={wrapping} disabled={!online} onClick={() => setOpen('reward')}>
          Registar agradecimento
        </Button>
      </div>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <Modal open={open !== undefined} onClose={close}>
        {open === 'referral' && <ReferralForm id={id} client={client} all={all} onClose={close} />}
        {open === 'reward' && <RewardForm id={id} client={client} onClose={close} />}
      </Modal>
      <ConfirmDialog
        open={removing !== undefined}
        onOpenChange={(isOpen) => !isOpen && setRemoving(undefined)}
        title="Eliminar agradecimento?"
        description={removing ? `${removing.reward.note} · ${formatDate(removing.reward.on)}` : ''}
        confirmLabel="Eliminar"
        destructive
        onConfirm={() =>
          removing &&
          void attempt(async () => {
            await saveReward(id, removing);
            showNotice('Agradecimento eliminado');
          })
        }
      />
    </Section>
  );
}

function ReferralForm({ id, client, all, onClose }: DialogProps & { all: Docs<TechClient> }) {
  const online = useOnline();
  const [shown] = useState(client);
  const [value, setValue] = useState(() => referralFields(shown.referral.answer));
  const [attempts, setAttempts] = useState(0);
  const { attempt, isBusy, error } = useAttempt(errorText, onClose);
  // Nobody recommends themselves.
  const others = all.list.filter((other) => other.id !== id);
  const wrong = referralError(value, others);
  const submit = () => {
    setAttempts(attempts + 1);
    if (wrong) return;
    void attempt(async () => {
      await saveReferral(id, shown, referralAnswer(value));
      showNotice('Guardado');
    });
  };
  return (
    <ModalForm about={client.name} title="Quem recomendou?" submitLabel="Guardar" attempts={attempts} isBusy={isBusy} disabled={!online} error={online ? error : OFFLINE} onCancel={onClose} onSubmit={submit}>
      <ReferralFields value={value} clients={others} error={attempts > 0 ? wrong : undefined} onChange={setValue} />
    </ModalForm>
  );
}

function RewardForm({ id, client, onClose }: DialogProps) {
  const online = useOnline();
  const today = useToday();
  const [tried] = useState<RewardChange['tried']>(() => new Set());
  const [note, setNote] = useState('');
  const [on, setOn] = useState(today);
  const [attempts, setAttempts] = useState(0);
  const { attempt, isBusy, error } = useAttempt(errorText, onClose);
  const errors = { note: note.trim() ? undefined : REQUIRED, on: dateError(on, { max: today }) };
  const shown: Partial<typeof errors> = attempts > 0 ? errors : {};
  const submit = () => {
    setAttempts(attempts + 1);
    if (errors.note || errors.on) return;
    const reward: TechReferralReward = { on, note: note.trim() };
    void attempt(async () => {
      await saveReward(id, { reward, isRemoved: false, tried });
      showNotice('Agradecimento registado');
    });
  };
  return (
    <ModalForm about={client.name} title="Registar agradecimento" submitLabel="Guardar" attempts={attempts} isBusy={isBusy} disabled={!online} error={online ? error : OFFLINE} onCancel={onClose} onSubmit={submit}>
      <TextField label="O que ofereceu" value={note} maxLength={120} hint="Exemplo: desconto na próxima reparação." error={shown.note} autoFocus onChange={setNote} />
      <DateField label="Data" value={on} max={today} error={shown.on} onChange={setOn} />
    </ModalForm>
  );
}
