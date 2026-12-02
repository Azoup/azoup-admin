import { supabase } from '@/src/lib/supabase';
import {
  atualizarDescontoPlanoAnualViaFunction,
  atualizarExibicaoPlanoStripe,
  atualizarOpcoesPlanoStripe,
  atualizarPromocaoPlanosViaFunction,
  type UpdatePlanoOpcoesPayload,
} from '@/src/services/stripe-admin-api';
import type {
  AdminBillingSettingsRow,
  AdminCouponRow,
  InserirCupomAdminInput,
  PlanoAssinaturaRow,
  PromocaoPlanosPayload,
} from '@/src/types/azoup';
import { dataHojeBrasil, parseReaisBR } from '@/src/utils/format';

export function montarLinhaAdminCoupon(input: InserirCupomAdminInput): Omit<AdminCouponRow, 'id' | 'created_at' | 'updated_at'> {
  const amountReaisInformado = input.amount_off_reais != null ? Number(input.amount_off_reais) : null;
  const amountCentavos = input.amount_off_centavos != null ? Number(input.amount_off_centavos) : null;
  const percentOff = input.percent_off != null ? Number(input.percent_off) : null;
  const valorFixoReais =
    amountReaisInformado != null && amountReaisInformado > 0
      ? amountReaisInformado
      : amountCentavos != null && amountCentavos > 0
        ? amountCentavos / 100
        : null;
  const usaValorFixo = valorFixoReais != null && valorFixoReais > 0 && (percentOff == null || percentOff <= 0);

  if (!input.codigo.trim()) throw new Error('Código é obrigatório');
  if (usaValorFixo && (!valorFixoReais || valorFixoReais <= 0)) {
    throw new Error('Informe um valor fixo válido.');
  }
  if (!usaValorFixo && (!percentOff || percentOff <= 0)) {
    throw new Error('Informe um desconto percentual válido.');
  }
  if (input.duration === 'repeating') {
    const meses = Number(input.duration_in_months);
    if (!Number.isFinite(meses) || meses <= 0) throw new Error('Informe quantos meses o desconto vale.');
  }

  const planIds = [...new Set((input.aplicavel_planos_ids ?? []).map((id) => Number(id)).filter((id) => Number.isFinite(id)))];

  return {
    code: input.codigo.trim().toUpperCase(),
    plan_id: planIds[0] ?? null,
    aplicavel_planos_ids: planIds.length ? planIds : null,
    discount_type: usaValorFixo ? 'amount' : 'percent',
    discount_value: usaValorFixo ? valorFixoReais! : percentOff!,
    duration: input.duration,
    duration_in_months: input.duration === 'repeating' ? input.duration_in_months ?? 3 : null,
    redeem_by: input.redeem_by?.trim() ? input.redeem_by.trim() : null,
    max_redemptions: input.max_redemptions ?? null,
    stripe_coupon_id: input.stripe_coupon_id?.trim() || null,
    stripe_promotion_code_id: input.stripe_promotion_code_id?.trim() || null,
    cupom_anual: input.cupom_anual === true,
    active: true,
    created_by_admin: input.created_by_admin ?? null,
  };
}

