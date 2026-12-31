// The unlock pattern on its 3 × 3 grid: to see it, and to draw it (RF-TECH-74, 75).
import { useRef, type PointerEvent, type ReactNode } from 'react';
import { addDot, positionOf } from '../../../domain/tech/unlockPattern.ts';

const CELL = 60;
/** How far from the centre of a dot it still counts. */
const REACH = CELL * 0.36;
const DOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function centre(dot: number) {
  const { row, column } = positionOf(dot);
  return [(column + 0.5) * CELL, (row + 0.5) * CELL] as const;
}

/** Each dot of the pattern has its turn written in it, and the first one is full. */
function Drawing({ path }: { path: readonly number[] }) {
  return (
    <>
      <polyline points={path.map((dot) => centre(dot).join()).join(' ')} fill="none" stroke="var(--module)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      {DOTS.map((dot) => {
        const [x, y] = centre(dot);
        const turn = path.indexOf(dot) + 1;
        return turn === 0 ? (
          <circle key={dot} cx={x} cy={y} r="6" fill="var(--muted-foreground)" />
        ) : (
          <g key={dot}>
            <circle cx={x} cy={y} r="14" fill={turn === 1 ? 'var(--module)' : 'var(--card)'} stroke="var(--module)" strokeWidth="3" />
            <text x={x} y={y} dy="0.35em" textAnchor="middle" fontSize="14" fontWeight="600" fill={turn === 1 ? 'var(--card)' : 'var(--foreground)'}>
              {turn}
            </text>
          </g>
        );
      })}
    </>
  );
}

const VIEW = `0 0 ${CELL * 3} ${CELL * 3}`;

export const PatternImage = ({ path }: { path: readonly number[] }): ReactNode => (
  <svg viewBox={VIEW} role="img" aria-label={`Padrão: pontos ${path.join(', ')}, contados por linhas`} className="mx-auto w-44 max-w-full select-none">
    <Drawing path={path} />
  </svg>
);

/** Drawn with the mouse or a finger, or dot by dot: each one is also a button. */
export function PatternInput({ path, describedBy, isInvalid, onChange }: { path: readonly number[]; describedBy?: string | undefined; isInvalid: boolean; onChange: (path: readonly number[]) => void }) {
  // Several moves can come before the next render.
  const drawn = useRef(path);
  /** The click that ends a line is not another dot. */
  const isPointer = useRef(false);

  const add = (dot: number | undefined) => {
    if (dot === undefined) return;
    const next = addDot(drawn.current, dot);
    if (next === drawn.current) return;
    drawn.current = next;
    onChange(next);
  };
  const dotAt = ({ currentTarget, clientX, clientY }: PointerEvent) => {
    const { left, top, width } = currentTarget.getBoundingClientRect();
    const scale = (CELL * 3) / width;
    return DOTS.find((dot) => {
      const [x, y] = centre(dot);
      return Math.hypot((clientX - left) * scale - x, (clientY - top) * scale - y) <= REACH;
    });
  };

  return (
    <div
      role="group"
      aria-label="Padrão"
      aria-describedby={describedBy}
      className="relative mx-auto aspect-square w-56 max-w-full touch-none rounded-md border select-none"
      onKeyDown={() => {
        isPointer.current = false;
      }}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        isPointer.current = true;
        const dot = dotAt(event);
        // Touching a dot that is already used starts again.
        drawn.current = dot !== undefined && path.includes(dot) ? [] : path;
        add(dot);
      }}
      onPointerMove={(event) => {
        if (event.isPrimary && isPointer.current && (event.buttons & 1) === 1) add(dotAt(event));
      }}
      onClick={(event) => {
        if (isPointer.current) {
          isPointer.current = false;
          return;
        }
        const button = event.target instanceof Element && event.target.closest<HTMLElement>('[data-dot]');
        if (!button) return;
        drawn.current = path;
        add(Number(button.dataset.dot));
      }}
    >
      <svg viewBox={VIEW} aria-hidden className="pointer-events-none size-full">
        <Drawing path={path} />
      </svg>
      <div className="absolute inset-0 grid grid-cols-3">
        {DOTS.map((dot) => {
          const turn = path.indexOf(dot) + 1;
          return (
            <button
              key={dot}
              type="button"
              data-dot={dot}
              aria-pressed={turn > 0}
              aria-label={turn > 0 ? `Ponto ${dot}, ${turn}.º do padrão` : `Ponto ${dot}`}
              aria-invalid={(isInvalid && dot === 1) || undefined}
              className="focus-visible:ring-ring/50 rounded-md outline-none focus-visible:ring-[3px]"
            />
          );
        })}
      </div>
    </div>
  );
}
