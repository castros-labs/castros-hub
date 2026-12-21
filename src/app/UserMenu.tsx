import { Link } from '@tanstack/react-router';
import { Lock, LogOut, Menu, Settings } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { Button } from '../components/ui/button.tsx';
import { lock } from '../core/auth/session.ts';
import { useSignOut } from '../core/auth/SignOut.tsx';
import { setTheme, THEME_LABELS, useTheme, type ThemeChoice } from './theme.ts';

const item =
  'flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground';

export function UserMenu() {
  const theme = useTheme();
  const signOut = useSignOut();
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="ghost" size="icon" aria-label="Menu">
            <Menu aria-hidden />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={4}
            className="bg-popover text-popover-foreground z-50 min-w-48 rounded-md border p-1 shadow-md"
          >
            <DropdownMenu.Label className="text-muted-foreground px-2 py-1.5 text-xs font-medium">Tema</DropdownMenu.Label>
            <DropdownMenu.RadioGroup value={theme} onValueChange={(v) => setTheme(v as ThemeChoice)}>
              {(Object.keys(THEME_LABELS) as ThemeChoice[]).map((choice) => (
                <DropdownMenu.RadioItem key={choice} value={choice} className={item}>
                  <span className="flex size-4 items-center justify-center">
                    <DropdownMenu.ItemIndicator>●</DropdownMenu.ItemIndicator>
                  </span>
                  {THEME_LABELS[choice]}
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
            <DropdownMenu.Separator className="bg-border -mx-1 my-1 h-px" />
            <DropdownMenu.Item asChild className={item}>
              <Link to="/definicoes">
                <Settings aria-hidden className="size-4" />
                Definições
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={lock}>
              <Lock aria-hidden className="size-4" />
              Bloquear agora
            </DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={signOut.request}>
              <LogOut aria-hidden className="size-4" />
              Terminar sessão
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {signOut.dialog}
    </>
  );
}