function numeroOuNulo(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function dataYmd(value: unknown): string | null {
  const m = `${value ?? ''}`.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function normalizarBillingSettings(row: AdminBillingSettingsRow): AdminBillingSettingsRow {
  const trial = numeroOuNulo(row.trial_dias_padrao) ?? numeroOuNulo(row.trial_days_default);
  return {
    ...row,
    trial_dias_padrao: trial,
    trial_days_default: trial,
    desconto_plano_anual_percent: numeroOuNulo(row.desconto_plano_anual_percent) ?? 0,
    desconto_plano_anual_tipo:
      `${row.desconto_plano_anual_tipo ?? 'percent'}`.trim().toLowerCase() === 'amount' ? 'amount' : 'percent',
    desconto_plano_anual_reais: numeroOuNulo(row.desconto_plano_anual_reais) ?? 0,
    preco_usuario_avulso: numeroOuNulo(row.preco_usuario_avulso) ?? 99,
    preco_empresa_avulso: numeroOuNulo(row.preco_empresa_avulso) ?? 99,
    preco_modulo_ambos: numeroOuNulo(row.preco_modulo_ambos) ?? 99,
    preco_conciliacao_avulso: numeroOuNulo(row.preco_conciliacao_avulso) ?? 99,
    preco_integracao_avulso: numeroOuNulo(row.preco_integracao_avulso) ?? 99,
    promocao_ativa: Boolean(row.promocao_ativa),
    promocao_inicio: dataYmd(row.promocao_inicio),
    promocao_fim: dataYmd(row.promocao_fim),
    promocao_nome: `${row.promocao_nome ?? ''}`.trim(),
    promocao_desconto_tipo: `${row.promocao_desconto_tipo ?? 'percent'}`.trim().toLowerCase() === 'amount' ? 'amount' : 'percent',
    promocao_desconto_percent: numeroOuNulo(row.promocao_desconto_percent) ?? 0,
    promocao_desconto_reais: numeroOuNulo(row.promocao_desconto_reais) ?? 0,
    promocao_meses_ate_cobranca: numeroOuNulo(row.promocao_meses_ate_cobranca) ?? 0,
    promocao_cobranca_mes: numeroOuNulo(row.promocao_cobranca_mes),
    promocao_cobranca_ano: numeroOuNulo(row.promocao_cobranca_ano),
    promocao_imagem_url: `${row.promocao_imagem_url ?? ''}`.trim() || null,
    updated_by_admin: `${row.updated_by_admin ?? ''}`.trim() || null,
  };
}

/** Preço unitário avulso ≥ 0 com até 2 casas. Aceita vírgula / máscara BR. */
export function parsePrecoAvulsoReais(raw: string, rotulo: string): number {
  const limpo = `${raw}`.trim().replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  if (!limpo) throw new Error(`Informe o preço de ${rotulo}.`);
  const n = Number(limpo);
  if (!Number.isFinite(n) || n < 0) throw new Error(`Informe um preço válido de ${rotulo}.`);
  return Math.round(n * 100) / 100;
}

export type PrecosAvulsoPayload = {
  preco_usuario_avulso: number;
  preco_empresa_avulso: number;
  preco_modulo_ambos: number;
  preco_conciliacao_avulso: number;
  preco_integracao_avulso: number;
};

export async function atualizarPrecosAvulso(
  precos: PrecosAvulsoPayload,
  adminEmail?: string | null,
): Promise<AdminBillingSettingsRow> {
  const atual = await obterBillingSettings();
  const patch = {
    ...precos,
    updated_by_admin: adminEmail?.trim() || null,
    updated_at: new Date().toISOString(),
  };
  if (atual?.id != null) {
    const { data, error } = await supabase
      .from('admin_billing_settings')
      .update(patch as never)
      .eq('id', atual.id)
      .select('*')
      .maybeSingle();
    if (error) {
      if (/preco_usuario_avulso|preco_empresa_avulso|preco_modulo_ambos|preco_conciliacao_avulso|preco_integracao_avulso/i.test(error.message)) {
        throw new Error('Colunas de preço avulso ausentes. Rode supabase/sql/migration_asaas_cobranca_avulsa.sql no Supabase.');
      }
      throw new Error(error.message);
    }
    if (!data) throw new Error('Não foi possível atualizar admin_billing_settings.');
    return normalizarBillingSettings(data as AdminBillingSettingsRow);
  }
  const { data, error } = await supabase
    .from('admin_billing_settings')
    .insert({ id: 1, ...patch } as never)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Não foi possível criar admin_billing_settings.');
  return normalizarBillingSettings(data as AdminBillingSettingsRow);
}

/** Percentual 0–100 com até duas casas. Aceita vírgula. */
export function parseDescontoPlanoAnualPercent(raw: string): number {
  const texto = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (!texto) throw new Error('Informe o desconto do plano anual.');
  if (!/^\d+(\.\d{1,2})?$/.test(texto)) {
    throw new Error('Use um número de 0 a 100, com até duas casas decimais.');
  }
  const n = Number(texto);
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    throw new Error('O desconto deve ser de 0 a 100.');
  }
  return Math.round(n * 100) / 100;
}

export async function obterBillingSettings(): Promise<AdminBillingSettingsRow | null> {
  const { data, error } = await supabase.from('admin_billing_settings').select('*').limit(1).maybeSingle();
  if (error && error.code !== 'PGRST116') throw new Error(error.message);
  return data ? normalizarBillingSettings(data as AdminBillingSettingsRow) : null;
}

export async function atualizarDescontoPlanoAnual(
  input: { tipo: 'percent' | 'amount'; percent: number; reais: number },
  adminEmail?: string | null,
): Promise<AdminBillingSettingsRow> {
  const tipo = input.tipo === 'amount' ? 'amount' : 'percent';
  const percent = tipo === 'percent' ? parseDescontoPlanoAnualPercent(String(input.percent)) : 0;
  const reais = tipo === 'amount' ? Math.round(Math.max(0, Number(input.reais)) * 100) / 100 : 0;
  if (tipo === 'amount' && !Number.isFinite(reais)) throw new Error('Informe o desconto em reais.');
  const res = await atualizarDescontoPlanoAnualViaFunction({
    desconto_plano_anual_tipo: tipo,
    desconto_plano_anual_percent: percent,
    desconto_plano_anual_reais: reais,
    updated_by_admin: adminEmail?.trim() || null,
  });
  return normalizarBillingSettings(res.settings as AdminBillingSettingsRow);
}

export function parseDataPromocao(raw: string, campo: string): string | null {
  const texto = raw.trim();
  if (!texto) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    throw new Error(`${campo} inválida. Use o seletor de data.`);
  }
  return texto;
}

