// What the Site module gives to "Hoje": the messages without an answer (RF-HUB-55). Never a name or a text.
import { useEffect, useState } from 'react';
import type { AttentionItem } from '../../components/AttentionList.tsx';
import { usePublicSession } from '../../core/auth/publicSession.ts';
import { publicApp } from '../../core/firebase/publicApp.ts';
import { countWaiting } from './messages.ts';

/** The public project not answering must not hold the rest of the page. */
const TIMEOUT_MS = 10_000;

type Count = number | 'loading' | 'unavailable';

export function useSiteAttention(): { items: AttentionItem[]; isLoading: boolean } {
  const session = usePublicSession();
  const [count, setCount] = useState<Count>('loading');

  useEffect(() => {
    if (session !== 'ready') return;
    let isCurrent = true;
    const show = (next: Count) => {
      if (isCurrent) setCount(next);
    };
    const ask = () => {
      const timer = setTimeout(() => show('unavailable'), TIMEOUT_MS);
      countWaiting()
        .then(show, () => show('unavailable'))
        .finally(() => clearTimeout(timer));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') ask();
    };
    ask();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', ask);
    return () => {
      isCurrent = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', ask);
    };
  }, [session]);

  if (!publicApp) return { items: [], isLoading: false };
  const known: Count = session === 'ready' ? count : session === 'connecting' ? 'loading' : 'unavailable';
  if (known === 'loading') return { items: [], isLoading: true };
  if (known === 0) return { items: [], isLoading: false };
  const item = { id: 'site-messages', module: 'site', href: '/site' } as const;
  return {
    isLoading: false,
    items: [
      known === 'unavailable'
        ? { ...item, title: 'mensagens indisponíveis', detail: 'Não foi possível falar com o projeto do site', urgency: 'soon' }
        : {
            ...item,
            title: known === 1 ? '1 mensagem por responder' : `${known} mensagens por responder`,
            detail: 'Enviadas no castrosfix.pt',
            urgency: 'now',
          },
    ],
  };
}
