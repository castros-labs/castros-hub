// The form of a device (RF-TECH-04): in the intake and on its own page.
import { control, Field, TextArea, TextField } from '../../../components/fields.tsx';
import type { DeviceCategory, TechDevice } from '../../../contracts/index.ts';
import type { DeviceDraft } from '../../../domain/tech/intake.ts';
import { CATEGORY_LABELS, NO_PERSONAL_DATA } from '../texts.tsx';

/** What is typed. */
export type DeviceText = Omit<DeviceDraft, 'category'> & { category: DeviceCategory | '' };

export const deviceText = (device?: TechDevice): DeviceText => ({
  category: device?.category ?? '',
  brand: device?.brand ?? '',
  model: device?.model ?? '',
  serialOrImei: device?.serialOrImei ?? '',
  notes: device?.notes ?? '',
});

export const deviceErrors = ({ category, brand, model }: DeviceText) => ({
  category: category === '' ? 'Escolha a categoria.' : undefined,
  model: !brand.trim() && !model.trim() ? 'Indique a marca ou o modelo.' : undefined,
});

/** Undefined without a category. */
export const deviceDraft = ({ category, ...text }: DeviceText): DeviceDraft | undefined => (category === '' ? undefined : { ...text, category });

const CATEGORIES = Object.entries(CATEGORY_LABELS) as [DeviceCategory, string][];

export function DeviceFields({ text, errors, onChange }: { text: DeviceText; errors: Partial<ReturnType<typeof deviceErrors>>; onChange: (text: DeviceText) => void }) {
  return (
    <>
      <Field label="Categoria" error={errors.category}>
        {(aria) => (
          <select {...aria} value={text.category} onChange={(e) => onChange({ ...text, category: e.target.value as DeviceText['category'] })} className={control}>
            <option value="">Escolher…</option>
            {CATEGORIES.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Marca" value={text.brand} maxLength={40} onChange={(brand) => onChange({ ...text, brand })} />
        <TextField label="Modelo" value={text.model} error={errors.model} onChange={(model) => onChange({ ...text, model })} />
      </div>
      <TextField label="N.º de série ou IMEI (opcional)" value={text.serialOrImei} maxLength={40} isPersonal onChange={(serialOrImei) => onChange({ ...text, serialOrImei })} />
      <TextArea label="Notas (opcional)" value={text.notes} maxLength={1000} rows={2} hint={NO_PERSONAL_DATA} onChange={(notes) => onChange({ ...text, notes })} />
    </>
  );
}
