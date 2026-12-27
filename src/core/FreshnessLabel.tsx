import { freshness, type FreshDomain, type Freshness } from './freshness.ts';
import { formatDate, formatInstantDate, formatTime } from './i18n/format.ts';
import { useLive } from './live.ts';
import { useToday } from './today.ts';

/** "Atualizado agora", or when the server last answered while the data comes from the local copy (RF-HUB-42). */
export function FreshnessLabel({ domain }: { domain: FreshDomain }) {
  return <Label data={useLive(freshness(domain)).data} />;
}

/** For a page with every module: the one that is further behind. */
export function OldestFreshnessLabel() {
  const finance = useLive(freshness('finance')).data;
  const tech = useLive(freshness('tech')).data;
  return <Label data={finance && tech ? older(finance, tech) : undefined} />;
}

function older(a: Freshness, b: Freshness): Freshness {
  if (a.at === undefined || b.at === null) return a;
  if (b.at === undefined || a.at === null) return b;
  return a.at < b.at ? a : b;
}

function Label({ data }: { data: Freshness | undefined }) {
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
