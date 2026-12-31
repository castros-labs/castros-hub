// A change that the owner is making: one at a time, and what to say when it fails.
import { useCallback, useEffect, useRef, useState } from 'react';
import { showNotice } from '../components/notice.tsx';

type ErrorText = (error: unknown) => string;

/**
 * Without `onDone` the page stays, ready for another. It only runs while the page is still there: saving goes on after
 * leaving it, and the notice says how it ended.
 */
export function useAttempt(errorText: ErrorText, onDone?: () => void) {
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  const attempt = async (work: () => Promise<void>) => {
    if (isBusy) return;
    setError('');
    setBusy(true);
    try {
      await work();
      if (!isHere.current) return;
      // The page is about to go away: nothing else can be pressed.
      if (onDone) onDone();
      else setBusy(false);
    } catch (failure) {
      if (!isHere.current) showNotice(errorText(failure));
      setError(errorText(failure));
      setBusy(false);
    }
  };
  const clear = useCallback(() => setError(''), []);
  return { attempt, isBusy, error, clear, isHere };
}

/** `isFinal`: asking again only helps when it was the connection. */
export function noticeUndo(text: string, undo: () => Promise<unknown>, errorText: ErrorText, isFinal: (error: unknown) => boolean): void {
  showNotice(text, {
    label: 'Desfazer',
    run: async () => {
      try {
        await undo();
        return { text: 'Desfeito.', failed: false };
      } catch (error) {
        return { text: errorText(error), failed: !isFinal(error) };
      }
    },
  });
}
