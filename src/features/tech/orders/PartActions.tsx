import { Ellipsis } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useRef } from 'react';
import { Button } from '../../../components/ui/button.tsx';
import type { TechWorkOrder } from '../../../contracts/index.ts';
import { isBought, isFromStock, isHere, type Part } from '../../../domain/tech/parts.ts';
import { canAddExtra, canRemove, canReturnToStock, isPlanned } from '../../../domain/tech/purchases.ts';
import { partName } from '../workorders/PartsSection.tsx';
import type { PartFlow } from './usePartFlow.tsx';

const item =
  'flex cursor-default items-center rounded-sm px-2 py-1.5 text-sm outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground';

type Action = readonly [label: string, run: () => void];

/** `isFree`: no claim to the supplier decides what happens to it. */
function actionsOf(part: Part, order: TechWorkOrder, isFree: boolean, flow: PartFlow): { main: Action | undefined; others: Action[] } {
  const { id, value } = part;
  const here = isHere(value);
  const bought = isBought(value);
  const stock = isFromStock(value);
  const isWaiting = value.state === 'ordered';
  // It left the repair, or was already decided that it will.
  if (!here && !isWaiting && !isPlanned(value)) return { main: undefined, others: [] };
  const arrived: Action | undefined = isWaiting ? ['Chegou', () => flow.ask('arrival', part)] : undefined;
  if (value.keepOnArrival) return { main: arrived, others: [] };

  const canAdd = canAddExtra(order);
  const canBuy = isFree && !bought && !stock && !isWaiting && (here || canAdd);
  const buy: Action = [here ? 'Registar compra' : 'Encomendar', () => flow.buy([part])];
  const all: (Action | false)[] = [
    canBuy && here && buy,
    isFree && isPlanned(value) && canAdd && ['Usar do stock', () => flow.ask('stock', part)],
    isFree && canReturnToStock(order, value) && ['Devolver ao stock', () => flow.run({ kind: 'returnToStock', id })],
    bought && ['Corrigir compra', () => flow.correct(part)],
    bought && isFree && [here ? 'Anular compra' : 'Anular encomenda', () => flow.ask('annul', part)],
    isFree && value.state === 'received' && !stock && ['Afinal não chegou', () => flow.run({ kind: 'unarrive', id })],
    here && order.status !== 'closed' && [value.state === 'installed' ? 'Não foi instalada' : 'Foi instalada', () => flow.run({ kind: 'install', id, isInstalled: value.state !== 'installed' })],
    isFree && canRemove(value) && ['Tirar da reparação', () => flow.ask('remove', part)],
  ];
  return { main: arrived ?? (canBuy && !here ? buy : undefined), others: all.filter((action) => action !== false) };
}

/** What can be done to one part (RF-TECH-16, 18, 21, 82). */
export function PartActions({ part, order, isFree, flow }: { part: Part; order: TechWorkOrder; isFree: boolean; flow: PartFlow }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const chosen = useRef<() => void>(undefined);
  const { main, others } = actionsOf(part, order, isFree, flow);
  if (!main && others.length === 0) return null;
  const name = partName(part.value);
  return (
    <div className="flex shrink-0 items-start gap-1">
      {main && (
        <Button variant="outline" size="sm" aria-label={`${main[0]}: ${name}`} disabled={flow.disabled} onClick={main[1]}>
          {main[0]}
        </Button>
      )}
      {others.length > 0 && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button ref={trigger} variant="ghost" size="icon" className="size-8" aria-label={`Mais opções: ${name}`} disabled={flow.disabled}>
              <Ellipsis aria-hidden />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={4}
              // The dialog opens once the menu is gone: it gives the focus back to what had it, and that is the button.
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                trigger.current?.focus();
                chosen.current?.();
                chosen.current = undefined;
              }}
              className="bg-popover text-popover-foreground z-50 min-w-48 rounded-md border p-1 shadow-md"
            >
              {others.map(([label, run]) => (
                <DropdownMenu.Item
                  key={label}
                  className={item}
                  onSelect={() => {
                    chosen.current = run;
                  }}
                >
                  {label}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
    </div>
  );
}
