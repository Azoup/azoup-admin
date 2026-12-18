import { supabase } from '@/src/lib/supabase';
import type {
  AdminPreCadastroRow,
  InserirPreCadastroInput,
  ModuloCobrancaAvulso,
  PreCadastroStatus,
} from '@/src/types/azoup';
import { isModeloAvulso, normalizeModuloAvulso } from '@/src/utils/pre-cadastro-quote';

function textoOuNulo(value: string | null | undefined): string | null {
  const t = `${value ?? ''}`.trim();
  return t ? t : null;
}

function intNaoNegativo(value: unknown, fallback = 0): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function money(value: unknown, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n * 100) / 100;
}

function novoToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function montarLinha(input: InserirPreCadastroInput): Record<string, unknown> {
  const email = `${input.email ?? ''}`.trim().toLowerCase();
  if (!email || !email.includes('@')) throw new Error('Informe um e-mail válido para o primeiro login.');

  const avulso = isModeloAvulso(input.modelo_cobranca ?? 'avulso') || input.modelo_cobranca == null;
  const status: PreCadastroStatus = input.status ?? 'link_gerado';

  const base = {
    token: novoToken(),
    status,
    valor_mensal_calculado: money(input.valor_mensal_calculado),
    valor_mensal_override: input.valor_mensal_override == null ? null : money(input.valor_mensal_override),
    valor_anual_calculado: money(input.valor_anual_calculado),
    valor_anual_override: input.valor_anual_override == null ? null : money(input.valor_anual_override),
    desconto_anual_percent_usado: money(input.desconto_anual_percent_usado),
    nome_dono: textoOuNulo(input.nome_dono),
    cpf: textoOuNulo(input.cpf),
    email,
    telefone: textoOuNulo(input.telefone),
    cep: textoOuNulo(input.cep),
    rua: textoOuNulo(input.rua),
    numero: textoOuNulo(input.numero),
    bairro: textoOuNulo(input.bairro),
    cidade: textoOuNulo(input.cidade),
    estado: textoOuNulo(input.estado),
    pais_codigo: textoOuNulo(input.pais_codigo) ?? '1058',
    cnpj: textoOuNulo(input.cnpj),
    razao_social: textoOuNulo(input.razao_social),
    nome_fantasia: textoOuNulo(input.nome_fantasia),
    ie: textoOuNulo(input.ie),
    cep_empresa: textoOuNulo(input.cep_empresa),
    rua_empresa: textoOuNulo(input.rua_empresa),
    numero_empresa: textoOuNulo(input.numero_empresa),
    bairro_empresa: textoOuNulo(input.bairro_empresa),
    cidade_empresa: textoOuNulo(input.cidade_empresa),
    estado_empresa: textoOuNulo(input.estado_empresa),
    regime_tributario: textoOuNulo(input.regime_tributario),
    apuracao_pis_cofins: textoOuNulo(input.apuracao_pis_cofins),
    criado_por_admin: textoOuNulo(input.criado_por_admin),
    somente_anual: input.somente_anual === true,
  };

  if (avulso && `${input.modelo_cobranca ?? 'avulso'}`.toLowerCase() !== 'legado') {
    const modulo = normalizeModuloAvulso(input.modulo_cobranca) as ModuloCobrancaAvulso | null;
    if (!modulo) throw new Error('Selecione o módulo (Confec, PDV ou ambos).');
    const usuarios = intNaoNegativo(input.usuarios_contratados, 0);
    if (usuarios < 1) throw new Error('Informe ao menos 1 usuário contratado.');

    return {
      ...base,
      modelo_cobranca: 'avulso',
      modulo_cobranca: modulo,
      usuarios_contratados: usuarios,
      plano_id: input.plano_id == null || !Number.isFinite(Number(input.plano_id)) ? null : Number(input.plano_id),
      usuarios_adicionais: 0,
      empresas_adicionais: intNaoNegativo(input.empresas_adicionais),
      pdv_assentos: 0,
      ecommerce_lojas: intNaoNegativo(input.ecommerce_lojas),
      conciliacao_contas: intNaoNegativo(input.conciliacao_contas),
      tef_maquininhas: modulo === 'confec' ? 0 : intNaoNegativo(input.tef_maquininhas),
    };
  }

  const planoId = Number(input.plano_id);
  if (!Number.isFinite(planoId)) throw new Error('Selecione um plano Confec.');

  return {
    ...base,
    modelo_cobranca: 'legado',
    modulo_cobranca: null,
    usuarios_contratados: null,
    plano_id: planoId,
    usuarios_adicionais: intNaoNegativo(input.usuarios_adicionais),
    empresas_adicionais: intNaoNegativo(input.empresas_adicionais),
    pdv_assentos: intNaoNegativo(input.pdv_assentos),
    ecommerce_lojas: intNaoNegativo(input.ecommerce_lojas),
    conciliacao_contas: intNaoNegativo(input.conciliacao_contas),
  };
}

