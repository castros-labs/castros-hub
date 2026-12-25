import { Button } from '../../../components/ui/button.tsx';

type Props = { isOutdated: boolean; isGone: boolean; failure: string; onReload: (() => void) | undefined };

/** Another device was first, before saving or while saving: what is written in the form would be refused. */
export function OutdatedNotice({ isOutdated, isGone, failure, onReload }: Props) {
  const reload = isOutdated && !isGone && (
    <Button variant="outline" size="sm" onClick={onReload} className="text-foreground">
      Ver a versão atual
    </Button>
  );
  return (
    <>
      {isOutdated && !failure && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-4 text-sm">
          <p>{isGone ? 'Este movimento foi eliminado noutro aparelho.' : 'Este movimento foi alterado noutro aparelho.'}</p>
          {reload}
        </div>
      )}
      <div role="alert" className="text-destructive flex flex-wrap items-center gap-2 text-sm empty:hidden">
        {failure}
        {failure && reload}
      </div>
    </>
  );
}
