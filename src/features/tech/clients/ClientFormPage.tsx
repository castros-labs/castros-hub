import { createLazyRoute } from '@tanstack/react-router';
import { useState } from 'react';
import type { TechClient } from '../../../contracts/index.ts';
import { saveClient } from '../data/clientWrites.ts';
import { clients } from '../data/tech.ts';
import { EditPage, SaveForm } from '../EditPage.tsx';
import { clientHref } from '../search.ts';
import { ClientFields, clientDraft, clientErrors, clientText } from './ClientFields.tsx';

export const Route = createLazyRoute('/tech/clientes/$id/editar')({ component: ClientFormPage });

function ClientFormPage() {
  const { id } = Route.useParams();
  return (
    <EditPage key={id} id={id} store={clients} title={() => 'Editar cliente'} what="Este cliente">
      {(props) => <Form {...props} />}
    </EditPage>
  );
}

/** RF-TECH-01. "Quem recomendou?" is changed on the page of the client. */
function Form({ id, shown, onReload }: { id: string; shown: TechClient; onReload: () => void }) {
  const [text, setText] = useState(() => clientText(shown));
  const [isTried, setTried] = useState(false);
  const errors = clientErrors(text);
  const isWrong = Object.values(errors).some(Boolean);
  return (
    <SaveForm href={clientHref(id)} onReload={onReload} onAttempt={() => setTried(true)} save={isWrong ? undefined : () => saveClient(id, shown, clientDraft(text))}>
      <ClientFields text={text} errors={isTried ? errors : {}} onChange={setText} />
    </SaveForm>
  );
}
