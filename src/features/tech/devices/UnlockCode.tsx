import { LockKeyhole, LockKeyholeOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/button.tsx';
import type { TechUnlockCode, TechUnlockCodeType } from '../../../contracts/index.ts';
import { formatInstantDate } from '../../../core/i18n/format.ts';

const TYPE_LABELS: Record<TechUnlockCodeType, string> = { pin: 'PIN', password: 'Palavra-passe', pattern: 'Padrão' };

/**
 * Hidden until "Mostrar" (RF-TECH-76, ADR-0010). Leaving the page or the window hides it again. It cannot be selected or
 * copied, and while hidden it is not in the page at all. `number`: the work order where it was last confirmed.
 */
export function UnlockCode({ code, number }: { code: TechUnlockCode | undefined; number: string | undefined }) {
  const [isShown, setShown] = useState(false);
  useEffect(() => {
    if (!isShown) return;
    const hide = () => setShown(false);
    const onChange = () => document.hidden && hide();
    window.addEventListener('blur', hide);
    window.addEventListener('beforeprint', hide);
    document.addEventListener('visibilitychange', onChange);
    return () => {
      window.removeEventListener('blur', hide);
      window.removeEventListener('beforeprint', hide);
      document.removeEventListener('visibilitychange', onChange);
    };
  }, [isShown]);

  if (code === undefined) {
    return (
      <p className="flex items-center gap-2 text-sm">
        <LockKeyholeOpen aria-hidden className="text-muted-foreground size-4" />
        Sem código de desbloqueio
      </p>
    );
  }
  const dots = code.type === 'pattern' ? code.value.split('-').map(Number) : [];
  return (
    <div className="space-y-2 rounded-md border p-3 print:hidden">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <LockKeyhole aria-hidden className="text-muted-foreground mt-1 size-4 shrink-0" />
          <div className="min-w-0">
            {!isShown ? (
              <p>
                <span aria-hidden>••••••</span>
                <span className="sr-only">Código escondido</span>
              </p>
            ) : dots.length > 0 ? (
              <p className="text-sm font-medium">Código de desbloqueio</p>
            ) : (
              <p
                className="text-lg font-semibold break-all select-none"
                onCopy={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                onContextMenu={(e) => e.preventDefault()}
              >
                {code.value}
              </p>
            )}
            <p className="text-muted-foreground text-xs">
              {TYPE_LABELS[code.type]} · guardado a {formatInstantDate(new Date(code.updatedAt))}
              {number && ` (${number})`}
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => setShown(!isShown)}>
          {isShown ? 'Ocultar' : 'Mostrar'}
        </Button>
      </div>
      {isShown && dots.length > 0 && <Pattern dots={dots} />}
    </div>
  );
}

const CELL = 60;
const centre = (dot: number) => [((dot - 1) % 3) * CELL + CELL / 2, Math.trunc((dot - 1) / 3) * CELL + CELL / 2] as const;

/** The 3 × 3 grid: each dot of the pattern has its turn written in it. */
function Pattern({ dots }: { dots: readonly number[] }) {
  return (
    <svg viewBox={`0 0 ${CELL * 3} ${CELL * 3}`} role="img" aria-label={`Padrão: pontos ${dots.join(', ')}, contados por linhas`} className="mx-auto w-44 select-none">
      <polyline points={dots.map((dot) => centre(dot).join()).join(' ')} fill="none" stroke="var(--module)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      {Array.from({ length: 9 }, (_, i) => {
        const [x, y] = centre(i + 1);
        const turn = dots.indexOf(i + 1) + 1;
        return turn === 0 ? (
          <circle key={i} cx={x} cy={y} r="6" fill="var(--muted-foreground)" />
        ) : (
          <g key={i}>
            <circle cx={x} cy={y} r="14" fill={turn === 1 ? 'var(--module)' : 'var(--card)'} stroke="var(--module)" strokeWidth="3" />
            <text x={x} y={y} dy="0.35em" textAnchor="middle" fontSize="14" fontWeight="600" fill={turn === 1 ? 'var(--card)' : 'var(--foreground)'}>
              {turn}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
