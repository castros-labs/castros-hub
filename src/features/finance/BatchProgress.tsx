import { Button } from '../../components/ui/button.tsx';
import type { Progress } from './batch.ts';
import { counted } from './texts.tsx';

export const moves = (count: number) => counted(count, 'movimento', 'movimentos');

/** Empty when nothing was left as it was. */
export function skippedText(count: number): string {
  if (count === 0) return '';
  return count === 1
    ? '1 movimento mudou entretanto noutro aparelho e ficou como estava.'
    : `${count} movimentos mudaram entretanto noutro aparelho e ficaram como estavam.`;
}

export function BatchProgress({ label, progress: { done, total }, onStop }: { label: string; progress: Progress; onStop: () => void }) {
  return (
    <>
      <progress aria-label={label} value={done} max={total} className="accent-module h-2 w-full" />
      <p className="text-muted-foreground text-sm tabular-nums">
        {done} de {moves(total)}. Não feche esta página.
      </p>
      <Button variant="outline" onClick={onStop}>
        Parar
      </Button>
    </>
  );
}
