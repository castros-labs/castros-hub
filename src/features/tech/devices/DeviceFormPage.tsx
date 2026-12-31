import { createLazyRoute } from '@tanstack/react-router';
import { useState } from 'react';
import type { TechDevice } from '../../../contracts/index.ts';
import { saveDevice } from '../data/deviceWrites.ts';
import { devices } from '../data/tech.ts';
import { EditPage, SaveForm } from '../EditPage.tsx';
import { deviceHref } from '../search.ts';
import { DeviceFields, deviceDraft, deviceErrors, deviceText } from './DeviceFields.tsx';

export const Route = createLazyRoute('/tech/equipamentos/$id/editar')({ component: DeviceFormPage });

function DeviceFormPage() {
  const { id } = Route.useParams();
  return (
    <EditPage key={id} id={id} store={devices} title={() => 'Editar equipamento'} what="Este equipamento">
      {(props) => <Form {...props} />}
    </EditPage>
  );
}

/** RF-TECH-04. The code is changed on the page of the device. */
function Form({ id, shown, onReload }: { id: string; shown: TechDevice; onReload: () => void }) {
  const [text, setText] = useState(() => deviceText(shown));
  const [isTried, setTried] = useState(false);
  const errors = deviceErrors(text);
  const draft = Object.values(errors).some(Boolean) ? undefined : deviceDraft(text);
  return (
    <SaveForm href={deviceHref(id)} onReload={onReload} onAttempt={() => setTried(true)} save={draft && (() => saveDevice(id, shown, draft))}>
      <DeviceFields text={text} errors={isTried ? errors : {}} onChange={setText} />
      <p className="text-muted-foreground text-sm">As reparações já criadas ficam com os dados que o equipamento tinha na receção.</p>
    </SaveForm>
  );
}
