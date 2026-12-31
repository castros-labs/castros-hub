import { createLazyRoute } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceCategory, FinanceCategoryGroup } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { categories } from '../data/finance.ts';
import { newId } from '../data/server.ts';
import { saveCategory, setCategoryArchived } from '../data/setupWrites.ts';
import { EditForm } from '../../../core/EditForm.tsx';
import { control, Field, REQUIRED, TextField } from '../../../components/fields.tsx';
import { FormPage, Waiting } from '../FormPage.tsx';
import { useLeave } from '../../../core/leave.ts';
import { GROUP_LABELS } from '../texts.tsx';
import { useAttempt } from '../transactions/ledger.ts';
import { CATEGORY_ICONS } from './icons.ts';

export const NewRoute = createLazyRoute('/finance/categorias/nova')({ component: NewCategoryPage });
export const EditRoute = createLazyRoute('/finance/categorias/$id')({ component: EditCategoryPage });

const GROUPS = Object.keys(GROUP_LABELS) as FinanceCategoryGroup[];

function NewCategoryPage() {
  return (
    <FormPage title="Nova categoria">
      <CategoryForm />
    </FormPage>
  );
}

function EditCategoryPage() {
  const { id } = EditRoute.useParams();
  return <Edit key={id} id={id} />;
}

function Edit({ id }: { id: string }) {
  const { data: all, failed } = useLive(categories);
  // The form keeps what it started with: only what is changed against it is written.
  const [shown, setShown] = useState<FinanceCategory>();
  const live = all?.find(id);
  if (!shown && live) setShown(live);
  return (
    <FormPage title="Editar categoria">
      {shown ? (
        <>
          {live?.archived && <p className="text-muted-foreground text-sm">Arquivada: não aparece ao registar movimentos.</p>}
          <CategoryForm before={{ id, value: shown }} />
          {live && !live.system && <Archive id={id} archived={live.archived} />}
        </>
      ) : all ? (
        <p className="text-sm">Esta categoria já não existe.</p>
      ) : (
        <Waiting failed={failed} />
      )}
    </FormPage>
  );
}

/** RF-FIN-07. The group never changes: past months were counted with it. */
function CategoryForm({ before }: { before?: Doc<FinanceCategory> }) {
  const leave = useLeave('/finance/categorias');
  const { attempt, isBusy, error } = useAttempt(leave);
  const [id] = useState(() => before?.id ?? newId());
  const [name, setName] = useState(before?.value.name ?? '');
  const [group, setGroup] = useState<FinanceCategoryGroup>(before?.value.group ?? 'essentials');
  const [icon, setIcon] = useState(before?.value.icon ?? 'label');
  const [attempts, setAttempts] = useState(0);
  const nameError = name.trim() === '' ? REQUIRED : undefined;
  const isSystem = before?.value.system ?? false;

  const submit = () => {
    setAttempts((count) => count + 1);
    if (nameError) return;
    void attempt(async () => {
      await saveCategory(id, { name: name.trim(), icon, group }, before?.value);
      showNotice('Guardado');
    });
  };

  return (
    <EditForm attempts={attempts} error={error} isBusy={isBusy} onSubmit={submit} onCancel={leave}>
      <TextField label="Nome" value={name} error={attempts > 0 ? nameError : undefined} autoFocus={!before} onChange={setName} />
      <Field
        label="Grupo"
        hint={
          isSystem
            ? 'Categoria do sistema: pode mudar o nome e o ícone, mas não arquivar.'
            : before
              ? 'O grupo não muda depois de criar a categoria.'
              : 'Decide se conta como gasto, rendimento ou atividade.'
        }
      >
        {(aria) => (
          <select {...aria} value={group} disabled={before !== undefined} onChange={(e) => setGroup(e.target.value as FinanceCategoryGroup)} className={control}>
            {GROUPS.filter((each) => each !== 'neutral' || group === 'neutral').map((each) => (
              <option key={each} value={each}>
                {GROUP_LABELS[each]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <IconField value={icon} onChange={setIcon} />
    </EditForm>
  );
}

function IconField({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">Ícone</legend>
      <div className="flex flex-wrap gap-1">
        {Object.entries(CATEGORY_ICONS).map(([key, [Icon, label]]) => (
          <label
            key={key}
            title={label}
            className="hover:bg-accent has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-ring/50 flex size-10 cursor-pointer items-center justify-center rounded-md has-focus-visible:ring-[3px]"
          >
            <input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} aria-label={label} className="sr-only" />
            <Icon aria-hidden className="size-5" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Archive({ id, archived }: { id: string; archived: boolean }) {
  const online = useOnline();
  const leave = useLeave('/finance/categorias');
  const { attempt, isBusy, error } = useAttempt(leave);
  return (
    <div className="space-y-2 border-t pt-4">
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <Button
        variant="outline"
        disabled={!online || isBusy}
        onClick={() =>
          void attempt(async () => {
            await setCategoryArchived(id, !archived);
            showNotice(archived ? 'De volta à lista.' : 'Categoria arquivada.');
          })
        }
      >
        {archived ? 'Desarquivar' : 'Arquivar'}
      </Button>
      {!archived && <p className="text-muted-foreground text-sm">Os movimentos antigos ficam com a categoria.</p>}
    </div>
  );
}
