// About the code of a device: "Ainda é este?" when there is one, and the code itself when there is none (RF-TECH-74, 75,
// 78). The intake and the return in warranty ask the same.
import { Choice } from '../../../components/fields.tsx';
import type { TechUnlockCode } from '../../../contracts/index.ts';
import type { CodeAnswer } from '../../../domain/tech/intake.ts';
import { UnlockCode } from './UnlockCode.tsx';
import { codeDraft, codeErrors, NO_CODE_TEXT, PIN_TEXT, UnlockCodeFields, type CodeText } from './UnlockCodeFields.tsx';

export type CodeReply = {
  /** About the stored code. */
  same: '' | 'keep' | 'change' | 'remove';
  /** The stored code that was asked about: another one asks again. */
  about: string | undefined;
  code: CodeText;
};

export const NO_REPLY: CodeReply = { same: '', about: undefined, code: NO_CODE_TEXT };

const sameOf = ({ same, about }: CodeReply, stored: TechUnlockCode) => (about === stored.updatedAt ? same : '');

export function replyErrors(reply: CodeReply, stored: TechUnlockCode | undefined): ReturnType<typeof codeErrors> & { same?: string } {
  if (!stored) return codeErrors(reply.code);
  const same = sameOf(reply, stored);
  if (same === '') return { same: 'Escolha uma opção.' };
  return same === 'change' ? codeErrors(reply.code) : {};
}

/** Of a reply without errors. Undefined: nothing to write. */
export function answerOf(reply: CodeReply, stored: TechUnlockCode | undefined): CodeAnswer | undefined {
  const same = stored && sameOf(reply, stored);
  if (same === 'keep' || same === 'remove') return { shown: stored, next: same };
  const next = codeDraft(reply.code);
  return next && { shown: stored, next };
}

export function CodeQuestion({
  reply,
  stored,
  number,
  errors,
  onChange,
}: {
  reply: CodeReply;
  stored: TechUnlockCode | undefined;
  number: string | undefined;
  errors: ReturnType<typeof replyErrors>;
  onChange: (reply: CodeReply) => void;
}) {
  if (!stored) return <UnlockCodeFields value={reply.code} errors={errors} canBeNone onChange={(code) => onChange({ ...reply, code })} />;
  const same = sameOf(reply, stored);
  return (
    <div className="space-y-3">
      <UnlockCode key={stored.updatedAt} code={stored} number={number} isAsking />
      <Choice<CodeReply['same']>
        label="Ainda é este?"
        isTitled
        options={[
          ['keep', 'Sim'],
          ['change', 'Alterar'],
          ['remove', 'Remover'],
        ]}
        value={same}
        error={errors.same}
        onChange={(next) => onChange({ same: next, about: stored.updatedAt, code: next === 'change' ? PIN_TEXT : NO_CODE_TEXT })}
      />
      {same === 'change' && <UnlockCodeFields value={reply.code} errors={errors} onChange={(code) => onChange({ ...reply, code })} />}
    </div>
  );
}
