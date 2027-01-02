// Addresses of the Tech pages (RF-HUB-06, RF-HUB-41): the filters live in the URL. No Firebase here: the router imports
// it. Ids and states only: the text of a search can be the name of a client, so it is never written in the address.
import { defaultStringifySearch } from '@tanstack/react-router';
import {
  DeviceCategorySchema,
  TechPartTypeSchema,
  TechPaymentStatusSchema,
  TechReferralSourceSchema,
  type DeviceCategory,
  type TechPartType,
  type TechPaymentStatus,
  type TechReferralSource,
  type TechWorkOrderStatus,
} from '../../contracts/index.ts';
import { idParam, oneOf, periodParam } from '../../core/searchParams.ts';
import { BENCH_FILTERS, type BenchFilter } from '../../domain/tech/alerts.ts';
import { LISTS, type List } from '../../domain/tech/kpis.ts';
import { PRICE_FILTERS, type PriceFilter } from '../../domain/tech/priceBook.ts';
import { STATUSES } from '../../domain/tech/workOrders.ts';

export type BenchSearch = {
  /** Absent: the ones in progress. */
  ver?: 'entregues' | 'concluidas' | undefined;
  estado?: TechWorkOrderStatus | undefined;
  categoria?: DeviceCategory | undefined;
  /** Client. */
  cliente?: string | undefined;
  pagamento?: TechPaymentStatus | undefined;
  aviso?: BenchFilter | undefined;
  /** What a figure of the dashboard counts, in the period `em`. */
  lista?: List | undefined;
  /** Month, YYYY-MM, or year, YYYY. */
  em?: string | undefined;
};

export function benchSearch(raw: Record<string, unknown>): BenchSearch {
  const em = periodParam(raw.em);
  const lista = oneOf(LISTS, raw.lista);
  return {
    ver: oneOf(['entregues', 'concluidas'], raw.ver),
    estado: oneOf(STATUSES, raw.estado),
    categoria: oneOf(DeviceCategorySchema.options, raw.categoria),
    cliente: idParam(raw.cliente),
    pagamento: oneOf(TechPaymentStatusSchema.options, raw.pagamento),
    aviso: oneOf(BENCH_FILTERS, raw.aviso),
    // One without the other says nothing.
    ...(em && lista && { em, lista }),
  };
}

export type ClientsSearch = {
  origem?: TechReferralSource | 'boca-a-boca' | undefined;
  /** Created in this month, or year. */
  novos?: string | undefined;
};

export function clientsSearch(raw: Record<string, unknown>): ClientsSearch {
  return {
    origem: raw.origem === 'boca-a-boca' ? 'boca-a-boca' : oneOf(TechReferralSourceSchema.options, raw.origem),
    novos: periodParam(raw.novos),
  };
}

export type ClaimsSearch = { ver?: 'por-resolver' | 'paradas' | undefined };

export function claimsSearch(raw: Record<string, unknown>): ClaimsSearch {
  return { ver: oneOf(['por-resolver', 'paradas'], raw.ver) };
}

export type PricesSearch = { ver?: PriceFilter | undefined; tipo?: TechPartType | undefined; categoria?: DeviceCategory | undefined };

export function pricesSearch(raw: Record<string, unknown>): PricesSearch {
  return {
    ver: oneOf(PRICE_FILTERS, raw.ver),
    tipo: oneOf(TechPartTypeSchema.options, raw.tipo),
    categoria: oneOf(DeviceCategorySchema.options, raw.categoria),
  };
}

/** Id in the price book. It has the model and can have the description, so it goes in the search and not in the path. */
export type PriceSearch = { peca?: string | undefined };

export function priceSearch({ peca }: Record<string, unknown>): PriceSearch {
  return { peca: typeof peca === 'string' && peca.length <= 300 && !peca.includes('/') ? peca : undefined };
}

/** Known when it starts from the page of a client or of a device. */
export type IntakeSearch = { cliente?: string | undefined; equipamento?: string | undefined };

export function intakeSearch(raw: Record<string, unknown>): IntakeSearch {
  return { cliente: idParam(raw.cliente), equipamento: idParam(raw.equipamento) };
}

/** `em`: month or year. Absent: this month. */
export type DashboardSearch = { em?: string | undefined };

export function dashboardSearch(raw: Record<string, unknown>): DashboardSearch {
  return { em: periodParam(raw.em) };
}

export const ACCOUNT_LINES = ['revenue', 'parts', 'shipping', 'warranty', 'cancelled', 'overhead'] as const;
export type AccountLine = (typeof ACCOUNT_LINES)[number];

/** Without a line: everything that makes the profit. */
export type AccountsSearch = DashboardSearch & { linha?: AccountLine | undefined };

export function accountsSearch(raw: Record<string, unknown>): AccountsSearch {
  return { em: periodParam(raw.em), linha: oneOf(ACCOUNT_LINES, raw.linha) };
}

export const benchHref = (search: BenchSearch = {}) => `/tech${defaultStringifySearch(search)}`;
export const clientsHref = (search: ClientsSearch) => `/tech/clientes${defaultStringifySearch(search)}`;
export const claimsHref = (search: ClaimsSearch) => `/tech/reclamacoes${defaultStringifySearch(search)}`;
export const dashboardHref = (search: DashboardSearch) => `/tech/painel${defaultStringifySearch(search)}`;
export const accountsHref = (search: AccountsSearch) => `/tech/painel/contas${defaultStringifySearch(search)}`;
export const intakeHref = (search: IntakeSearch = {}) => `/tech/reparacoes/nova${defaultStringifySearch(search)}`;
export const pricesHref = (search: PricesSearch = {}) => `/tech/precos${defaultStringifySearch(search)}`;
export const priceHref = (peca: string) => `/tech/precos/ver${defaultStringifySearch({ peca })}`;
export const suppliersHref = '/tech/fornecedores';
export const newSupplierHref = `${suppliersHref}/novo`;
export const supplierHref = (id: string) => `${suppliersHref}/${id}`;
export const orderHref = (id: string) => `/tech/reparacoes/${id}`;
export const quoteHref = (id: string) => `${orderHref(id)}/orcamento`;
export const clientHref = (id: string) => `/tech/clientes/${id}`;
export const deviceHref = (id: string) => `/tech/equipamentos/${id}`;
export const editHref = (page: string) => `${page}/editar`;
