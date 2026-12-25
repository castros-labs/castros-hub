// What the backup gives to "Hoje" (RF-HUB-41): a warning when there is none for a week, and the "Estado do sistema" card.
import { Link } from '@tanstack/react-router';
import type { AttentionItem } from '../../components/AttentionList.tsx';
import { Section } from '../../components/Section.tsx';
import { formatInstant, formatInstantDate, lisbonDate } from '../../core/i18n/format.ts';
import { useLive } from '../../core/live.ts';
import { addDays } from '../../domain/shared/dates.ts';
import { backupDates, lastBackup } from './dates.ts';

const MAX_AGE_DAYS = 7;
const PAGE = '/definicoes/copia';

export function useBackupAttention(today: string): { items: AttentionItem[]; isLoading: boolean } {
  const { data, failed } = useLive(backupDates);
  if (!data) return { items: [], isLoading: !failed };
  const last = lastBackup(data);
  if (last && lisbonDate(last.at) >= addDays(today, -MAX_AGE_DAYS)) return { items: [], isLoading: false };
  return {
    isLoading: false,
    items: [
      {
        id: 'backup',
        module: 'system',
        title: last ? `sem cópia de segurança há mais de ${MAX_AGE_DAYS} dias` : 'ainda não há cópia de segurança',
        detail: last ? `A última é de ${formatInstantDate(last.at)}` : 'Guarde uma no Google Drive ou no computador',
        href: PAGE,
        urgency: 'soon',
      },
    ],
  };
}

export function SystemCard() {
  const { data, failed } = useLive(backupDates);
  const last = data && lastBackup(data);
  const text = last
    ? `${formatInstant(last.at)} · ${last.where === 'drive' ? 'Google Drive' : 'descarregada'}`
    : data
      ? 'Nunca'
      : failed
        ? 'Indisponível'
        : 'A carregar…';
  return (
    <Section title="Estado do sistema">
      <dl className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Última cópia de segurança</dt>
        <dd className="tabular-nums">
          <Link to={PAGE} className="focus-visible:ring-ring/50 rounded-sm underline underline-offset-4 outline-none focus-visible:ring-[3px]">
            {text}
          </Link>
        </dd>
      </dl>
    </Section>
  );
}
