import {
  HORAS_CONSULTORIA_MES,
  PRECO_CONSULTORIA,
  PRECO_IMPLANTACAO_DEFAULT,
  PRECO_REUNIAO_AVULSA_DEFAULT,
  REUNIOES_POR_IMPLANTACAO_DEFAULT,
  type MotivoCreditoReuniao,
} from '@/src/constants/implantacao-reunioes';
import { supabase } from '@/src/lib/supabase';
import { formatBRLFromReais } from '@/src/utils/format';
import type { ClienteAzoupRow } from '@/src/types/azoup';
import {
  baixarCreditoReuniaoViaFunction,
  confirmarLinkPagamentoClienteViaFunction,
  confirmarPagamentoReuniaoViaFunction,
  sincronizarAdicionaisClienteViaFunction,
  criarCobrancaImplantacaoViaFunction,
  criarCobrancaReuniaoAvulsaViaFunction,
  criarLinkPagamentoClienteViaFunction,
  criarLinkPagamentoExtraViaFunction,
  definirTemReuniaoViaFunction,
} from '@/src/services/stripe-admin-api';

export function clienteTemReuniaoElegivel(cliente?: Pick<ClienteAzoupRow, 'tem_reuniao'> | null): boolean {
  return cliente?.tem_reuniao === true;
}

export function rotuloSaldoReunioes(cliente?: ClienteAzoupRow | null): string {
  if (!cliente) return '—';
  if (cliente.reunioes_ilimitadas) return 'Ilimitado';
  const n = Number(cliente.reunioes_saldo) || 0;
  return `${n} ${n === 1 ? 'reunião' : 'reuniões'}`;
}

export async function atualizarTemReuniaoCliente(params: {
  clienteId: string;
  temReuniao: boolean;
  adminEmail?: string | null;
}): Promise<ClienteAzoupRow> {
  try {
    const res = await definirTemReuniaoViaFunction({
      cliente_id: params.clienteId,
      tem_reuniao: params.temReuniao,
      updated_by_admin: params.adminEmail ?? null,
    });
    return res.cliente as ClienteAzoupRow;
  } catch {
    const { data, error } = await supabase
      .from('clientes_azoup')
      .update({ tem_reuniao: params.temReuniao } as never)
      .eq('id', params.clienteId)
      .select('*')
      .maybeSingle();
    if (error) {
      if (/tem_reuniao/i.test(error.message)) {
        throw new Error('Coluna tem_reuniao ausente. Rode supabase/sql/migration_cliente_implantacao_reunioes.sql.');
      }
      throw new Error(error.message);
    }
    if (!data) throw new Error('Cliente não encontrado.');
    return data as ClienteAzoupRow;
  }
}

export async function baixarUmaReuniao(params: {
  clienteId: string;
  adminEmail?: string | null;
  observacao?: string | null;
}): Promise<ClienteAzoupRow> {
  const res = await baixarCreditoReuniaoViaFunction({
    cliente_id: params.clienteId,
    updated_by_admin: params.adminEmail ?? null,
    observacao: params.observacao ?? null,
  });
  return res.cliente as ClienteAzoupRow;
}

export async function criarCobrancaImplantacao(params: {
  clienteId: string;
  adminEmail?: string | null;
  billingType?: 'BOLETO' | 'PIX' | 'CREDIT_CARD';
}) {
  return criarCobrancaImplantacaoViaFunction({
    cliente_id: params.clienteId,
    billing_type: params.billingType ?? 'BOLETO',
    updated_by_admin: params.adminEmail ?? null,
  });
}

export async function criarCobrancaReuniaoAvulsa(params: {
  clienteId: string;
  adminEmail?: string | null;
  billingType?: 'BOLETO' | 'PIX' | 'CREDIT_CARD';
}) {
  return criarCobrancaReuniaoAvulsaViaFunction({
    cliente_id: params.clienteId,
    billing_type: params.billingType ?? 'BOLETO',
    updated_by_admin: params.adminEmail ?? null,
  });
}

