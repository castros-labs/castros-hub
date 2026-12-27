// Addresses of the Finance pages (RF-FIN-41): the filters live in the URL. No Firebase here: the router imports it.
import { defaultStringifySearch } from '@tanstack/react-router';
import { idParam, monthParam, oneOf } from '../../core/searchParams.ts';
import { FLOWS, type Flow } from '../../domain/finance/transactions.ts';

/** Ids and months only. The text of a search is never written in the address. */
export type TransactionsSearch = {
  /** Month, YYYY-MM. Absent: the current one. */
  mes?: string | undefined;
  /** First month, for a list of several months of one category. */
  de?: string | undefined;
  tipo?: Flow | undefined;
  conta?: string | undefined;
  /** Empty: "Por categorizar". */
  categoria?: string | undefined;
  terceiro?: string | undefined;
  roundup?: 'sim' | undefined;
  /** Other lists, instead of the month. */
  extrato?: string | undefined;
  recorrente?: string | undefined;
  /** Everything with one third party. */
  pessoa?: string | undefined;
  estado?: 'pendentes' | undefined;
  /** Transaction open over the list. */
  mov?: string | undefined;
};

/** Which entities the list shows. */
export type EntitiesSearch = { ver?: 'sem-nif' | 'parecidos' | undefined };

/** `ver`: only the ones that are switched off. */
export type RulesSearch = { categoria?: string | undefined; ver?: 'desligadas' | undefined };

/** A new rule starts from a transaction, or from a merchant. */
export type NewRuleSearch = { mov?: string | undefined; entidade?: string | undefined };

/** A new recurring transaction can start from one that exists. */
export type NewRecurringSearch = { mov?: string | undefined };

/** A new account, or a credit card. */
export type NewAccountSearch = { tipo?: 'cartao' | undefined };

/** "Pagar cartão": the new transaction starts as a transfer to this card. */
export type NewTransactionSearch = { cartao?: string | undefined };

export type DashboardSearch = { mes?: string | undefined; ver?: 'ano' | undefined };

export function transactionsSearch(raw: Record<string, unknown>): TransactionsSearch {
  return {
    mes: monthParam(raw.mes),
    de: monthParam(raw.de),
    tipo: oneOf(FLOWS, raw.tipo),
    conta: idParam(raw.conta),
    categoria: raw.categoria === '' ? '' : idParam(raw.categoria),
    terceiro: idParam(raw.terceiro),
    roundup: raw.roundup === 'sim' ? 'sim' : undefined,
    extrato: idParam(raw.extrato),
    recorrente: idParam(raw.recorrente),
    pessoa: idParam(raw.pessoa),
    estado: raw.estado === 'pendentes' ? 'pendentes' : undefined,
    mov: idParam(raw.mov),
  };
}

export function newTransactionSearch(raw: Record<string, unknown>): NewTransactionSearch {
  return { cartao: idParam(raw.cartao) };
}

export function newAccountSearch(raw: Record<string, unknown>): NewAccountSearch {
  return { tipo: raw.tipo === 'cartao' ? 'cartao' : undefined };
}

export function newRecurringSearch(raw: Record<string, unknown>): NewRecurringSearch {
  return { mov: idParam(raw.mov) };
}

export function dashboardSearch(raw: Record<string, unknown>): DashboardSearch {
  return { mes: monthParam(raw.mes), ver: raw.ver === 'ano' ? 'ano' : undefined };
}

export function entitiesSearch(raw: Record<string, unknown>): EntitiesSearch {
  return { ver: raw.ver === 'sem-nif' || raw.ver === 'parecidos' ? raw.ver : undefined };
}

export function rulesSearch(raw: Record<string, unknown>): RulesSearch {
  return { categoria: idParam(raw.categoria), ver: raw.ver === 'desligadas' ? 'desligadas' : undefined };
}

export function newRuleSearch(raw: Record<string, unknown>): NewRuleSearch {
  return { mov: idParam(raw.mov), entidade: idParam(raw.entidade) };
}

export function transactionsHref(search: TransactionsSearch): string {
  return `/finance/movimentos${defaultStringifySearch(search)}`;
}
