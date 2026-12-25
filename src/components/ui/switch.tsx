import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../cn.ts';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> & { checked: boolean; onChange: (checked: boolean) => void };

/** On or off, at once. It needs an `aria-label`. */
export function Switch({ checked, onChange, className, ...props }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'focus-visible:ring-ring/50 inline-flex h-6 w-10 shrink-0 items-center rounded-full border p-0.5 transition-colors outline-none focus-visible:ring-[3px] disabled:opacity-50',
        checked ? 'bg-primary border-primary' : 'bg-muted border-muted-foreground',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn('size-4 rounded-full transition-transform', checked ? 'bg-primary-foreground translate-x-4' : 'bg-muted-foreground')}
      />
    </button>
  );
}
