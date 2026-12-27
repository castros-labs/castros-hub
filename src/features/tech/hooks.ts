import { useLocation } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useLive } from '../../core/live.ts';
import { DEFAULT_ALERTS } from '../../domain/tech/alerts.ts';
import type { TechAlerts } from '../../contracts/index.ts';
import { clients, settings } from './data/tech.ts';

/** The days of "Definições → Avisos". */
export function useAlertDays(): TechAlerts {
  return useLive(settings).data?.alerts ?? DEFAULT_ALERTS;
}

/** The name today, not the one at intake. */
export function useClientName(): (id: string) => string | undefined {
  const { data } = useLive(clients);
  return (id) => data?.find(id)?.name;
}

const typed = new Map<string, string>();

/**
 * Text of a search. "Voltar" finds it again, but it stays in memory: it can be the name of a client, so it is never in
 * the address or stored.
 */
export function useSearchText(): [string, (text: string) => void] {
  const place = useLocation({ select: ({ state }) => state.__TSR_key ?? '' });
  const [text, setText] = useState(() => typed.get(place) ?? '');
  useEffect(() => {
    if (text) typed.set(place, text);
    else typed.delete(place);
  }, [place, text]);
  return [text, setText];
}

const STEP = 100;

/** Long lists open with the first ones. */
export function useMore(): { limit: number; more: () => void } {
  const [limit, setLimit] = useState(STEP);
  return { limit, more: () => setLimit(limit + STEP) };
}
