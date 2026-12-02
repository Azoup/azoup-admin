/** Espelho de Confec `billingQuote.quoteSubscription` / `quoteAvulso` + desconto anual (preview no painel). */

export const ASAAS_MIN_BRL = 5;
export const PRECO_PDV_DEFAULT = 97;
export const PRECO_ECOMMERCE_DEFAULT = 97;
export const PRECO_EMPRESA_FALLBACK = 199;
export const PRECO_AVULSO_DEFAULT = 99;
/** TEF: uma maquininha por mês. Sem adesão e sem mensalidade de loja. */
export const PRECO_TEF_MAQUININHA = 99;
export const CONFEC_CONVITE_BASE_URL = 'https://confec.azoup.com.br/convite';

export type ModuloAvulso = 'confec' | 'pdv' | 'ambos';

export type PreCadastroQuoteLine = {
  codigo: string;
  rotulo: string;
  quantidade: number;
  unitario: number;
  total: number;
};

export type PreCadastroQuoteInput = {
  planoNome?: string | null;
  precoBase: number;
  precoUsuario: number;
  precoEmpresa: number;
  precoPdv: number;
  precoEcommerce: number;
  precoConciliacao: number;
  usuariosAdicionais: number;
  empresasAdicionais: number;
  pdvAssentos: number;
  ecommerceLojas: number;
  conciliacaoContas: number;
  descontoAnualPercent: number;
  /** Abatido uma vez do total dos 12 meses quando o tipo do desconto anual é valor fixo. */
  descontoAnualReais?: number;
};

export type PreCadastroQuoteAvulsoInput = {
  modulo: ModuloAvulso | string | null | undefined;
  usuariosContratados: number;
  empresasAdicionais: number;
  conciliacaoContas: number;
  /** Lojas / integrações e-commerce. */
  integracoes: number;
  /** Maquininhas TEF. Só entra na cotação com módulo PDV ou Confec e PDV. */
  tefMaquininhas?: number;
  precoUsuario?: number;
  precoEmpresa?: number;
  precoModuloAmbos?: number;
  precoConciliacao?: number;
  precoIntegracao?: number;
  descontoAnualPercent: number;
  descontoAnualReais?: number;
};

export type PreCadastroQuoteResult = {
  linhas: PreCadastroQuoteLine[];
  subtotal: number;
  totalMensal: number;
  descontoAnualPercent: number;
  descontoAnualReais: number;
  mensalComDescontoAnual: number;
  totalAnual: number;
  bloqueio: 'abaixo_minimo_asaas' | null;
  modelo?: 'legado' | 'avulso';
  modulo?: ModuloAvulso | null;
};

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function qty(value: unknown): number {
  return Math.max(0, Math.floor(Number(value) || 0));
}

function line(codigo: string, rotulo: string, quantidade: unknown, unitario: unknown): PreCadastroQuoteLine | null {
  const q = qty(quantidade);
  const unit = roundMoney(Number(unitario) || 0);
  if (!q || unit <= 0) return null;
  return {
    codigo,
    rotulo,
    quantidade: q,
    unitario: unit,
    total: roundMoney(q * unit),
  };
}

export function normalizeModuloAvulso(value: unknown): ModuloAvulso | null {
  const modulo = `${value ?? ''}`.trim().toLowerCase();
  if (modulo === 'confec' || modulo === 'pdv' || modulo === 'ambos') return modulo;
  return null;
}

export function isModeloAvulso(value: unknown): boolean {
  if (value && typeof value === 'object' && 'modelo_cobranca' in (value as object)) {
    return `${(value as { modelo_cobranca?: unknown }).modelo_cobranca ?? ''}`.trim().toLowerCase() === 'avulso';
  }
  return `${value ?? ''}`.trim().toLowerCase() === 'avulso';
}

