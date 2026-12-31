import { createLazyRoute } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Empty, InvalidNotice } from '../../../components/states.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { formatDate } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { dateOfInstant } from '../../../domain/shared/dates.ts';
import { counted } from '../../../domain/shared/text.ts';
import { cameFrom, matchesClient } from '../../../domain/tech/clients.ts';
import { clients, workOrders } from '../data/tech.ts';
import { useMore, useSearchText } from '../hooks.ts';
import { More, searchClass, Waiting } from '../parts.tsx';
import { clientHref } from '../search.ts';
import { periodName, phoneText, SOURCE_LABELS } from '../texts.tsx';

export const Route = createLazyRoute('/tech/clientes')({ component: ClientsPage });

/** Clients by name (RF-TECH-02). The text of the search is not in the address: it is a name or a phone. */
function ClientsPage() {
  const { origem, novos } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [text, setText] = useSearchText();
  const { limit, more } = useMore();
  const { data, failed } = useLive(clients);
  const orders = useLive(workOrders).data;
  const found = (data?.list ?? []).filter(
    ({ value, createdAt }) =>
      (!origem || cameFrom(value, origem)) &&
      (!novos || (createdAt !== undefined && dateOfInstant(createdAt).startsWith(novos))) &&
      matchesClient(value, text),
  );
  const chips = [
    origem && (origem === 'boca-a-boca' ? 'Boca a boca' : `Origem: ${SOURCE_LABELS[origem]}`),
    novos && `Novos em ${periodName(novos)}`,
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
      <div role="search" className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Pesquisar por nome ou telefone"
          placeholder="Nome ou telefone"
          autoComplete="off"
          className={searchClass}
        />
        {chips.length > 0 && (
          <Button variant="outline" className="h-auto min-h-10 whitespace-normal" onClick={() => void navigate({ search: {}, replace: true })}>
            {chips.join(' · ')}
            <X aria-hidden />
            <span className="sr-only">Tirar o filtro</span>
          </Button>
        )}
      </div>
      {data === undefined ? (
        <Waiting failed={failed} />
      ) : (
        <>
          <InvalidNotice count={data.invalid} />
          <p role="status" className="text-muted-foreground text-sm">
            {counted(found.length, 'cliente', 'clientes')}
          </p>
          {found.length === 0 ? (
            <Empty>{data.list.length === 0 ? 'Ainda não há clientes. São criados com a primeira reparação.' : 'Nenhum cliente encontrado.'}</Empty>
          ) : (
            <ul className="bg-card divide-y rounded-lg border">
              {found.slice(0, limit).map(({ id, value }) => {
                const own = orders?.list.filter((order) => order.value.clientId === id) ?? [];
                const last = own.reduce((day, order) => (order.value.receivedOn > day ? order.value.receivedOn : day), '');
                return (
                  <li key={id}>
                    <HrefLink href={clientHref(id)} className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-4 px-4 py-2.5 outline-none focus-visible:ring-[3px]">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium break-words">{value.name}</span>
                        <span className="text-muted-foreground block text-xs">
                          {[value.phoneE164 ? phoneText(value.phoneE164) : 'Sem telefone', orders && counted(own.length, 'reparação', 'reparações')]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                      {last && (
                        <span className="text-muted-foreground text-right text-xs whitespace-nowrap tabular-nums">
                          <span className="sr-only">Última entrada: </span>
                          {formatDate(last)}
                        </span>
                      )}
                    </HrefLink>
                  </li>
                );
              })}
            </ul>
          )}
          {found.length > limit && <More left={found.length - limit} onMore={more} />}
        </>
      )}
    </div>
  );
}