async function resolverPlanoAvulsoId(): Promise<number | null> {
  const { data, error } = await supabase
    .from('planos_assinatura')
    .select('id')
    .eq('nome', 'Avulso')
    .eq('exibir_para_clientes', false)
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  const id = Number((data as { id?: number }).id);
  return Number.isFinite(id) ? id : null;
}

export type LinkPagamentoExtra = {
  id: string;
  pre_cadastro_id: string;
  tipo: 'implantacao' | 'avulsa' | 'consultoria' | string;
  quantidade: number;
  valor: number;
  consultoria_horas_mes?: number | null;
  itens?: Array<{ tipo?: string | null; quantidade?: number | null; valor?: number | null; horas?: number | null }> | null;
  invoice_url?: string | null;
  bank_slip_url?: string | null;
  status?: string | null;
  criado_em?: string | null;
};

export async function listarLinksPagamentoExtra(): Promise<LinkPagamentoExtra[]> {
  const { data, error } = await supabase
    .from('admin_links_pagamento')
    .select('id,pre_cadastro_id,tipo,quantidade,valor,consultoria_horas_mes,itens,invoice_url,bank_slip_url,status,criado_em')
    .order('criado_em', { ascending: false })
    .limit(300);
  if (error) {
    if (/admin_links_pagamento|schema cache|does not exist/i.test(error.message)) return [];
    throw new Error(error.message);
  }
  return (data ?? []) as LinkPagamentoExtra[];
}

export async function listarPreCadastros(limit = 50): Promise<AdminPreCadastroRow[]> {
  const { data, error } = await supabase
    .from('admin_pre_cadastros')
    .select('*')
    .order('criado_em', { ascending: false })
    .limit(Math.max(1, Math.min(200, limit)));
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminPreCadastroRow[];
}

export async function obterPreCadastroPorId(id: string): Promise<AdminPreCadastroRow | null> {
  const { data, error } = await supabase.from('admin_pre_cadastros').select('*').eq('id', id).maybeSingle();
  if (error && error.code !== 'PGRST116') throw new Error(error.message);
  return (data as AdminPreCadastroRow) ?? null;
}

