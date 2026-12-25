import type { BackupProblem } from '../../domain/backup/file.ts';

const NBSP = '\u00A0';

/** Number with a space between thousands: "1 234". */
export const count = (value: number): string => String(value).replace(/\B(?=(\d{3})+$)/g, NBSP);

export const documentsText = (value: number): string => `${count(value)} ${value === 1 ? 'documento' : 'documentos'}`;

export function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}${NBSP}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')}${NBSP}MB`;
}

export const PROBLEMS: Record<BackupProblem, string> = {
  damaged: 'O ficheiro está estragado. Não serve para repor os dados.',
  notBackup: 'Este ficheiro não é uma cópia de segurança do Hub.',
  encrypted: 'Esta cópia está cifrada, e o Hub ainda não sabe abri-la.',
  newer: 'Esta cópia foi feita por uma versão mais recente do Hub. Atualize a página.',
  counts: 'Faltam documentos nesta cópia, ou há a mais. Não serve para repor os dados.',
};

const NAMES: Record<string, string> = {
  system: 'Definições do sistema',
  finance: 'Finance · definições',
  'finance/main/accounts': 'Contas',
  'finance/main/transactions': 'Movimentos',
  'finance/main/summaries': 'Totais do mês',
  'finance/main/cardStatements': 'Extratos dos cartões',
  'finance/main/entities': 'Entidades',
  'finance/main/paymentMethods': 'Métodos de pagamento',
  'finance/main/categories': 'Categorias',
  'finance/main/categoryRules': 'Regras de categoria',
  'finance/main/thirdParties': 'Terceiros',
  'finance/main/recurring': 'Recorrentes',
  'finance/main/portfolios': 'Carteiras',
  'audit/main/entries': 'Registo de alterações',
};

/** The modules that are still to come show the path. */
export const collectionName = (path: string): string => NAMES[path] ?? path;