export type ServicoLinkPagamento = 'implantacao' | 'avulsa' | 'consultoria' | 'extra';

export type ItemLinkPagamento = {
  tipo: ServicoLinkPagamento | string;
  quantidade?: number | null;
  valor?: number | null;
  horas?: number | null;
};

export async function criarLinkPagamentoExtra(params: {
  preCadastroId: string;
  servicos: ServicoLinkPagamento[];
  quantidade?: number;
  valorExtra?: number | null;
  adminEmail?: string | null;
}) {
  return criarLinkPagamentoExtraViaFunction({
    pre_cadastro_id: params.preCadastroId,
    servicos: params.servicos,
    quantidade: params.quantidade,
    valor_extra: params.valorExtra ?? null,
    updated_by_admin: params.adminEmail ?? null,
  });
}

function itensDoLink(link: { tipo?: string | null; itens?: ItemLinkPagamento[] | null }): ItemLinkPagamento[] {
  return Array.isArray(link.itens) ? link.itens : [];
}

export function linkIncluiServico(
  link: { tipo?: string | null; itens?: ItemLinkPagamento[] | null },
  tipo: string,
): boolean {
  if (`${link.tipo ?? ''}` === tipo) return true;
  return itensDoLink(link).some((item) => `${item.tipo ?? ''}` === tipo);
}

export function rotuloLinkPagamentoServicos(link: {
  tipo?: string | null;
  quantidade?: number | null;
  valor?: number | null;
  consultoria_horas_mes?: number | null;
  itens?: ItemLinkPagamento[] | null;
}): string {
  const valor = formatBRLFromReais(Number(link.valor) || 0);
  const itens = itensDoLink(link);
  if ((link.tipo === 'combo' || itens.length > 1) && itens.length) {
    const partes = itens.map((item) => {
      if (item.tipo === 'implantacao') return 'Implantação';
      if (item.tipo === 'consultoria') return 'Consultoria';
      if (item.tipo === 'extra') return `Valor extra ${formatBRLFromReais(Number(item.valor) || 0)}`;
      const quantidade = Math.max(1, Math.floor(Number(item.quantidade) || 1));
      return `${quantidade} ${quantidade === 1 ? 'reunião avulsa' : 'reuniões avulsas'}`;
    });
    return `${partes.join(' + ')} · ${valor}`;
  }
  if (link.tipo === 'implantacao') return `Implantação · ${valor}`;
  if (link.tipo === 'consultoria') {
    const horas = Math.max(0, Math.floor(Number(link.consultoria_horas_mes) || HORAS_CONSULTORIA_MES));
    return `Consultoria · ${valor} · ${horas}h/mês`;
  }
  if (link.tipo === 'extra') return `Valor extra · ${valor}`;
  const quantidade = Math.max(1, Math.floor(Number(link.quantidade) || 1));
  return `${quantidade} ${quantidade === 1 ? 'reunião avulsa' : 'reuniões avulsas'} · ${valor}`;
}

export type LinkPagamentoCliente = {
  id: string;
  cliente_id: string;
  tipo: 'implantacao' | 'avulsa' | 'consultoria' | 'extra' | 'combo' | string;
  quantidade: number;
  valor: number;
  consultoria_horas_mes?: number | null;
  itens?: ItemLinkPagamento[] | null;
  asaas_payment_id?: string | null;
  invoice_url?: string | null;
  bank_slip_url?: string | null;
  status?: string | null;
  confirmado_em?: string | null;
  criado_em?: string | null;
  /** `convite` = link gerado no pré-cadastro e ligado a este cliente. */
  origem?: 'cliente' | 'convite';
};

export function linkPagamentoClienteConfirmado(link: Pick<LinkPagamentoCliente, 'confirmado_em'>): boolean {
  return `${link.confirmado_em ?? ''}`.trim().length > 0;
}