export async function inserirPreCadastro(input: InserirPreCadastroInput): Promise<AdminPreCadastroRow> {
  const row = montarLinha(input);
  let { data, error } = await supabase.from('admin_pre_cadastros').insert(row as never).select('*').single();

  // Schema antigo ainda exige plano_id: aponta para o plano interno Avulso.
  if (
    error &&
    row.modelo_cobranca === 'avulso' &&
    (row.plano_id == null || row.plano_id === undefined) &&
    /plano_id|null value|not-null|23502/i.test(error.message)
  ) {
    const planoAvulso = await resolverPlanoAvulsoId();
    if (!planoAvulso) {
      throw new Error(
        'Coluna plano_id ainda é obrigatória. Rode supabase/sql/migration_asaas_cobranca_avulsa.sql no Supabase (ou cadastre o plano interno Avulso).',
      );
    }
    ({ data, error } = await supabase
      .from('admin_pre_cadastros')
      .insert({ ...row, plano_id: planoAvulso } as never)
      .select('*')
      .single());
  }

  if (error) {
    if (/somente_anual/i.test(error.message)) {
      throw new Error('Rode supabase/sql/migration_pre_cadastro_somente_anual.sql no Supabase antes de desativar a opção mensal.');
    }
    if (/consultoria_horas_mes|cobranca_reuniao_tipo|reunioes_contratadas|valor_reuniao/i.test(error.message)) {
      throw new Error(
        'Rode supabase/sql/migration_pre_cadastro_reuniao.sql e migration_pre_cadastro_consultoria.sql no Supabase antes de gravar implantação, reunião ou consultoria.',
      );
    }
    if (/tef_maquininhas/i.test(error.message)) {
      throw new Error('Rode supabase/sql/migration_pre_cadastro_tef.sql no Supabase antes de gravar maquininhas TEF.');
    }
    if (/modelo_cobranca|modulo_cobranca|usuarios_contratados/i.test(error.message)) {
      throw new Error('Rode supabase/sql/migration_asaas_cobranca_avulsa.sql no Supabase antes de gerar convite avulso.');
    }
    throw new Error(error.message);
  }
  return data as AdminPreCadastroRow;
}

/** Atualiza o convite sem trocar o token. Só enquanto o cliente não abriu o link e não pagou. */
export async function atualizarPreCadastro(id: string, input: InserirPreCadastroInput): Promise<AdminPreCadastroRow> {
  const conviteId = `${id ?? ''}`.trim();
  if (!conviteId) throw new Error('Convite inválido.');

  const { data: atual, error: buscaErro } = await supabase
    .from('admin_pre_cadastros')
    .select('id,status')
    .eq('id', conviteId)
    .maybeSingle();
  if (buscaErro) throw new Error(buscaErro.message);
  if (!atual) throw new Error('Convite não encontrado.');
  const status = `${(atual as { status?: string | null }).status ?? ''}`.trim();
  if (!convitePodeEditar(status)) {
    throw new Error('Este convite não pode ser editado. O cliente já abriu o link ou o pagamento foi feito.');
  }

  const row = montarLinha(input);
  delete row.token;
  delete row.status;
  delete row.criado_por_admin;
  // O formulário não edita estes campos.
  delete row.ie;
  delete row.regime_tributario;
  delete row.apuracao_pis_cofins;
  // plano_id é obrigatório no banco. O convite avulso chega com null; manter o plano já gravado.
  if (row.plano_id == null) delete row.plano_id;

  const { data, error } = await supabase
    .from('admin_pre_cadastros')
    .update({ ...row, atualizado_em: new Date().toISOString() } as never)
    .eq('id', conviteId)
    .in('status', ['rascunho', 'link_gerado'])
    .select('*')
    .maybeSingle();
  if (error) {
    if (/somente_anual/i.test(error.message)) {
      throw new Error('Rode supabase/sql/migration_pre_cadastro_somente_anual.sql no Supabase antes de desativar a opção mensal.');
    }
    if (/tef_maquininhas/i.test(error.message)) {
      throw new Error('Rode supabase/sql/migration_pre_cadastro_tef.sql no Supabase antes de gravar maquininhas TEF.');
    }
    throw new Error(error.message);
  }
  if (!data) {
    throw new Error('Este convite não pode ser editado. O cliente já abriu o link ou o pagamento foi feito.');
  }
  return data as AdminPreCadastroRow;
}

const STATUS_CONVITE_EXCLUIVEL = new Set([
  'rascunho',
  'link_gerado',
  'preenchendo',
  'aguardando_pagamento',
  'cancelado',
  'expirado',
]);

/** O cliente ainda não abriu o link e o convite não foi pago. */
const STATUS_CONVITE_EDITAVEL = new Set(['rascunho', 'link_gerado']);

export function convitePodeEditar(status: string | null | undefined): boolean {
  return STATUS_CONVITE_EDITAVEL.has(`${status ?? ''}`.trim());
}

