import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../../components/ui/button.tsx';
import { MonthPicker } from '../../../core/MonthPicker.tsx';
import { monthOf } from '../../../domain/shared/dates.ts';

/** A month, "2026-12", or a year, "2026". */
export function PeriodPicker({ of, today, onChange }: { of: string; today: string; onChange: (of: string) => void }) {
  const month = monthOf(today);
  const year = month.slice(0, 4);
  const isYear = of.length === 4;
  const step = (count: number) => onChange(String(Number(of) + count));
  return (
    <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
      <div role="group" aria-label="Período" className="flex gap-1">
        <Button
          size="sm"
          variant={isYear ? 'outline' : 'default'}
          aria-pressed={!isYear}
          // This month, or the last one of a past year.
          onClick={() => isYear && onChange(of === year ? month : `${of}-12`)}
        >
          Mês
        </Button>
        <Button size="sm" variant={isYear ? 'default' : 'outline'} aria-pressed={isYear} onClick={() => onChange(of.slice(0, 4))}>
          Ano
        </Button>
      </div>
      {isYear ? (
        <div className="flex items-center">
          <Button variant="ghost" size="icon" aria-label="Ano anterior" onClick={() => step(-1)}>
            <ChevronLeft aria-hidden />
          </Button>
          <Button variant="ghost" className="min-w-20" aria-label={of === year ? of : `${of}. Voltar ao ano atual`} onClick={() => onChange(year)}>
            {of}
          </Button>
          <Button variant="ghost" size="icon" aria-label="Ano seguinte" onClick={() => step(1)}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
      ) : (
        <MonthPicker month={of} current={month} onChange={onChange} />
      )}
    </div>
  );
}
