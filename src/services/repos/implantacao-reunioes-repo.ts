import {
  PRECO_IMPLANTACAO_DEFAULT,
  PRECO_REUNIAO_AVULSA_DEFAULT,
  REUNIOES_POR_IMPLANTACAO_DEFAULT,
  type MotivoCreditoReuniao,
} from '@/src/constants/implantacao-reunioes';
import { supabase } from '@/src/lib/supabase';
import type { ClienteAzoupRow } from '@/src/types/azoup';
import {
  baixarCreditoReuniaoViaFunction,
  confirmarPagamentoReuniaoViaFunction,
  criarCobrancaImplantacaoViaFunction,
  criarCobrancaReuniaoAvulsaViaFunction,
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
