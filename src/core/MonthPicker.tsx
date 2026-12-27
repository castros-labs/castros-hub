import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../components/ui/button.tsx';
import { formatMonth } from './i18n/format.ts';
import { addMonths } from '../domain/shared/dates.ts';

/** Previous and next month; the name goes back to the current one. */
export function MonthPicker({ month, current, onChange }: { month: string; current: string; onChange: (month: string) => void }) {
  return (
    <div className="flex max-w-full items-center">
      <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => onChange(addMonths(month, -1))}>
        <ChevronLeft aria-hidden />
      </Button>
      <Button
        variant="ghost"
        className="h-auto min-h-10 w-44 min-w-0 shrink whitespace-normal"
        aria-label={month === current ? formatMonth(month) : `${formatMonth(month)}. Voltar ao mês atual`}
        onClick={() => onChange(current)}
      >
        {formatMonth(month)}
      </Button>
      <Button variant="ghost" size="icon" aria-label="Mês seguinte" onClick={() => onChange(addMonths(month, 1))}>
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}
