/** Cobrança única — não entra no plano mensal. */
export const PRECO_IMPLANTACAO_DEFAULT = 1200;
export const REUNIOES_POR_IMPLANTACAO_DEFAULT = 5;
export const PRECO_REUNIAO_AVULSA_DEFAULT = 300;

export type MotivoCreditoReuniao =
  | 'implantacao'
  | 'avulsa'
  | 'baixa_manual'
  | 'ajuste_admin'
  | 'liberacao_pagamento';