function comDescontoAnual(
  totalMensal: number,
  descontoAnualPercent: number,
  descontoAnualReais = 0,
): PreCadastroQuoteResult {
  const percent = Math.min(100, Math.max(0, Number(descontoAnualPercent) || 0));
  const reais = Math.max(0, Number(descontoAnualReais) || 0);
  const anoCheio = roundMoney(totalMensal * 12);
  const usaReais = reais > 0 && percent <= 0;
  const totalAnual = usaReais ? roundMoney(Math.max(0, anoCheio - reais)) : roundMoney(anoCheio * (1 - percent / 100));
  const mensalComDescontoAnual = roundMoney(totalAnual / 12);
  let bloqueio: 'abaixo_minimo_asaas' | null = null;
  if (totalMensal > 0 && totalMensal < ASAAS_MIN_BRL) bloqueio = 'abaixo_minimo_asaas';
  return {
    linhas: [],
    subtotal: totalMensal,
    totalMensal,
    descontoAnualPercent: usaReais ? 0 : percent,
    descontoAnualReais: usaReais ? reais : 0,
    mensalComDescontoAnual,
    totalAnual,
    bloqueio,
  };
}

export function quotePreCadastro(input: PreCadastroQuoteInput): PreCadastroQuoteResult {
  const linhas = [
    line('plano', input.planoNome || 'Plano', 1, input.precoBase),
    line('usuarios', 'Usuário adicional', input.usuariosAdicionais, input.precoUsuario),
    line('empresas', 'Empresa adicional', input.empresasAdicionais, input.precoEmpresa),
    line('pdv', 'Contratar PDV', input.pdvAssentos, input.precoPdv),
    line('ecommerce', 'Loja e-commerce', input.ecommerceLojas, input.precoEcommerce),
    line('conciliacao', 'Conta de conciliação bancária', input.conciliacaoContas, input.precoConciliacao),
  ].filter((item): item is PreCadastroQuoteLine => Boolean(item));

  const subtotal = roundMoney(linhas.reduce((sum, item) => sum + item.total, 0));
  const base = comDescontoAnual(subtotal, input.descontoAnualPercent, input.descontoAnualReais);
  return { ...base, linhas, subtotal, modelo: 'legado' };
}

/** Espelho Confec `quoteAvulso` + desconto anual do painel. */
export function quoteAvulso(input: PreCadastroQuoteAvulsoInput): PreCadastroQuoteResult {
  const modulo = normalizeModuloAvulso(input.modulo);
  const usuarios = Math.max(0, Math.floor(Number(input.usuariosContratados) || 0));
  const precoUsuario = Number(input.precoUsuario) > 0 ? Number(input.precoUsuario) : PRECO_AVULSO_DEFAULT;
  const precoEmpresa = Number(input.precoEmpresa) > 0 ? Number(input.precoEmpresa) : PRECO_AVULSO_DEFAULT;
  const precoModuloAmbos = Number(input.precoModuloAmbos) > 0 ? Number(input.precoModuloAmbos) : PRECO_AVULSO_DEFAULT;
  const precoConciliacao = Number(input.precoConciliacao) > 0 ? Number(input.precoConciliacao) : PRECO_AVULSO_DEFAULT;
  const precoIntegracao = Number(input.precoIntegracao) > 0 ? Number(input.precoIntegracao) : PRECO_AVULSO_DEFAULT;

  const linhas: PreCadastroQuoteLine[] = [
    line('usuarios', 'Usuário', usuarios, precoUsuario),
    line('modulo_ambos', 'Confec e PDV', modulo === 'ambos' ? 1 : 0, precoModuloAmbos),
    line('empresas', 'Empresa adicional', input.empresasAdicionais, precoEmpresa),
    line('conciliacao', 'Conta de conciliação bancária', input.conciliacaoContas, precoConciliacao),
    line('integracao', 'Integração', input.integracoes, precoIntegracao),
    line(
      'tef',
      'TEF (maquininha)',
      modulo === 'pdv' || modulo === 'ambos' ? input.tefMaquininhas : 0,
      PRECO_TEF_MAQUININHA,
    ),
  ].filter((item): item is PreCadastroQuoteLine => Boolean(item));

  if (modulo === 'confec' || modulo === 'pdv') {
    linhas.unshift({
      codigo: 'modulo',
      rotulo: modulo === 'pdv' ? 'Módulo PDV' : 'Módulo Confec',
      quantidade: 1,
      unitario: 0,
      total: 0,
    });
  }
  linhas.push({
    codigo: 'empresa_inclusa',
    rotulo: 'Empresa inclusa',
    quantidade: 1,
    unitario: 0,
    total: 0,
  });

  const subtotal = roundMoney(linhas.reduce((sum, item) => sum + item.total, 0));
  const base = comDescontoAnual(subtotal, input.descontoAnualPercent, input.descontoAnualReais);
  return { ...base, linhas, subtotal, modelo: 'avulso', modulo };
}

