import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { HrefLink } from '../../components/HrefLink.tsx';

export const BackLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <HrefLink href={href} className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm">
    <ArrowLeft aria-hidden className="size-4" />
    {children}
  </HrefLink>
);

/** The pages of "Definições" are not in the tabs, so each one says where it belongs. */
export const SettingsLink = () => <BackLink href="/finance/definicoes">Definições</BackLink>;
