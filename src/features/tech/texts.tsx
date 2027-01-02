// pt-PT texts used by more than one page of the module. The app says the same (castros-tech lib/app/strings.dart).
import {
  Gamepad2,
  Headphones,
  Laptop,
  Monitor,
  Smartphone,
  Tablet,
  Watch,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { BAD_AMOUNT } from '../../components/fields.tsx';
import type {
  DeviceCategory,
  TechClaimStatus,
  TechClosure,
  TechClosureReason,
  TechComparisonStatus,
  TechPartType,
  TechPaymentKind,
  TechPaymentMethod,
  TechPaymentStatus,
  TechReferralAnswer,
  TechReferralSource,
  TechSupplierWarranty,
  TechUnlockCodeType,
  TechWorkOrder,
  TechWorkOrderStatus,
} from '../../contracts/index.ts';
import { formatCents, formatMonth } from '../../core/i18n/format.ts';
import { parseEuros, ratio } from '../../domain/shared/money.ts';
import { counted } from '../../domain/shared/text.ts';
import type { BenchFilter } from '../../domain/tech/alerts.ts';
import type { PriceFilter } from '../../domain/tech/priceBook.ts';
import type { WorkOrderCost } from '../../domain/tech/payments.ts';
import type { Client } from '../../domain/tech/clients.ts';
import { isMultipleOf5, isPending } from '../../domain/tech/status.ts';
import type { AccountLine } from './search.ts';

export const STATUS_LABELS: Record<TechWorkOrderStatus, string> = {
  received: 'Receção',
  diagnosing: 'Em Diagnóstico',
  awaitingApproval: 'Aguarda Aprovação',
  awaitingParts: 'Aguarda Peças',
  awaitingRepair: 'Aguarda Reparação',
  repairing: 'Em Reparação',
  ready: 'Pronta',
  delivered: 'Entregue',
  closed: 'Concluída',
  inWarranty: 'Em Garantia',
};

export const CATEGORY_LABELS: Record<DeviceCategory, string> = {
  phone: 'Telemóvel',
  laptop: 'Portátil',
  desktop: 'Desktop',
  tablet: 'Tablet',
  smartwatch: 'Smartwatch',
  console: 'Consola',
  accessory: 'Acessório',
  other: 'Outros',
};

export const CATEGORY_ICONS: Record<DeviceCategory, LucideIcon> = {
  phone: Smartphone,
  laptop: Laptop,
  desktop: Monitor,
  tablet: Tablet,
  smartwatch: Watch,
  console: Gamepad2,
  accessory: Headphones,
  other: Wrench,
};

export const PAYMENT_LABELS: Record<TechPaymentStatus, string> = {
  unpaid: 'Por pagar',
  partial: 'Pago em parte',
  paid: 'Pago',
  settled: 'Sem valor a cobrar',
  depositToRefund: 'Sinal por devolver',
};

export const KIND_LABELS: Record<TechPaymentKind, string> = { deposit: 'Sinal', payment: 'Pagamento', refund: 'Reembolso' };
export const METHOD_LABELS: Record<TechPaymentMethod, string> = { cash: 'Numerário', mbway: 'MB Way', transfer: 'Transferência' };

export const FILTER_LABELS: Record<BenchFilter, string> = {
  ready: 'Prontas por levantar',
  unpaid: 'Entregues por pagar',
  depositToRefund: 'Sinais por devolver',
  late: 'Encomendas atrasadas',
  arriving: 'Peças previstas para hoje',
  stalled: 'Paradas',
  undecided: 'Peças por decidir',
  receivable: 'Por receber',
  refunds: 'Reembolsos por receber',
  onOrder: 'Com encomendas em curso',
};

export const CLAIM_LABELS: Record<TechClaimStatus, string> = {
  exceptionRequested: 'Exceção pedida',
  exceptionRefused: 'Exceção recusada',
  rmaOpen: 'RMA aberto',
  shipped: 'Peça enviada',
  confirmedReplacement: 'Avaria confirmada: substituição',
  confirmedRefund: 'Avaria confirmada: reembolso',
  rejected: 'Avaria não confirmada',
};

export const PART_LABELS: Record<TechPartType, string> = {
  display: 'Ecrã',
  battery: 'Bateria',
  chargePort: 'Conector de carga',
  backCover: 'Tampa traseira',
  camera: 'Câmara',
  speaker: 'Altifalante / auricular',
  keyboard: 'Teclado',
  fan: 'Ventoinha',
  accessory: 'Acessório',
  other: 'Outro',
};

/** Of a quote, against the reference shops. */
export const COMPARISON_LABELS: Record<TechComparisonStatus, string> = {
  competitive: 'Preço competitivo',
  close: 'Perto do preço da concorrência',
  aboveCompetitor: 'Acima da concorrência',
  incomplete: 'Sem referência completa',
};

export const PRICE_FILTER_LABELS: Record<PriceFilter, string> = {
  withoutReference: 'Sem referência',
  stale: 'Desatualizados',
  aboveCompetitor: 'Acima da concorrência',
};

export const CODE_LABELS: Record<TechUnlockCodeType, string> = { pin: 'PIN', password: 'Palavra-passe', pattern: 'Padrão' };

export const SOURCE_LABELS: Record<TechReferralSource, string> = {
  client: 'Um cliente',
  person: 'Outra pessoa',
  socialMedia: 'Redes sociais',
  search: 'Pesquisa na internet',
  businessCard: 'Cartão de visita',
  site: 'Site',
  walkIn: 'Passou na rua / montra',
  returning: 'Já era cliente',
  other: 'Outro',
  unknown: 'Não sabe / não indicou',
};

export const LINE_LABELS: Record<AccountLine, string> = {
  revenue: 'Faturação',
  parts: 'Peças',
  shipping: 'Portes e devoluções',
  warranty: 'Garantias e reclamações',
  cancelled: 'Reparações canceladas',
  overhead: 'Consumíveis e ferramentas',
};

export const CLOSURE_LABELS: Record<TechClosureReason, string> = {
  quoteDeclined: 'O cliente recusou o orçamento',
  noRepairPossible: 'Sem reparação possível',
  partUnavailable: 'Peça indisponível',
  clientGaveUp: 'O cliente desistiu',
  other: 'Outro motivo',
};

export const NO_PERSONAL_DATA = 'Não escreva aqui dados pessoais do cliente.';
export const RESOLUTION = 'Resolução: o que foi feito';
export const PRICE_HINT = 'Múltiplo de 5 €. Sem custos: 0.';
export const DELETED_CLIENT = 'Cliente eliminado';
export const LOAD_FAILED = 'Não foi possível ler os dados. Verifique a ligação e volte a abrir a página.';

/** Of a final price that was typed. */
export function priceError(text: string): string | undefined {
  if (text.trim() === '') return 'Indique o valor. Sem custos: 0.';
  const cents = parseEuros(text);
  if (cents === undefined) return BAD_AMOUNT;
  return isMultipleOf5(cents) ? undefined : 'O valor tem de ser múltiplo de 5 €.';
}

/** What opens the quote window. */
export const quoteAction = (order: TechWorkOrder) =>
  order.quoteDraft ? 'Continuar orçamento' : isPending(order) ? 'Mudar orçamento' : order.quote ? 'Novo orçamento' : 'Emitir orçamento';

export const closureText = ({ reason, note }: TechClosure) => `Cancelada: ${note ?? CLOSURE_LABELS[reason]}`;

/** "hoje", "há 1 dia", "há 16 dias". */
export const daysAgo = (days: number) => (days <= 0 ? 'hoje' : `há ${counted(days, 'dia', 'dias')}`);

export const supplierWarrantyLabel = (warranty: TechSupplierWarranty | undefined) =>
  warranty ? `Garantia de ${warranty.unit === 'months' ? counted(warranty.value, 'mês', 'meses') : counted(warranty.value, 'dia', 'dias')}` : 'Sem garantia';

/** "há 14 dias ou mais". */
export const atLeast = (days: number) => `há ${counted(days, 'dia', 'dias')} ou mais`;

/** Basis points: 8761 → "87,6%". */
export function percent(basisPoints: number): string {
  const tenths = ratio(basisPoints, 1, 10);
  return `${Math.trunc(tenths / 10)}${tenths % 10 === 0 ? '' : `,${Math.abs(tenths % 10)}`}%`;
}

/** Tenths of a day: 65 → "6,5 dias". */
export const averageDays = (tenths: number) =>
  tenths === 10 ? '1 dia' : `${Math.trunc(tenths / 10)}${tenths % 10 === 0 ? '' : `,${tenths % 10}`} dias`;

/** "2026-12" → "dezembro de 2026"; "2026" as it is. */
export const periodName = (of: string) => (of.length === 4 ? of : formatMonth(of));

/** +351912345678 → 912 345 678. Other countries keep their code. */
export const phoneText = (e164: string) => e164.replace(/^\+351(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3');

export function referralText(answer: TechReferralAnswer, find: (id: string | undefined) => Client['value'] | undefined): string {
  switch (answer.source) {
    case 'client':
      return find(answer.referredByClientId)?.name ?? DELETED_CLIENT;
    case 'person':
      return `${answer.referredByName ?? SOURCE_LABELS.person} (não é cliente)`;
    case 'other':
      return answer.note ?? SOURCE_LABELS.other;
    default:
      return SOURCE_LABELS[answer.source];
  }
}

/** "62,16 € + 6,17 € + 4,50 € − 62,16 € = 10,67 €": parts, shipping, sending back, refunds. Only for the owner. */
export const lossBreakdown = ({ parts, shipping, returnShipping, refunds, total }: WorkOrderCost) =>
  `${[parts, shipping, returnShipping].map(formatCents).join(' + ')} − ${formatCents(refunds)} = ${formatCents(total)}`;

/** "Custou 4,50 €", or what was recovered. */
export const claimCostText = (cost: number) => (cost < 0 ? `Recuperou ${formatCents(-cost)}` : `Custou ${formatCents(cost)}`);
