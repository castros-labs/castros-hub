// Asks for an unlock code (RF-TECH-74). What is typed is seen, because the owner checks it with the client, but it cannot
// be copied.
import { useId } from 'react';
import { Choice, control, Field, REQUIRED } from '../../../components/fields.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { CodeDraft } from '../../../domain/tech/intake.ts';
import { encodePattern, MIN_DOTS } from '../../../domain/tech/unlockPattern.ts';
import { CODE_LABELS } from '../texts.tsx';
import { PatternInput } from './Pattern.tsx';

/** `none`: the client gave no code. Empty: not answered yet. */
export type CodeText = { type: '' | 'none' | CodeDraft['type']; text: string; path: readonly number[] };

export const NO_CODE_TEXT: CodeText = { type: '', text: '', path: [] };
export const PIN_TEXT: CodeText = { type: 'pin', text: '', path: [] };

export function codeErrors({ type, text, path }: CodeText): { type?: string; value?: string } {
  if (type === '') return { type: 'Escolha uma opção.' };
  if (type === 'none') return {};
  if (type === 'pattern') return path.length < MIN_DOTS ? { value: `O padrão tem de ligar pelo menos ${MIN_DOTS} pontos.` } : {};
  return text.trim() ? {} : { value: REQUIRED };
}

/** Of one without errors. */
export function codeDraft({ type, text, path }: CodeText): CodeDraft | undefined {
  if (type === '' || type === 'none') return undefined;
  return { type, value: type === 'pattern' ? encodePattern(path) : text };
}

const TYPES = [
  ['pin', CODE_LABELS.pin],
  ['password', CODE_LABELS.password],
  ['pattern', CODE_LABELS.pattern],
] as const;

const keep = (event: { preventDefault: () => void }) => event.preventDefault();

export function UnlockCodeFields({ value, errors, canBeNone = false, onChange }: { value: CodeText; errors: ReturnType<typeof codeErrors>; canBeNone?: boolean; onChange: (value: CodeText) => void }) {
  const noteId = useId();
  const { type, text, path } = value;
  return (
    <div className="space-y-3">
      <Choice<CodeText['type']>
        label="Tipo de código"
        options={canBeNone ? [['none', 'Sem código'], ...TYPES] : TYPES}
        value={type}
        error={errors.type}
        onChange={(next) => onChange({ type: next, text: '', path: [] })}
      />
      {(type === 'pin' || type === 'password') && (
        <Field label="Código" error={errors.value}>
          {(aria) => (
            <input
              {...aria}
              value={text}
              onChange={(e) => onChange({ ...value, text: type === 'pin' ? e.target.value.replace(/\D/g, '') : e.target.value })}
              onCopy={keep}
              onCut={keep}
              onDragStart={keep}
              inputMode={type === 'pin' ? 'numeric' : 'text'}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={64}
              className={control}
            />
          )}
        </Field>
      )}
      {type === 'pattern' && (
        <div className="space-y-2 text-center">
          <p id={noteId} className={errors.value ? 'text-destructive text-sm' : 'text-muted-foreground text-sm'}>
            {errors.value ?? 'Desenhe o padrão com o rato ou o dedo.'}
          </p>
          <PatternInput path={path} describedBy={noteId} isInvalid={errors.value !== undefined} onChange={(next) => onChange({ ...value, path: next })} />
          <Button variant="outline" size="sm" disabled={path.length === 0} onClick={() => onChange({ ...value, path: [] })}>
            Limpar
          </Button>
        </div>
      )}
    </div>
  );
}
