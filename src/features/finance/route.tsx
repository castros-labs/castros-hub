import { createLazyRoute } from '@tanstack/react-router';
import { ComingSoon } from '../../components/ComingSoon.tsx';

export const Route = createLazyRoute('/finance')({
  component: () => (
    <ComingSoon title="Finance" release="R1" summary="Contas, movimentos, categorias, cartões de crédito e resumos mensais." />
  ),
});
