// Small pieces that several pages of the module use.
import { ArrowLeft, EyeOff, ExternalLink, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../components/cn.ts';
import { HrefLink } from '../../components/HrefLink.tsx';
import { Button, buttonClass } from '../../components/ui/button.tsx';
import type { DeviceCategory } from '../../contracts/index.ts';
import { CATEGORY_ICONS, LOAD_FAILED, phoneText } from './texts.tsx';

export const linkClass = 'focus-visible:ring-ring/50 rounded-sm underline underline-offset-4 outline-none focus-visible:ring-[3px]';

export const searchClass =
  'border-input bg-background focus-visible:ring-ring/50 h-10 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-[3px] sm:w-72';

export const selectClass =
  'border-input bg-background focus-visible:ring-ring/50 h-10 min-w-0 rounded-md border px-2 text-sm outline-none focus-visible:ring-[3px]';

export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <HrefLink href={href} className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm">
      <ArrowLeft aria-hidden className="size-4" />
      {children}
    </HrefLink>
  );
}

/** While the data is not there. */
export function Waiting({ failed }: { failed: boolean }) {
  return failed ? (
    <p role="alert" className="text-destructive text-sm">
      {LOAD_FAILED}
    </p>
  ) : (
    <p className="text-muted-foreground text-sm">A carregar…</p>
  );
}

/** An address of something that was deleted, or that cannot be read. */
export const Missing = ({ what, invalid }: { what: string; invalid: number }) => (
  <p className="text-sm">{invalid > 0 ? `${what} já não existe, ou não foi possível ler os seus dados. Confirme na app.` : `${what} já não existe.`}</p>
);

/** Label above its text, inside a `dl`. Nothing when there is no text. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  if (children === undefined || children === null || children === '' || children === false) return null;
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}

/** Label and amount on the same line while they fit, inside a `dl`. */
export function Amount({ label, value, isStrong, href }: { label: string; value: string; isStrong?: boolean; href?: string | undefined }) {
  return (
    <div className={cn('flex flex-wrap justify-between gap-x-4 text-sm', isStrong && 'font-semibold')}>
      <dt className="min-w-0 break-words">
        {href === undefined ? (
          label
        ) : (
          <HrefLink href={href} className={linkClass}>
            {label}
          </HrefLink>
        )}
      </dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/** Costs and profit. Closed until the owner opens it: the client may be looking. */
export function OwnerOnly({ about, children }: { about: string; children: ReactNode }) {
  return (
    <details className="rounded-md border print:hidden">
      <summary className="hover:bg-accent focus-visible:ring-ring/50 flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none focus-visible:ring-[3px]">
        <EyeOff aria-hidden className="text-muted-foreground size-4 shrink-0" />
        <span>
          <span className="font-medium">Só para si</span>
          <span className="text-muted-foreground block text-xs">{about}</span>
        </span>
      </summary>
      <div className="space-y-3 border-t p-3">{children}</div>
    </details>
  );
}

/** A page outside the Hub. */
export function Outside({ href, className = linkClass, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cn('inline-flex items-center gap-1', className)}>
      {children}
      <ExternalLink aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only"> (abre noutro separador)</span>
    </a>
  );
}

/** A link of a supplier or a carrier. Undefined when it is only a number. */
export function linkOf(text: string | undefined): string | undefined {
  const typed = text?.trim() ?? '';
  if (!typed || typed.includes(' ')) return undefined;
  const url = URL.parse(typed.includes('://') ? typed : `https://${typed}`);
  return url && (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.') ? url.href : undefined;
}

/** "Seguir encomenda", or the number to look for. */
export function Tracking({ text, label }: { text: string | undefined; label: string }) {
  if (text === undefined) return null;
  const link = linkOf(text);
  return link ? <Outside href={link}>{label}</Outside> : <>Tracking {text}</>;
}

export function Contacts({ phone }: { phone: string | undefined }) {
  if (phone === undefined) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm tabular-nums">{phoneText(phone)}</span>
      <a href={`https://wa.me/${phone.slice(1)}`} target="_blank" rel="noreferrer" className={buttonClass({ variant: 'outline', size: 'sm' })}>
        WhatsApp
      </a>
      <a href={`tel:${phone}`} className={buttonClass({ variant: 'outline', size: 'sm' })}>
        Ligar
      </a>
    </div>
  );
}

export function DeviceIcon({ category, className }: { category: DeviceCategory; className?: string }) {
  const Icon: LucideIcon = CATEGORY_ICONS[category];
  return <Icon aria-hidden className={cn('text-module size-4 shrink-0', className)} />;
}

/** Where a change is made while the Hub only shows. */
export const InTheApp = ({ children = 'Muda-se na app Tech.' }: { children?: string }) => (
  <p className="text-muted-foreground text-xs">{children}</p>
);

/** Long lists open with the first ones. */
export function More({ left, onMore }: { left: number; onMore: () => void }) {
  return (
    <Button variant="outline" onClick={onMore}>
      Mostrar mais ({left})
    </Button>
  );
}