export function valorMensalEfetivo(calculado: number, override: number | null | undefined): number {
  if (override != null && Number.isFinite(override) && override >= 0) return roundMoney(override);
  return roundMoney(calculado);
}

export function valorAnualEfetivo(calculado: number, override: number | null | undefined): number {
  if (override != null && Number.isFinite(override) && override >= 0) return roundMoney(override);
  return roundMoney(calculado);
}

export function linkConvitePreCadastro(token: string): string {
  return `${CONFEC_CONVITE_BASE_URL}/${encodeURIComponent(token)}`;
}

export function precoPdvDeSettings(settings: { preco_pdv_assento?: unknown } | null | undefined): number {
  const n = Number(settings?.preco_pdv_assento);
  return n > 0 ? n : PRECO_PDV_DEFAULT;
}

export function precoEcommerceDeSettings(settings: { preco_ecommerce_loja?: unknown } | null | undefined): number {
  const n = Number(settings?.preco_ecommerce_loja);
  return n > 0 ? n : PRECO_ECOMMERCE_DEFAULT;
}

export function precoConciliacaoDeSettings(settings: { preco_conciliacao_conta?: unknown } | null | undefined): number {
  const n = Number(settings?.preco_conciliacao_conta);
  return n > 0 ? n : 0;
}

export function precoEmpresaDoPlano(plano: { preco_cnpj_adicional?: unknown } | null | undefined): number {
  const n = Number(plano?.preco_cnpj_adicional);
  return n > 0 ? n : PRECO_EMPRESA_FALLBACK;
}

function precoAvulsoDe(value: unknown): number {
  const n = Number(value);
  return n > 0 ? n : PRECO_AVULSO_DEFAULT;
}

export function precoUsuarioAvulsoDeSettings(settings: { preco_usuario_avulso?: unknown } | null | undefined): number {
  return precoAvulsoDe(settings?.preco_usuario_avulso);
}

export function precoEmpresaAvulsoDeSettings(settings: { preco_empresa_avulso?: unknown } | null | undefined): number {
  return precoAvulsoDe(settings?.preco_empresa_avulso);
}

export function precoModuloAmbosDeSettings(settings: { preco_modulo_ambos?: unknown } | null | undefined): number {
  return precoAvulsoDe(settings?.preco_modulo_ambos);
}

export function precoConciliacaoAvulsoDeSettings(settings: { preco_conciliacao_avulso?: unknown } | null | undefined): number {
  return precoAvulsoDe(settings?.preco_conciliacao_avulso);
}

export function precoIntegracaoAvulsoDeSettings(settings: { preco_integracao_avulso?: unknown } | null | undefined): number {
  return precoAvulsoDe(settings?.preco_integracao_avulso);
}

export function rotuloModuloAvulso(modulo: unknown): string {
  const m = normalizeModuloAvulso(modulo);
  if (m === 'confec') return 'Confec';
  if (m === 'pdv') return 'PDV';
  if (m === 'ambos') return 'Confec + PDV';
  return '—';
}
