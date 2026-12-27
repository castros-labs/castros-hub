import { createLazyRoute } from '@tanstack/react-router';
import { SlidersHorizontal } from 'lucide-react';
import { useState, type ComponentType } from 'react';
import { AttentionList } from '../components/AttentionList.tsx';
import { Section } from '../components/Section.tsx';
import { InvalidNotice } from '../components/states.tsx';
import { Button } from '../components/ui/button.tsx';
import { OldestFreshnessLabel } from '../core/FreshnessLabel.tsx';
import { formatDay } from '../core/i18n/format.ts';
import { useLive } from '../core/live.ts';
import { hubLayout, saveHubLayout } from '../core/settings/settings.ts';
import { useToday } from '../core/today.ts';
import { cardSlots, layoutOf } from '../domain/shared/dashboard.ts';
import { SystemCard, useBackupAttention } from '../features/backup/today.tsx';
import { FinanceTodayCard, useFinanceAttention } from '../features/finance/today.tsx';
import { useSiteAttention } from '../features/site/attention.ts';
import { TechTodayCard, useTechAttention } from '../features/tech/today.tsx';
import { CustomizeToday } from './CustomizeToday.tsx';

export const Route = createLazyRoute('/')({ component: TodayPage });

/** The ids are stored (RF-HUB-43): do not rename them. */
const CARDS = ['finance', 'tech', 'system'] as const;
type Card = (typeof CARDS)[number];

const NAMES: Record<Card, string> = { finance: 'Finance', tech: 'Tech', system: 'Estado do sistema' };
const COMPONENTS: Record<Card, ComponentType<{ today: string }>> = { finance: FinanceTodayCard, tech: TechTodayCard, system: SystemCard };

/** "Hoje": what needs attention in every module, then the month (RF-HUB-41…43). The other modules join in their releases. */
function TodayPage() {
  const today = useToday();
  const finance = useFinanceAttention(today);
  const tech = useTechAttention(today);
  const site = useSiteAttention();
  const backup = useBackupAttention(today);
  const layout = useLive(hubLayout);
  const [isCustomizing, setCustomizing] = useState(false);

  const items = [...finance.items, ...tech.items, ...site.items, ...backup.items];
  const failed = [finance.failed && 'da Finance', tech.failed && 'da Tech'].filter((name) => name !== false);
  const slots = cardSlots(CARDS, layout.data);
  // Not before the order is known: the cards would jump.
  const isKnown = layout.data !== undefined || layout.failed;
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Hoje</h1>
        <div className="flex flex-wrap items-center gap-x-3">
          <p className="text-muted-foreground text-sm">{formatDay(today)}</p>
          <Button variant="ghost" size="sm" aria-expanded={isCustomizing} disabled={!isKnown} onClick={() => setCustomizing(!isCustomizing)}>
            <SlidersHorizontal aria-hidden />
            Personalizar
          </Button>
        </div>
      </header>
      {isCustomizing && (
        <CustomizeToday slots={slots} names={NAMES} onChange={(next) => saveHubLayout(layoutOf(next))} onClose={() => setCustomizing(false)} />
      )}
      <Section title="Atenção" action={<OldestFreshnessLabel />}>
        {failed.length > 0 && (
          <p role="alert" className="text-destructive text-sm">
            Não foi possível ler todos os dados {failed.join(' e ')}. Verifique a ligação e volte a abrir a página.
          </p>
        )}
        <InvalidNotice count={finance.invalid + tech.invalid} />
        {/* After a failure, "Nada pendente" would not be true. */}
        {(items.length > 0 || failed.length === 0) && (
          <AttentionList items={items} isLoading={[finance, tech, site, backup].some(({ isLoading }) => isLoading)} />
        )}
      </Section>
      {isKnown &&
        slots.map(({ card, visible }) => {
          const Card = COMPONENTS[card];
          return visible && <Card key={card} today={today} />;
        })}
    </div>
  );
}