export function parseMesesAteCobranca(raw: string): number {
  const texto = raw.trim();
  if (!texto) throw new Error('Informe os meses grátis (0 a 12).');
  if (!/^\d+$/.test(texto)) throw new Error('Os meses grátis precisam ser um número inteiro de 0 a 12.');
  const n = Number(texto);
  if (!Number.isFinite(n) || n < 0 || n > 12) throw new Error('Os meses grátis devem ser de 0 a 12.');
  return n;
}

/** Mês/ano juntos ou ambos vazios. Não pode ser anterior ao mês atual (America/Sao_Paulo). */
export function parsePromocaoCobrancaMesAno(
  mesRaw: string,
  anoRaw: string,
  hojeYmd = dataHojeBrasil(),
): { mes: number | null; ano: number | null } {
  const mesTxt = mesRaw.trim();
  const anoTxt = anoRaw.trim();
  if (!mesTxt && !anoTxt) return { mes: null, ano: null };
  if (!mesTxt || !anoTxt) {
    throw new Error('Preencha mês e ano juntos, ou deixe os dois vazios para cobrar na hora.');
  }
  if (!/^\d+$/.test(mesTxt) || !/^\d+$/.test(anoTxt)) {
    throw new Error('Mês e ano precisam ser números.');
  }
  const mes = Number(mesTxt);
  const ano = Number(anoTxt);
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) throw new Error('O mês deve ser de 1 a 12.');
  if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) throw new Error('O ano deve ser entre 2000 e 2100.');
  const hojeMes = Number(hojeYmd.slice(5, 7));
  const hojeAno = Number(hojeYmd.slice(0, 4));
  if (ano < hojeAno || (ano === hojeAno && mes < hojeMes)) {
    throw new Error('O mês/ano de cobrança não pode ser anterior ao mês atual.');
  }
  return { mes, ano };
}

