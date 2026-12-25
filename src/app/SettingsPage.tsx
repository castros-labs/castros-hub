import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { Button } from '../components/ui/button.tsx';
import { getIdleLockMinutes, IDLE_LOCK_MAX, IDLE_LOCK_MIN, subscribeIdleLockMinutes } from '../core/settings/idleLock.ts';
import { saveIdleLockMinutes } from '../core/settings/settings.ts';
import { setTheme, THEME_LABELS, useTheme, type ThemeChoice } from './theme.ts';

export function SettingsPage() {
  const theme = useTheme();
  const minutes = useSyncExternalStore(subscribeIdleLockMinutes, getIdleLockMinutes);
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? String(minutes);
  const parsed = Number(value);
  const valid = Number.isInteger(parsed) && parsed >= IDLE_LOCK_MIN && parsed <= IDLE_LOCK_MAX;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    saveIdleLockMinutes(parsed);
    setDraft(null);
  };

  return (
    <section className="mx-auto max-w-2xl space-y-8 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Definições</h1>

      <form onSubmit={onSubmit} className="space-y-2">
        <label htmlFor="idle-lock" className="block font-medium">
          Bloquear após inatividade
        </label>
        <p id="idle-lock-help" className="text-muted-foreground text-sm">
          Entre {IDLE_LOCK_MIN} e {IDLE_LOCK_MAX} minutos. Vale para todos os dispositivos.
        </p>
        <div className="flex items-center gap-2">
          <input
            id="idle-lock"
            type="number"
            inputMode="numeric"
            min={IDLE_LOCK_MIN}
            max={IDLE_LOCK_MAX}
            step={1}
            value={value}
            onChange={(e) => setDraft(e.target.value)}
            aria-describedby="idle-lock-help"
            aria-invalid={!valid}
            className="border-input bg-background focus-visible:ring-ring/50 h-10 w-24 rounded-md border px-3 outline-none focus-visible:ring-[3px] aria-invalid:border-destructive"
          />
          <span className="text-muted-foreground text-sm">minutos</span>
          <Button type="submit" variant="outline" disabled={!valid || parsed === minutes}>
            Guardar
          </Button>
        </div>
      </form>

      <fieldset className="space-y-2">
        <legend className="font-medium">Tema</legend>
        <p className="text-muted-foreground text-sm">Guardado neste dispositivo.</p>
        <div className="flex gap-4">
          {(Object.keys(THEME_LABELS) as ThemeChoice[]).map((choice) => (
            <label key={choice} className="flex items-center gap-2 text-sm">
              <input type="radio" name="theme" value={choice} checked={theme === choice} onChange={() => setTheme(choice)} />
              {THEME_LABELS[choice]}
            </label>
          ))}
        </div>
      </fieldset>

      <nav aria-label="Dados" className="space-y-2">
        <h2 className="font-medium">Dados</h2>
        <ul className="bg-card divide-y rounded-lg border">
          <li>
            <PageLink to="/definicoes/copia" title="Cópia de segurança" detail="Guardar, descarregar e verificar" />
          </li>
          <li>
            <PageLink to="/definicoes/registo" title="Registo de alterações" detail="O que foi apagado, fundido ou reposto" />
          </li>
        </ul>
      </nav>
    </section>
  );
}

function PageLink({ to, title, detail }: { to: '/definicoes/copia' | '/definicoes/registo'; title: string; detail: string }) {
  return (
    <Link
      to={to}
      className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-3 rounded-lg px-4 py-3 outline-none focus-visible:ring-[3px]"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="text-muted-foreground block text-xs">{detail}</span>
      </span>
      <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
    </Link>
  );
}
