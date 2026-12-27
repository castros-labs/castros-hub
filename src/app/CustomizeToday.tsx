import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState } from 'react';
import { Section } from '../components/Section.tsx';
import { Button } from '../components/ui/button.tsx';
import type { CardSlot } from '../domain/shared/dashboard.ts';

/** Order of the cards of "Hoje" and which ones show (RF-HUB-43). Every change is saved at once, for all devices. */
export function CustomizeToday<C extends string>({
  slots,
  names,
  onChange,
  onClose,
}: {
  slots: readonly CardSlot<C>[];
  names: Record<C, string>;
  onChange: (slots: CardSlot<C>[]) => void;
  onClose: () => void;
}) {
  const [moved, setMoved] = useState('');
  const move = (from: number, to: number) => {
    const next = [...slots];
    const [slot] = next.splice(from, 1);
    if (!slot) return;
    next.splice(to, 0, slot);
    onChange(next);
    setMoved(`${names[slot.card]} em ${to + 1}.º lugar de ${slots.length}`);
  };
  return (
    <Section
      title="Personalizar"
      action={
        <Button size="sm" onClick={onClose}>
          Concluído
        </Button>
      }
    >
      <p className="text-muted-foreground text-sm">A Atenção fica sempre em primeiro. A escolha vale para todos os seus aparelhos.</p>
      <ul className="divide-y">
        {slots.map(({ card, visible }, i) => (
          <li key={card} className="flex items-center justify-between gap-2 py-1.5">
            <label className="flex min-h-9 flex-1 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={visible}
                onChange={() => onChange(slots.map((slot) => (slot.card === card ? { card, visible: !visible } : slot)))}
                className="accent-module size-4"
              />
              {names[card]}
            </label>
            <Button variant="ghost" size="icon" aria-label={`Subir ${names[card]}`} disabled={i === 0} onClick={() => move(i, i - 1)}>
              <ArrowUp aria-hidden />
            </Button>
            <Button variant="ghost" size="icon" aria-label={`Descer ${names[card]}`} disabled={i === slots.length - 1} onClick={() => move(i, i + 1)}>
              <ArrowDown aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <p role="status" className="sr-only">
        {moved}
      </p>
    </Section>
  );
}
