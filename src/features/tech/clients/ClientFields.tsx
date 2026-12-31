// The form of a client (RF-TECH-01): in the intake and on its own page.
import { REQUIRED, TextArea, TextField } from '../../../components/fields.tsx';
import type { TechClient } from '../../../contracts/index.ts';
import { normalizePhone } from '../../../domain/shared/phone.ts';
import type { ClientDraft } from '../../../domain/tech/intake.ts';
import { phoneText } from '../texts.tsx';

/** What is typed. */
export type ClientText = { name: string; phone: string; email: string; notes: string };

export const clientText = (client?: TechClient): ClientText => ({
  name: client?.name ?? '',
  phone: client?.phoneE164 ? phoneText(client.phoneE164) : '',
  email: client?.email ?? '',
  notes: client?.notes ?? '',
});

const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);

export const clientErrors = ({ name, phone, email }: ClientText) => ({
  name: name.trim() ? undefined : REQUIRED,
  phone: phone.trim() && !normalizePhone(phone) ? 'Número inválido. Se for de outro país, comece pelo indicativo: +34…' : undefined,
  email: email.trim() && !isEmail(email.trim()) ? 'E-mail inválido.' : undefined,
});

export const clientDraft = ({ name, phone, email, notes }: ClientText): ClientDraft => ({ name, phoneE164: normalizePhone(phone), email, notes });

export function ClientFields({
  text,
  errors,
  autoFocus,
  onChange,
}: {
  text: ClientText;
  errors: Partial<ReturnType<typeof clientErrors>>;
  autoFocus?: boolean;
  onChange: (text: ClientText) => void;
}) {
  return (
    <>
      <TextField label="Nome" value={text.name} maxLength={80} error={errors.name} autoFocus={autoFocus} isPersonal onChange={(name) => onChange({ ...text, name })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Telefone (opcional)" value={text.phone} maxLength={40} inputMode="tel" error={errors.phone} isPersonal onChange={(phone) => onChange({ ...text, phone })} />
        <TextField label="E-mail (opcional)" value={text.email} maxLength={254} inputMode="email" error={errors.email} isPersonal onChange={(email) => onChange({ ...text, email })} />
      </div>
      <TextArea label="Notas (opcional)" value={text.notes} maxLength={1000} rows={2} onChange={(notes) => onChange({ ...text, notes })} />
    </>
  );
}
