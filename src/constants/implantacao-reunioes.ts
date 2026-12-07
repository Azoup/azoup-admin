/** Cobrança única — não entra no plano mensal. */
export const PRECO_IMPLANTACAO_DEFAULT = 1200;
export const REUNIOES_POR_IMPLANTACAO_DEFAULT = 5;
export const PRECO_REUNIAO_AVULSA_DEFAULT = 300;
/** Pagamento único. Não parcela e não vira mensalidade. */
export const PRECO_CONSULTORIA = 4320;
export const HORAS_CONSULTORIA_MES = 24;

export type MotivoCreditoReuniao =
  | 'implantacao'
  | 'avulsa'
  | 'consultoria'
  | 'baixa_manual'
  | 'ajuste_admin'
  | 'liberacao_pagamento';