function ultimaDataAdicional(
  tipo: string,
  links: Array<Pick<LinkPagamentoCliente, 'tipo' | 'confirmado_em' | 'itens'>>,
  creditos: Array<{ motivo: string; created_at?: string | null }>,
): string {
  const datas = [
    ...links
      .filter((link) => linkIncluiServico(link, tipo) && `${link.confirmado_em ?? ''}`.trim())
      .map((link) => `${link.confirmado_em}`.trim()),
    ...creditos
      .filter((item) => item.motivo === tipo && `${item.created_at ?? ''}`.trim())
      .map((item) => `${item.created_at}`.trim()),
  ].sort();
  return datas[datas.length - 1] ?? '';
}

function adicionalAguardando(
  tipo: string,
  links: Array<Pick<LinkPagamentoCliente, 'tipo' | 'confirmado_em' | 'itens'>>,
): boolean {
  return links.some((link) => linkIncluiServico(link, tipo) && !`${link.confirmado_em ?? ''}`.trim());
}

/** Quais adicionais o cliente já pagou e a data do pagamento, para a ficha. */
export function resumoAdicionaisNaFicha(input: {
  cliente?: ClienteAzoupRow | null;
  links: Array<Pick<LinkPagamentoCliente, 'tipo' | 'confirmado_em' | 'itens'>>;
  creditos: Array<{ motivo: string; created_at?: string | null }>;
  formatarData: (iso: string) => string;
}): { quais: string; implantacao: string; avulsa: string; consultoria: string } {
  const pagos: string[] = [];
  if (input.cliente?.implantacao_contratada === true) pagos.push('Implantação');
  if (Math.max(0, Math.floor(Number(input.cliente?.reunioes_avulsas_contratadas) || 0)) > 0) pagos.push('Reunião avulsa');
  if (input.cliente?.consultoria_contratada === true) pagos.push('Consultoria');

  const quando = (tipo: 'implantacao' | 'avulsa' | 'consultoria') => {
    const iso = ultimaDataAdicional(tipo, input.links, input.creditos);
    return iso ? input.formatarData(iso) : '';
  };
  const implantacaoData = quando('implantacao');
  const avulsaData = quando('avulsa');
  const consultoriaData = quando('consultoria');
  const avulsas = Math.max(0, Math.floor(Number(input.cliente?.reunioes_avulsas_contratadas) || 0));
  const horas = Math.max(0, Math.floor(Number(input.cliente?.consultoria_horas_mes) || 0));
  const contratos = Math.max(0, Math.floor(Number(input.cliente?.consultoria_contratos) || 0));

  return {
    quais: pagos.length ? pagos.join(' · ') : 'Nenhum',
    implantacao:
      input.cliente?.implantacao_contratada === true
        ? implantacaoData
          ? `Paga em ${implantacaoData}`
          : 'Contratada'
        : adicionalAguardando('implantacao', input.links)
          ? 'Aguardando pagamento'
          : 'Não contratada',
    avulsa:
      avulsas > 0
        ? `${avulsas} ${avulsas === 1 ? 'reunião' : 'reuniões'}${avulsaData ? ` · paga em ${avulsaData}` : ''}`
        : adicionalAguardando('avulsa', input.links)
          ? 'Aguardando pagamento'
          : 'Não contratou',
    consultoria:
      input.cliente?.consultoria_contratada === true
        ? `${contratos || 1} ${(contratos || 1) === 1 ? 'contrato' : 'contratos'} · ${horas || HORAS_CONSULTORIA_MES}h${consultoriaData ? ` · paga em ${consultoriaData}` : ''}${adicionalAguardando('consultoria', input.links) ? ' · outro link aguardando' : ''}`
        : adicionalAguardando('consultoria', input.links)
          ? 'Aguardando pagamento'
          : 'Não contratada',
  };
}

