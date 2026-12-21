import { createLazyRoute } from '@tanstack/react-router';
import { ComingSoon } from '../../components/ComingSoon.tsx';

export const Route = createLazyRoute('/test')({
  component: () => (
    <ComingSoon title="Test" release="R3" summary="Catálogo de testes, perfis e publicação do Castro's Test." />
  ),
});
