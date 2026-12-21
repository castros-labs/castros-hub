import { createLazyRoute } from '@tanstack/react-router';
import { ComingSoon } from '../../components/ComingSoon.tsx';

export const Route = createLazyRoute('/tech')({
  component: () => (
    <ComingSoon title="Tech" release="R2" summary="Ordens de reparação, clientes, peças, stock e pagamentos." />
  ),
});