export function rotuloContratacoesCliente(cliente?: ClienteAzoupRow | null): {
  implantacao: string;
  avulsa: string;
  consultoria: string;
} {
  const avulsas = Math.max(0, Math.floor(Number(cliente?.reunioes_avulsas_contratadas) || 0));
  const horas = Math.max(0, Math.floor(Number(cliente?.consultoria_horas_mes) || 0));
  const contratos = Math.max(0, Math.floor(Number(cliente?.consultoria_contratos) || 0));
  return {
    implantacao: cliente?.implantacao_contratada === true ? 'Contratada' : 'Não contratada',
    avulsa:
      avulsas > 0
        ? `Contratou ${avulsas} ${avulsas === 1 ? 'reunião' : 'reuniões'}`
        : 'Não contratou',
    consultoria:
      cliente?.consultoria_contratada === true
        ? `Contratada · ${contratos || 1} ${(contratos || 1) === 1 ? 'contrato' : 'contratos'} · ${horas || HORAS_CONSULTORIA_MES}h`
        : 'Não contratada',
  };
}

export async function listarLinksPagamentoCliente(clienteId: string): Promise<LinkPagamentoCliente[]> {
  const { data, error } = await supabase
    .from('admin_cliente_links_pagamento')
    .select(
      'id,cliente_id,tipo,quantidade,valor,consultoria_horas_mes,itens,asaas_payment_id,invoice_url,bank_slip_url,status,confirmado_em,criado_em',
    )
    .eq('cliente_id', clienteId)
    .order('criado_em', { ascending: false });
  if (error) {
    if (/admin_cliente_links_pagamento|schema cache|does not exist/i.test(error.message)) return [];
    throw new Error(error.message);
  }
  return ((data ?? []) as LinkPagamentoCliente[]).map((link) => ({ ...link, origem: 'cliente' as const }));
}

export async function listarLinksPagamentoConviteDoCliente(clienteId: string): Promise<LinkPagamentoCliente[]> {
  const { data: convites, error: erroConvite } = await supabase
    .from('admin_pre_cadastros')
    .select('id')
    .eq('cliente_id', clienteId);
  if (erroConvite) throw new Error(erroConvite.message);
  const ids = (convites ?? []).map((item) => `${(item as { id?: string }).id ?? ''}`.trim()).filter(Boolean);
  if (!ids.length) return [];
  const selecionar =
    'id,pre_cadastro_id,tipo,quantidade,valor,consultoria_horas_mes,itens,asaas_payment_id,invoice_url,bank_slip_url,status,confirmado_em,criado_em';
  const { data, error } = await supabase
    .from('admin_links_pagamento')
    .select(selecionar)
    .in('pre_cadastro_id', ids)
    .order('criado_em', { ascending: false });
  if (error) {
    if (/admin_links_pagamento|confirmado_em|schema cache|does not exist/i.test(error.message)) return [];
    throw new Error(error.message);
  }
  return ((data ?? []) as Array<Omit<LinkPagamentoCliente, 'cliente_id' | 'origem'>>).map((link) => ({
    ...link,
    cliente_id: clienteId,
    origem: 'convite' as const,
  }));
}

export async function sincronizarAdicionaisCliente(params: { clienteId: string; adminEmail?: string | null }) {
  return sincronizarAdicionaisClienteViaFunction({
    cliente_id: params.clienteId,
    updated_by_admin: params.adminEmail ?? null,
  });
}

export async function criarLinkPagamentoCliente(params: {
  clienteId: string;
  servicos: ServicoLinkPagamento[];
  quantidade?: number;
  valorExtra?: number | null;
  adminEmail?: string | null;
}) {
  return criarLinkPagamentoClienteViaFunction({
    cliente_id: params.clienteId,
    servicos: params.servicos,
    quantidade: params.quantidade,
    valor_extra: params.valorExtra ?? null,
    updated_by_admin: params.adminEmail ?? null,
  });
}

export async function confirmarLinkPagamentoCliente(params: {
  clienteId: string;
  linkId: string;
  adminEmail?: string | null;
}) {
  const res = await confirmarLinkPagamentoClienteViaFunction({
    cliente_id: params.clienteId,
    link_id: params.linkId,
    updated_by_admin: params.adminEmail ?? null,
  });
  return res.cliente as ClienteAzoupRow;
}

