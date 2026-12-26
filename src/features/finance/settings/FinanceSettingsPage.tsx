import { createLazyRoute } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { useLive } from '../../../core/live.ts';
import { settings } from '../data/finance.ts';

export const Route = createLazyRoute('/finance/definicoes')({ component: FinanceSettingsPage });

const PAGES = [
  { href: '/finance/metodos', title: 'Métodos de pagamento', detail: 'Como paga, que conta cada um debita e o Round Up.' },
  { href: '/finance/categorias', title: 'Categorias', detail: 'Nomes, ícones e ordem.' },
  { href: '/finance/regras', title: 'Regras', detail: 'Dão a categoria aos movimentos novos.' },
];

/** What is seldom changed in the Finance module. */
function FinanceSettingsPage() {
  const { data } = useLive(settings);
  const setup = {
    href: '/finance/configuracao',
    title: 'Configuração inicial',
    detail: data === undefined ? 'Contas, cartões, métodos, categorias e buffers.' : data?.onboardingCompletedAt ? 'Concluída. Pode voltar a percorrer os passos.' : 'Por acabar.',
  };
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Definições da Finance</h1>
      <ul className="bg-card max-w-xl divide-y rounded-lg border">
        {[...PAGES, setup].map(({ href, title, detail }) => (
          <li key={href}>
            <HrefLink
              href={href}
              className="hover:bg-accent focus-visible:ring-ring/50 flex items-center justify-between gap-4 rounded-md px-4 py-3 text-sm outline-none focus-visible:ring-[3px]"
            >
              <span className="min-w-0">
                <span className="block font-medium">{title}</span>
                <span className="text-muted-foreground block">{detail}</span>
              </span>
              <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
            </HrefLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
