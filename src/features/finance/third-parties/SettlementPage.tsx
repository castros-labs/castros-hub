import { createLazyRoute } from '@tanstack/react-router';
import { FormPage, Waiting } from '../FormPage.tsx';
import { useLeave } from '../../../core/leave.ts';
import { useLedger } from '../transactions/ledger.ts';
import { SettlementForm, settlementWith } from './SettlementForm.tsx';

export const Route = createLazyRoute('/finance/terceiros/$id/acerto')({ component: SettlementPage });

/** "Registar acerto" (RF-FIN-16). One that exists is edited in the page of the transactions. */
function SettlementPage() {
  const { id } = Route.useParams();
  const { ledger, failed } = useLedger();
  const leave = useLeave(`/finance/terceiros/${id}`);
  const person = ledger?.people.find(id);
  return (
    <FormPage title={person ? settlementWith(person.name) : 'Acerto'}>
      {ledger && person ? (
        <SettlementForm key={id} ledger={ledger} personId={id} person={person} onLeave={leave} />
      ) : ledger ? (
        <p className="text-sm">Esta pessoa já não existe.</p>
      ) : (
        <Waiting failed={failed} />
      )}
    </FormPage>
  );
}
