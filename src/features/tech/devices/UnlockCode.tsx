import { LockKeyhole, LockKeyholeOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/button.tsx';
import type { TechUnlockCode } from '../../../contracts/index.ts';
import { formatInstantDate } from '../../../core/i18n/format.ts';
import { decodePattern } from '../../../domain/tech/unlockPattern.ts';
import { CODE_LABELS } from '../texts.tsx';
import { PatternImage } from './Pattern.tsx';

/**
 * Hidden until "Mostrar" (RF-TECH-76, ADR-0010). Leaving the page or the window hides it again. It cannot be selected or
 * copied, and while hidden it is not in the page at all. `number`: the work order where it was last confirmed. `isAsking`:
 * next to "Ainda é este?" it starts shown, because the owner is confirming it with the client (RF-TECH-75).
 */
export function UnlockCode({ code, number, isAsking = false }: { code: TechUnlockCode | undefined; number: string | undefined; isAsking?: boolean }) {
  const [isShown, setShown] = useState(isAsking);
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
  const dots = code.type === 'pattern' ? decodePattern(code.value) : [];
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
              {CODE_LABELS[code.type]} · guardado a {formatInstantDate(new Date(code.updatedAt))}
              {number && ` (${number})`}
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => setShown(!isShown)}>
          {isShown ? 'Ocultar' : 'Mostrar'}
        </Button>
      </div>
      {isShown && dots.length > 0 && <PatternImage path={dots} />}
    </div>
  );
}