export async function confirmarPagamentoReuniao(params: {
  clienteId: string;
  paymentId: string;
  tipo: 'implantacao' | 'avulsa';
  adminEmail?: string | null;
}): Promise<ClienteAzoupRow> {
  const res = await confirmarPagamentoReuniaoViaFunction({
    cliente_id: params.clienteId,
    payment_id: params.paymentId,
    tipo: params.tipo,
    updated_by_admin: params.adminEmail ?? null,
  });
  return res.cliente as ClienteAzoupRow;
}

export async function listarHistoricoCreditosReuniao(clienteId: string, limit = 30) {
  const { data, error } = await supabase
    .from('admin_cliente_reuniao_creditos')
    .select('*')
    .eq('cliente_id', clienteId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    if (/admin_cliente_reuniao_creditos|schema cache/i.test(error.message)) return [];
    throw new Error(error.message);
  }
  return (data ?? []) as Array<{
    id: string;
    delta: number;
    motivo: MotivoCreditoReuniao | string;
    asaas_payment_id?: string | null;
    admin_email?: string | null;
    observacao?: string | null;
    created_at?: string | null;
  }>;
}

export type TipoCobrancaReuniaoConvite = 'implantacao' | 'avulsa' | 'consultoria';

/** Cobrança única do convite. Avulsa = quantidade × preço unitário. Não entra no mensal. */
export function montarCobrancaReuniaoConvite(input: {
  tipo: 'nenhuma' | TipoCobrancaReuniaoConvite;
  quantidadeAvulsa: number;
  precoImplantacao: number;
  reunioesPorImplantacao: number;
  precoAvulsa: number;
}): {
  cobranca_reuniao_tipo: TipoCobrancaReuniaoConvite | null;
  reunioes_contratadas: number;
  valor_reuniao: number;
  consultoria_horas_mes: number;
} {
  const dinheiro = (value: number) => Math.round((Number(value) || 0) * 100) / 100;
  if (input.tipo === 'implantacao') {
    const reunioes = Math.max(1, Math.floor(Number(input.reunioesPorImplantacao) || 0));
    return {
      cobranca_reuniao_tipo: 'implantacao',
      reunioes_contratadas: reunioes,
      valor_reuniao: dinheiro(input.precoImplantacao),
      consultoria_horas_mes: 0,
    };
  }
  if (input.tipo === 'avulsa') {
    const quantidade = Math.max(1, Math.floor(Number(input.quantidadeAvulsa) || 0));
    const unitario = dinheiro(input.precoAvulsa);
    return {
      cobranca_reuniao_tipo: 'avulsa',
      reunioes_contratadas: quantidade,
      valor_reuniao: dinheiro(quantidade * unitario),
      consultoria_horas_mes: 0,
    };
  }
  if (input.tipo === 'consultoria') {
    return {
      cobranca_reuniao_tipo: 'consultoria',
      reunioes_contratadas: 0,
      valor_reuniao: dinheiro(PRECO_CONSULTORIA),
      consultoria_horas_mes: HORAS_CONSULTORIA_MES,
    };
  }
  return { cobranca_reuniao_tipo: null, reunioes_contratadas: 0, valor_reuniao: 0, consultoria_horas_mes: 0 };
}

export function precosImplantacaoDeSettings(settings?: {
  preco_implantacao?: unknown;
  reunioes_por_implantacao?: unknown;
  preco_reuniao_avulsa?: unknown;
} | null) {
  const implantacao = Number(settings?.preco_implantacao);
  const qtd = Number(settings?.reunioes_por_implantacao);
  const avulsa = Number(settings?.preco_reuniao_avulsa);
  return {
    precoImplantacao: implantacao > 0 ? implantacao : PRECO_IMPLANTACAO_DEFAULT,
    reunioesPorImplantacao: qtd > 0 ? Math.floor(qtd) : REUNIOES_POR_IMPLANTACAO_DEFAULT,
    precoAvulsa: avulsa > 0 ? avulsa : PRECO_REUNIAO_AVULSA_DEFAULT,
  };
}
