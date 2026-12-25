import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from './ui/button.tsx';

/** `run` resolves with the text to show next: undefined closes the notice, `failed` keeps the button to try again. */
type Action = { label: string; run: () => Promise<{ text: string; failed: boolean } | undefined> };
type Notice = { text: string; action?: Action | undefined };

const DURATION_MS = 10_000;

let current: Notice | null = null;
const listeners = new Set<() => void>();

function set(notice: Notice | null): void {
  current = notice;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** One message at a time, for 10 seconds. It outlives the page that shows it. */
export function showNotice(text: string, action?: Action): void {
  set({ text, action });
}

export function NoticeBar() {
  const notice = useSyncExternalStore(subscribe, () => current);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 sm:bottom-6">
      {notice && <Bar notice={notice} />}
    </div>
  );
}

function Bar({ notice }: { notice: Notice }) {
  const { text, action } = notice;
  const [isHeld, setHeld] = useState(false);
  const [isRunning, setRunning] = useState(false);

  // It stays while the pointer or the focus is on it, or it is working.
  useEffect(() => {
    if (isHeld || isRunning) return;
    const timer = setTimeout(() => set(null), DURATION_MS);
    return () => clearTimeout(timer);
  }, [notice, isHeld, isRunning]);

  const run = async ({ label, run: work }: Action) => {
    setRunning(true);
    const result = await work();
    setRunning(false);
    // Another message may be here by now.
    if (current !== notice) return;
    set(result ? { text: result.text, ...(result.failed && { action: { label, run: work } }) } : null);
  };

  return (
    <div
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="bg-foreground text-background pointer-events-auto flex max-w-md items-center gap-3 rounded-lg px-4 py-2 text-sm shadow-lg"
    >
      <span className="min-w-0 break-words">{text}</span>
      {action && (
        <Button
          variant="ghost"
          size="sm"
          disabled={isRunning}
          onClick={() => void run(action)}
          className="hover:bg-background/15 hover:text-background font-semibold underline underline-offset-4"
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