/** Grava a cobrança única de implantação ou de reuniões avulsas. Não altera o mensal. */
export async function definirCobrancaReuniaoPreCadastro(params: {
  id: string;
  cobranca_reuniao_tipo: 'implantacao' | 'avulsa' | 'consultoria' | null;
  reunioes_contratadas: number;
  valor_reuniao: number;
  consultoria_horas_mes: number;
}): Promise<AdminPreCadastroRow> {
  const conviteId = `${params.id ?? ''}`.trim();
  if (!conviteId) throw new Error('Convite inválido.');

  const { data: atual, error: buscaErro } = await supabase
    .from('admin_pre_cadastros')
    .select('id,status')
    .eq('id', conviteId)
    .maybeSingle();
  if (buscaErro) throw new Error(buscaErro.message);
  if (!atual) throw new Error('Convite não encontrado.');
  if (`${(atual as { status?: string | null }).status ?? ''}` === 'pago') {
    throw new Error('Convite já pago. A cobrança de reuniões não pode mais ser alterada.');
  }

  const patch = {
    cobranca_reuniao_tipo: params.cobranca_reuniao_tipo,
    reunioes_contratadas: intNaoNegativo(params.reunioes_contratadas),
    valor_reuniao: money(params.valor_reuniao),
    consultoria_horas_mes: intNaoNegativo(params.consultoria_horas_mes),
  };
  const { data, error } = await supabase
    .from('admin_pre_cadastros')
    .update(patch as never)
    .eq('id', conviteId)
    .neq('status', 'pago')
    .select('*')
    .maybeSingle();
  if (error) {
    if (/consultoria_horas_mes|cobranca_reuniao_tipo|reunioes_contratadas|valor_reuniao/i.test(error.message)) {
      throw new Error(
        'Rode supabase/sql/migration_pre_cadastro_reuniao.sql e migration_pre_cadastro_consultoria.sql no Supabase antes de gravar implantação, reunião ou consultoria.',
      );
    }
    throw new Error(error.message);
  }
  if (!data) throw new Error('Não foi possível gravar a cobrança de reuniões.');
  return data as AdminPreCadastroRow;
}

/** Apaga o convite que ainda não foi pago. O link deixa de funcionar. */
export async function excluirPreCadastro(id: string): Promise<void> {
  const conviteId = `${id ?? ''}`.trim();
  if (!conviteId) throw new Error('Convite inválido.');

  const { data: atual, error: buscaErro } = await supabase
    .from('admin_pre_cadastros')
    .select('id,status,email')
    .eq('id', conviteId)
    .maybeSingle();
  if (buscaErro) throw new Error(buscaErro.message);
  if (!atual) throw new Error('Convite não encontrado.');

  const status = `${(atual as { status?: string | null }).status ?? ''}`.trim();
  if (!STATUS_CONVITE_EXCLUIVEL.has(status)) {
    throw new Error('Convite já pago não pode ser excluído.');
  }

  const { data, error } = await supabase
    .from('admin_pre_cadastros')
    .delete()
    .eq('id', conviteId)
    .neq('status', 'pago')
    .select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) {
    throw new Error('Não foi possível excluir o convite. Confira se você tem permissão de owner ou manager.');
  }
}

export async function cancelarPreCadastro(id: string): Promise<AdminPreCadastroRow> {
  const { data, error } = await supabase
    .from('admin_pre_cadastros')
    .update({ status: 'cancelado' } as never)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as AdminPreCadastroRow;
}

export function rotuloStatusPreCadastro(status: string | null | undefined): string {
  switch (`${status ?? ''}`.trim()) {
    case 'rascunho':
      return 'Rascunho';
    case 'link_gerado':
      return 'Link gerado';
    case 'preenchendo':
      return 'Cliente preenchendo';
    case 'aguardando_pagamento':
      return 'Aguardando pagamento';
    case 'pago':
      return 'Pago';
    case 'cancelado':
      return 'Cancelado';
    case 'expirado':
      return 'Expirado';
    default:
      return status || '—';
  }
}
