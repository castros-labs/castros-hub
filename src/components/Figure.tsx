import { cn } from './cn.ts';
import { HrefLink } from './HrefLink.tsx';

/** A number that opens the list behind it (RF-HUB-41). `isCard`: on its own in the page, and not inside a section. */
export function Figure({
  label,
  value,
  detail,
  href,
  isCard = false,
}: {
  label: string;
  value: string;
  detail?: string | undefined;
  href: string;
  isCard?: boolean;
}) {
  return (
    <div
      className={cn(
        'hover:bg-accent focus-within:ring-ring/50 relative border p-3 focus-within:ring-[3px]',
        isCard ? 'bg-card rounded-lg sm:p-4' : 'rounded-md',
      )}
    >
      <dt className="text-muted-foreground text-sm">
        <HrefLink href={href} className="outline-none after:absolute after:inset-0">
          {label}
        </HrefLink>
      </dt>
      <dd>
        <span className={cn('block font-semibold tracking-tight', isCard ? 'text-xl sm:text-2xl' : 'text-2xl')}>{value}</span>
        {detail && <span className="text-muted-foreground block text-xs">{detail}</span>}
      </dd>
    </div>
  );
}
