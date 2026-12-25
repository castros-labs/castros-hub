// Address of the audit view: the filters live in the URL. No Firebase here: the router imports it.
export const AUDIT_APPS = { hub: 'Hub', finance: 'Finance', tech: 'Tech', script: 'Script no PC' } as const;
export const AUDIT_ACTIONS = {
  delete: 'Eliminação',
  restore: 'Reposição',
  recategorize: 'Categorias aplicadas',
  securitySetting: 'Segurança',
  ownerClaim: 'Acesso de dono',
  bridgeReversal: 'Estorno da ponte',
  anonymize: 'Anonimização',
  catalogPublish: 'Publicação do catálogo',
} as const;

export type AuditApp = keyof typeof AUDIT_APPS;
export type AuditAction = keyof typeof AUDIT_ACTIONS;

export type AuditSearch = {
  app?: AuditApp | undefined;
  acao?: AuditAction | undefined;
  /** First and last day, YYYY-MM-DD. */
  de?: string | undefined;
  ate?: string | undefined;
};

const keyOf = <T extends object>(labels: T, value: unknown): keyof T | undefined =>
  typeof value === 'string' && Object.hasOwn(labels, value) ? (value as keyof T) : undefined;

function day(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : undefined;
}

export function auditSearch(raw: Record<string, unknown>): AuditSearch {
  return { app: keyOf(AUDIT_APPS, raw.app), acao: keyOf(AUDIT_ACTIONS, raw.acao), de: day(raw.de), ate: day(raw.ate) };
}
