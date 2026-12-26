import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '../../components/ui/button.tsx';

type ArrowsProps = {
  title: string;
  isFirst: boolean;
  isLast: boolean;
  disabled: boolean;
  /** Where the row is now. */
  position: number;
  onMove: (places: 1 | -1) => void;
};

/** Moves a row of a list one place up or down. */
export function Arrows({ title, isFirst, isLast, disabled, position, onMove }: ArrowsProps) {
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  const pressed = useRef<1 | -1>(undefined);

  // The row went somewhere else and took the focus with it: it comes back, so the row can go on moving.
  useEffect(() => {
    const places = pressed.current;
    pressed.current = undefined;
    if (places === undefined) return;
    const [same, other] = places === -1 ? [up, down] : [down, up];
    (same.current?.disabled ? other : same).current?.focus();
  }, [position]);

  const press = (places: 1 | -1) => {
    pressed.current = places;
    onMove(places);
  };
  return (
    <span className="flex">
      <Button ref={up} variant="ghost" size="icon" disabled={disabled || isFirst} aria-label={`Subir ${title}`} onClick={() => press(-1)}>
        <ChevronUp aria-hidden />
      </Button>
      <Button ref={down} variant="ghost" size="icon" disabled={disabled || isLast} aria-label={`Descer ${title}`} onClick={() => press(1)}>
        <ChevronDown aria-hidden />
      </Button>
    </span>
  );
}
