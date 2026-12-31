import { useState } from 'react';
import { control, Field } from '../../../components/fields.tsx';
import { matchesClient, type Client } from '../../../domain/tech/clients.ts';
import { phoneText } from '../texts.tsx';

const SHOWN = 6;

/** Finds a client by name or phone (RF-TECH-02). What is typed stays here: it is personal data. */
export function ClientPicker({
  label,
  clients,
  error,
  autoFocus,
  onPick,
}: {
  label: string;
  clients: readonly Client[];
  error?: string | undefined;
  autoFocus?: boolean;
  onPick: (id: string) => void;
}) {
  const [text, setText] = useState('');
  const found = text.trim() ? clients.filter(({ value }) => matchesClient(value, text)) : [];
  const [only] = found;
  return (
    <div className="space-y-2">
      <Field label={label} error={error}>
        {(aria) => (
          <input
            {...aria}
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              // It would send the whole form.
              e.preventDefault();
              if (only && found.length === 1) onPick(only.id);
            }}
            placeholder="Nome ou telefone"
            autoFocus={autoFocus}
            autoComplete="off"
            spellCheck={false}
            className={control}
          />
        )}
      </Field>
      <p role="status" className="text-muted-foreground text-sm empty:hidden">
        {text.trim() && found.length === 0 ? 'Nenhum cliente encontrado.' : found.length > SHOWN && `${found.length} clientes. Escreva mais para encontrar o certo.`}
      </p>
      {found.length > 0 && (
        <ul className="divide-y rounded-md border">
          {found.slice(0, SHOWN).map(({ id, value }) => (
            <li key={id}>
              <button type="button" onClick={() => onPick(id)} className="hover:bg-accent focus-visible:ring-ring/50 block w-full rounded-md px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px]">
                <span className="block font-medium break-words">{value.name}</span>
                <span className="text-muted-foreground block text-xs">{value.phoneE164 ? phoneText(value.phoneE164) : 'Sem telefone'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
