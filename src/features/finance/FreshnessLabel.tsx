import { formatDate, formatInstantDate, formatTime } from '../../core/i18n/format.ts';
import { useLive } from '../../core/live.ts';
import { useToday } from '../../core/today.ts';
import { freshness } from './data/finance.ts';

/** "Atualizado agora", or when the server last answered while the data comes from the local copy (RF-HUB-42). */
export function FreshnessLabel() {
  const { data } = useLive(freshness);
  const today = useToday();
  if (!data) return null;
  const { at } = data;
  const time = at && formatTime(at);
  const day = at && formatInstantDate(at);
  const label =
    at === null
      ? 'Atualizado agora'
      : at === undefined
        ? 'Ainda sem dados neste aparelho'
        : day === formatDate(today)
          ? `Atualizado às ${time}`
          : `Atualizado a ${day} às ${time}`;
  return (
    <p role="status" className="text-muted-foreground text-xs">
      {label}
    </p>
  );
}