export function parsePromocaoImagemUrl(raw: string): string | null {
  const texto = raw.trim();
  if (!texto) return null;
  if (!/^https:\/\//i.test(texto)) throw new Error('A URL da imagem precisa começar com https://');
  return texto;
}

/** Valor fixo em reais (≥ 0). Aceita máscara BR. Vazio = 0. */
export function parsePromocaoDescontoReais(raw: string): number {
  const texto = raw.trim();
  if (!texto) return 0;
  const n = parseReaisBR(texto);
  if (n == null) {
    const limpo = texto.replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
    const zero = Number(limpo);
    if (Number.isFinite(zero) && zero === 0) return 0;
    throw new Error('Informe um valor de desconto em reais válido.');
  }
  return Math.round(n * 100) / 100;
}

export function montarPromocaoPlanos(input: {
  ativa: boolean;
  inicio: string;
  fim: string;
  nome: string;
  descontoTipo: 'percent' | 'amount';
  descontoPercent: string;
  descontoReais: string;
  cobrancaMes: string;
  cobrancaAno: string;
  imagemUrl: string;
}): PromocaoPlanosPayload {
  const promocao_inicio = parseDataPromocao(input.inicio, 'Data de início');
  const promocao_fim = parseDataPromocao(input.fim, 'Data de fim');
  if (promocao_inicio && promocao_fim && promocao_fim < promocao_inicio) {
    throw new Error('A data de fim não pode ser anterior à de início.');
  }
  const promocao_nome = input.nome.trim();
  if (input.ativa && !promocao_nome) throw new Error('Informe o nome da promoção.');
  const { mes, ano } = parsePromocaoCobrancaMesAno(input.cobrancaMes, input.cobrancaAno);
  const tipo = input.descontoTipo === 'amount' ? 'amount' : 'percent';
  const percent =
    tipo === 'percent' ? parseDescontoPlanoAnualPercent(input.descontoPercent.trim() ? input.descontoPercent : '0') : 0;
  const reais = tipo === 'amount' ? parsePromocaoDescontoReais(input.descontoReais) : 0;
  return {
    promocao_ativa: input.ativa,
    promocao_inicio,
    promocao_fim,
    promocao_nome,
    promocao_desconto_tipo: tipo,
    promocao_desconto_percent: percent,
    promocao_desconto_reais: reais,
    promocao_meses_ate_cobranca: 0,
    promocao_cobranca_mes: mes,
    promocao_cobranca_ano: ano,
    promocao_imagem_url: parsePromocaoImagemUrl(input.imagemUrl),
  };
}

export async function atualizarPromocaoPlanos(
  payload: PromocaoPlanosPayload,
  adminEmail?: string | null,
): Promise<AdminBillingSettingsRow> {
  const res = await atualizarPromocaoPlanosViaFunction({
    ...payload,
    updated_by_admin: adminEmail?.trim() || null,
  });
  return normalizarBillingSettings(res.settings as AdminBillingSettingsRow);
}

export async function atualizarTrialDias(dias: number): Promise<void> {
  const atual = await obterBillingSettings();
  if (atual?.id) {
    const { error } = await supabase
      .from('admin_billing_settings')
      .update({ trial_dias_padrao: dias, updated_at: new Date().toISOString() } as never)
      .eq('id', atual.id);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase.from('admin_billing_settings').insert({
    trial_dias_padrao: dias,
    updated_at: new Date().toISOString(),
  } as never);
  if (error) throw new Error(error.message);
}

export async function listarPlanos(): Promise<PlanoAssinaturaRow[]> {
  const { data, error } = await supabase.from('planos_assinatura').select('*').order('nome');
  if (error) throw new Error(error.message);
  return (data ?? []) as PlanoAssinaturaRow[];
}

export async function atualizarExibicaoPlano(planoId: number, exibir: boolean): Promise<PlanoAssinaturaRow> {
  const res = await atualizarExibicaoPlanoStripe(planoId, exibir);
  return res.plano as PlanoAssinaturaRow;
}

export async function atualizarOpcoesPlano(payload: UpdatePlanoOpcoesPayload): Promise<PlanoAssinaturaRow> {
  const res = await atualizarOpcoesPlanoStripe(payload);
  return res.plano as PlanoAssinaturaRow;
}

export async function listarCuponsAdmin(): Promise<AdminCouponRow[]> {
  const { data, error } = await supabase.from('admin_coupons').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminCouponRow[];
}

export async function inserirCupomAdmin(input: InserirCupomAdminInput): Promise<AdminCouponRow> {
  const row = montarLinhaAdminCoupon(input);
  const { data, error } = await supabase.from('admin_coupons').insert(row as never).select('*').single();
  if (error) {
    if (/cupom_anual|schema cache/i.test(error.message)) {
      throw new Error('Execute supabase/sql/migration_admin_coupons_cupom_anual.sql no Supabase antes de gravar o cupom anual.');
    }
    throw new Error(error.message);
  }
  return data as AdminCouponRow;
}

/** Usos Asaas em assinatura_cupons. Tabela do Confec: falha silenciosa se o painel não puder ler. */
export async function contarUsosCupomAsaas(adminCouponId: string): Promise<number | null> {
  const { count, error } = await supabase
    .from('assinatura_cupons')
    .select('id', { count: 'exact', head: true })
    .eq('admin_coupon_id', adminCouponId);
  if (error) return null;
  return count ?? 0;
}
