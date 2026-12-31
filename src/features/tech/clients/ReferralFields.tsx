// "Quem recomendou os seus serviços?" (RF-TECH-87).
import { useState } from 'react';
import { control, Field, REQUIRED, TextField } from '../../../components/fields.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { TechReferralAnswer, TechReferralSource } from '../../../contracts/index.ts';
import type { Client } from '../../../domain/tech/clients.ts';
import { cleanName } from '../../../domain/tech/intake.ts';
import { SOURCE_LABELS } from '../texts.tsx';
import { ClientPicker } from './ClientPicker.tsx';

/** What is chosen and typed. */
export type ReferralText = { source: TechReferralSource; clientId: string; person: string; other: string };

export const referralFields = (answer?: TechReferralAnswer): ReferralText => ({
  source: answer?.source ?? 'unknown',
  clientId: answer?.referredByClientId ?? '',
  person: answer?.referredByName ?? '',
  other: answer?.note ?? '',
});

const find = (clients: readonly Client[], id: string) => clients.find((client) => client.id === id);

/** `clients`: the ones that can be chosen. */
export function referralError({ source, clientId, person, other }: ReferralText, clients: readonly Client[]): string | undefined {
  if (source === 'client') return find(clients, clientId) ? undefined : 'Escolha o cliente.';
  return (source === 'person' && !person.trim()) || (source === 'other' && !other.trim()) ? REQUIRED : undefined;
}

export function referralAnswer({ source, clientId, person, other }: ReferralText): TechReferralAnswer {
  if (source === 'client') return { source, referredByClientId: clientId };
  if (source === 'person') return { source, referredByName: cleanName(person) };
  return source === 'other' ? { source, note: other.trim() } : { source };
}

const SOURCES = Object.entries(SOURCE_LABELS) as [TechReferralSource, string][];

export function ReferralFields({ value, clients, error, onChange }: { value: ReferralText; clients: readonly Client[]; error?: string | undefined; onChange: (value: ReferralText) => void }) {
  const chosen = find(clients, value.clientId);
  // What had the focus is replaced by the other one.
  const [isSwapped, setSwapped] = useState(false);
  const setClient = (clientId: string) => {
    setSwapped(true);
    onChange({ ...value, clientId });
  };
  return (
    <>
      <Field label="Quem recomendou os seus serviços?">
        {(aria) => (
          <select {...aria} value={value.source} onChange={(e) => onChange({ ...value, source: e.target.value as TechReferralSource })} className={control}>
            {SOURCES.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        )}
      </Field>
      {value.source === 'client' &&
        (chosen ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
            <span className="min-w-0 break-words">Recomendado por {chosen.value.name}</span>
            <Button variant="outline" size="sm" autoFocus={isSwapped} onClick={() => setClient('')}>
              Trocar
            </Button>
          </div>
        ) : (
          <ClientPicker label="Cliente que recomendou" clients={clients} error={error} autoFocus={isSwapped} onPick={setClient} />
        ))}
      {value.source === 'person' && (
        <TextField label="Nome da pessoa" value={value.person} maxLength={80} error={error} isPersonal onChange={(person) => onChange({ ...value, person })} />
      )}
      {value.source === 'other' && <TextField label="Como chegou até si?" value={value.other} maxLength={120} error={error} onChange={(other) => onChange({ ...value, other })} />}
    </>
  );
}
