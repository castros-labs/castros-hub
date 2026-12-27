import { createLazyRoute } from '@tanstack/react-router';
import { AttentionList } from '../components/AttentionList.tsx';
import { Section } from '../components/Section.tsx';
import { useToday } from '../core/today.ts';
import { formatDay } from '../core/i18n/format.ts';
import { FreshnessLabel } from '../core/FreshnessLabel.tsx';
import { InvalidNotice } from '../features/finance/texts.tsx';
import { FinanceTodayCard, useFinanceAttention } from '../features/finance/today.tsx';
import { SystemCard, useBackupAttention } from '../features/backup/today.tsx';
import { useSiteAttention } from '../features/site/attention.ts';

export const Route = createLazyRoute('/')({ component: TodayPage });

/** "Hoje": what needs attention in every module, then the month (RF-HUB-41, 42). The other modules join in their releases. */
function TodayPage() {
  const today = useToday();
  const finance = useFinanceAttention(today);
  const site = useSiteAttention();
  const backup = useBackupAttention(today);
  const items = [...finance.items, ...site.items, ...backup.items];
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="text-2xl font-semibold tracking-tight">Hoje</h1>
        <p className="text-muted-foreground text-sm">{formatDay(today)}</p>
      </header>
      <Section title="Atenção" action={<FreshnessLabel domain="finance" />}>
        {finance.failed && (
          <p role="alert" className="text-destructive text-sm">
            Não foi possível ler todos os dados da Finance. Verifique a ligação e volte a abrir a página.
          </p>
        )}
        <InvalidNotice count={finance.invalid} />
        {/* After a failure, "Nada pendente" would not be true. */}
        {(items.length > 0 || !finance.failed) && (
          <AttentionList items={items} isLoading={finance.isLoading || site.isLoading || backup.isLoading} />
        )}
      </Section>
      <FinanceTodayCard today={today} />
      <SystemCard />
    </div>
  );
}
