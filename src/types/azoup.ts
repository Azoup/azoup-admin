/**
 * Tipos alinhados ao mapa `AZOUP_TABELAS_IA.md`.
 * Ajuste nomes de colunas aqui se o schema SQL real do Azoup usar variantes
 * (ex.: snake_case diferente); os repositórios centralizam os selects.
 */

export type AdminPapel = 'owner' | 'manager' | 'viewer';

export interface AdminUserRow {
  id: string;
  user_id?: string;
  email?: string | null;
  nome?: string | null;
  papel?: AdminPapel;
  role?: AdminPapel;
  ativo?: boolean;
  active?: boolean;
  /** Telas do painel ADM liberadas para o login (vazio = padrão do role). */
  telas_acesso?: string[] | null;
  created_at?: string;
}

/** Cadastro principal de tenants — alinhado ao `CREATE TABLE clientes_azoup` do Azoup. */
export interface ClienteAzoupRow {
  id: string;
  created_at?: string | null;
  nome?: string | null;
  email?: string | null;
  telefone?: string | null;
  cep?: string | null;
  rua?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade_id?: number | null;
  estado?: string | null;
  cpf?: string | null;
  qtde_user?: number | null;
  pais_codigo?: string | null;
  credito_plano?: number | null;
  credito_extra?: number | null;
  credito_ia_mes_ref?: string | null;
  stripe_customer_id?: string | null;
  /** `asaas` | `stripe` — definido no link de cadastro. */
  provedor_pagamento?: string | null;
  asaas_customer_id?: string | null;
  /** Elegível a Acompanhamento / Pendências / Agendamentos. */
  tem_reuniao?: boolean | null;
  /** Legado: não consome reunioes_saldo. */
  reunioes_ilimitadas?: boolean | null;
  reunioes_saldo?: number | null;
  implantacao_contratada?: boolean | null;
  implantacao_asaas_payment_id?: string | null;
  reuniao_avulsa_asaas_payment_id?: string | null;
  /** Total de reuniões avulsas pagas. Não é o saldo restante. */
  reunioes_avulsas_contratadas?: number | null;
  consultoria_contratada?: boolean | null;
  /** Horas somadas dos pacotes pagos. Cada pacote soma 24. */
  consultoria_horas_mes?: number | null;
  consultoria_contratos?: number | null;
  consultoria_asaas_payment_id?: string | null;
  aceitou_termos?: boolean | null;
  aceitou_termos_em?: string | null;
  empresas_extra?: number | null;
  usuarios_extra?: number | null;
  /** Compat com telas/legado */
  razao_social?: string | null;
  nome_fantasia?: string | null;
  celular?: string | null;
  documento?: string | null;
  /** Nome da empresa cadastrada em `empresas` (matriz, ou a primeira). */
  empresa_matriz_nome?: string | null;
  updated_at?: string | null;
  [key: string]: unknown;
}

export interface PlanoAssinaturaRow {
  id: string | number;
  nome?: string | null;
  slug?: string | null;
  descricao?: string | null;
  stripe_product_id?: string | null;
  /** Preço mensal base no Stripe (schema Azoup). */
  stripe_price_id_base?: string | null;
  /** Alias legado em alguns ambientes. */
  stripe_price_id?: string | null;
  valor_mensal_centavos?: number | null;
  /** Schema Azoup (`setup_plans.sql`). */
  usuarios_inclusos?: number | null;
  empresas_incluidas?: number | null;
  armazenamento_gb?: number | null;
  credito_ia_mensal?: number | null;
  limite_usuarios?: number | null;
  limite_empresas?: number | null;
  limite_armazenamento_gb?: number | null;
  limite_tokens_ia_mes?: number | null;
  /** Schema Azoup (`setup_plans.sql`). */
  preco_base?: number | string | null;
  preco_usuario_adicional?: number | string | null;
  preco_cnpj_adicional?: number | string | null;
  limite_nfe_mensal?: number | null;
  limite_empresas_enterprise?: number | null;
  tem_upgrades?: boolean | null;
  is_enterprise?: boolean | null;
  ativo?: boolean | null;
  exibir_para_clientes?: boolean | null;
  requer_cliente_logado?: boolean | null;
  stripe_price_id_usuario_adicional?: string | null;
  stripe_price_id_empresa_adicional?: string | null;
  criado_em?: string | null;
  atualizado_em?: string | null;
  metadata?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export type CriarPlanoAdminInput = {
  nome: string;
  descricao?: string | null;
  preco_base_reais: number;
  usuarios_inclusos: number;
  empresas_incluidas?: number;
  armazenamento_gb: number;
  limite_nfe_mensal?: number | null;
  limite_empresas_enterprise?: number | null;
  credito_ia_mensal?: number;
  preco_usuario_adicional?: number;
  preco_cnpj_adicional?: number;
  tem_upgrades?: boolean;
  is_enterprise?: boolean;
  exibir_para_clientes?: boolean;
  requer_cliente_logado?: boolean;
};

export type AssinaturaStatus =
  | 'ativa'
  | 'trial'
  | 'past_due'
  | 'cancelada'
  | 'incompleta'
  | string;

export interface AssinaturaClienteRow {
  /** `serial` no Postgres — pode vir como number. */
  id: number | string;
  cliente_id: string;
  plano_id?: number | string | null;
  status?: AssinaturaStatus | null;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  data_inicio?: string | null;
  data_fim?: string | null;
  trial_fim?: string | null;
  cancel_at_period_end?: boolean | null;
  /** Schema atual (`assinaturas_clientes`). */
  usuarios_adicionais?: number | null;
  empresas_adicionais?: number | null;
  credito_ia_limite_mensal?: number | null;
  credito_ia_saldo_plano?: number | null;
  credito_ia_extra?: number | null;
  credito_ia_mes_ref?: string | null;
  valor_mensal_atual?: number | null;
  data_ultima_cobranca?: string | null;
  data_proxima_cobranca?: string | null;
  criado_em?: string | null;
  atualizado_em?: string | null;
  stripe_status?: string | null;
  periodo_inicio?: string | null;
  periodo_fim?: string | null;
  trial_utilizado?: boolean | null;
  is_enterprise?: boolean | null;
  stripe_item_id_base?: string | null;
  stripe_item_id_usuario_adicional?: string | null;
  stripe_item_id_empresa_adicional?: string | null;
  /** `mensal` | `anual_parcelado` */
  ciclo_cobranca?: string | null;
  billing_type?: string | null;
  asaas_status?: string | null;
  asaas_subscription_id?: string | null;
  asaas_installment_id?: string | null;
  asaas_subscription_id_extras?: string | null;
  /** `legado` | `avulso` — cobrança nova sem plano nomeado. */
  modelo_cobranca?: 'legado' | 'avulso' | string | null;
  /** No avulso: `confec` | `pdv` | `ambos`. */
  modulo_cobranca?: 'confec' | 'pdv' | 'ambos' | string | null;
  /** Total de usuários pagos no avulso (não é usuário adicional de plano). */
  usuarios_contratados?: number | null;
  usuarios_piso_anual?: number | null;
  empresas_piso_anual?: number | null;
  ecommerce_piso_anual?: number | null;
  conciliacao_piso_anual?: number | null;
  modulo_piso_anual?: string | null;
  pdv_assentos_contratados?: number | null;
  ecommerce_lojas_contratadas?: number | null;
  conciliacao_contas_contratadas?: number | null;
  promocao_descricao?: string | null;
  promocao_meses_gratis?: number | null;
  promocao_cobranca_em?: string | null;
  promocao_total_ano?: number | null;
  promocao_parcelas?: number | null;
  promocao_cobranca_status?: string | null;
  /** Compat legado / nomes antigos */
  usuarios_extras?: number | null;
  empresas_extras?: number | null;
  valor_atual_centavos?: number | null;
  metadata?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export type HistoricoFaturaStatus = 'pago' | 'aberto' | 'falhou' | 'reembolsado' | string;

export interface HistoricoFaturaRow {
  id: string;
  cliente_id?: string | null;
  assinatura_id?: string | null;
  stripe_invoice_id?: string | null;
  asaas_payment_id?: string | null;
  provedor?: string | null;
  pdf_url?: string | null;
  valor_centavos?: number | null;
  moeda?: string | null;
  status?: HistoricoFaturaStatus | null;
  periodo_inicio?: string | null;
  periodo_fim?: string | null;
  data_vencimento?: string | null;
  data_pagamento?: string | null;
  tentativa_falha?: number | null;
  created_at?: string | null;
  [key: string]: unknown;
}

export interface AssinaturaCupomRow {
  id: string;
  cliente_id: string;
  admin_coupon_id?: string | null;
  code?: string | null;
  discount_type?: 'percent' | 'amount' | string | null;
  discount_value?: number | null;
  duration?: 'once' | 'repeating' | 'forever' | string | null;
  duration_in_months?: number | null;
  ciclos_aplicados?: number | null;
  ativo?: boolean | null;
  criado_em?: string | null;
  [key: string]: unknown;
}

export interface AssinaturaLimitesOverrideRow {
  id: string;
  cliente_id: string;
  /** Schema painel ADM (`migration_painel_adm_billing.sql`) */
  usuarios_limite_override?: number | null;
  empresas_limite_override?: number | null;
  armazenamento_gb_override?: number | null;
  credito_ia_override?: number | null;
  active?: boolean | null;
  updated_by_admin?: string | null;
  /** Legado / variantes */
  limite_usuarios?: number | null;
  limite_empresas?: number | null;
  limite_armazenamento_gb?: number | null;
  limite_tokens_ia_mes?: number | null;
  atualizado_em?: string | null;
  atualizado_por_admin_id?: string | null;
  motivo?: string | null;
  [key: string]: unknown;
}

export interface AdminBillingSettingsRow {
  id?: string | number;
  trial_dias_padrao?: number | null;
  trial_days_default?: number | null;
  desconto_plano_anual_percent?: number | null;
  /** `percent` | `amount`. amount abate desconto_plano_anual_reais do total dos 12 meses. */
  desconto_plano_anual_tipo?: 'percent' | 'amount' | string | null;
  desconto_plano_anual_reais?: number | null;
  preco_pdv_assento?: number | null;
  preco_ecommerce_loja?: number | null;
  preco_conciliacao_conta?: number | null;
  /** Cobrança avulsa (cliente novo). Defaults 99. Não altera preços legado. */
  preco_usuario_avulso?: number | null;
  preco_empresa_avulso?: number | null;
  preco_modulo_ambos?: number | null;
  preco_conciliacao_avulso?: number | null;
  preco_integracao_avulso?: number | null;
  preco_implantacao?: number | null;
  reunioes_por_implantacao?: number | null;
  preco_reuniao_avulsa?: number | null;
  promocao_ativa?: boolean | null;
  promocao_inicio?: string | null;
  promocao_fim?: string | null;
  promocao_nome?: string | null;
  promocao_desconto_tipo?: 'percent' | 'amount' | string | null;
  promocao_desconto_percent?: number | null;
  promocao_desconto_reais?: number | null;
  promocao_meses_ate_cobranca?: number | null;
  promocao_cobranca_mes?: number | null;
  promocao_cobranca_ano?: number | null;
  promocao_imagem_url?: string | null;
  stripe_webhook_secret_rotacao?: string | null;
  metadata?: Record<string, unknown> | null;
  updated_by_admin?: string | null;
  updated_at?: string | null;
  [key: string]: unknown;
}

export type PromocaoPlanosPayload = {
  promocao_ativa: boolean;
  promocao_inicio: string | null;
  promocao_fim: string | null;
  promocao_nome: string;
  promocao_desconto_tipo: 'percent' | 'amount';
  promocao_desconto_percent: number;
  promocao_desconto_reais: number;
  promocao_meses_ate_cobranca: number;
  promocao_cobranca_mes: number | null;
  promocao_cobranca_ano: number | null;
  promocao_imagem_url: string | null;
};

export interface AdminCouponRow {
  id: string;
  code: string;
  plan_id?: number | null;
  /** Todos os planos vinculados; plan_id = primeiro item. Vazio/nulo = qualquer plano. */
  aplicavel_planos_ids?: number[] | null;
  discount_type: 'percent' | 'amount';
  discount_value: number;
  duration: 'once' | 'repeating' | 'forever' | string;
  duration_in_months?: number | null;
  redeem_by?: string | null;
  max_redemptions?: number | null;
  stripe_coupon_id?: string | null;
  stripe_promotion_code_id?: string | null;
  /** true = só plano anual (desconto único no total de 12 meses). false = só mensalidade. */
  cupom_anual?: boolean | null;
  active: boolean;
  created_by_admin?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export type InserirCupomAdminInput = {
  codigo: string;
  percent_off?: number | null;
  amount_off_centavos?: number | null;
  amount_off_reais?: number | null;
  duration: 'once' | 'repeating' | 'forever';
  duration_in_months?: number;
  max_redemptions?: number | null;
  redeem_by?: string | null;
  aplicavel_planos_ids?: number[];
  stripe_coupon_id?: string | null;
  stripe_promotion_code_id?: string | null;
  cupom_anual?: boolean | null;
  created_by_admin?: string | null;
};

export type PreCadastroStatus =
  | 'rascunho'
  | 'link_gerado'
  | 'preenchendo'
  | 'aguardando_pagamento'
  | 'pago'
  | 'cancelado'
  | 'expirado';

export type ModuloCobrancaAvulso = 'confec' | 'pdv' | 'ambos';
export type ModeloCobrancaPreCadastro = 'legado' | 'avulso';

export interface AdminPreCadastroRow {
  id: string;
  token: string;
  status: PreCadastroStatus | string;
  /** Null no convite avulso. */
  plano_id?: number | null;
  modelo_cobranca?: ModeloCobrancaPreCadastro | string | null;
  modulo_cobranca?: ModuloCobrancaAvulso | string | null;
  /** Total de usuários no avulso (mín. 1). */
  usuarios_contratados?: number | null;
  usuarios_adicionais: number;
  empresas_adicionais: number;
  pdv_assentos: number;
  ecommerce_lojas: number;
  conciliacao_contas: number;
  /** Maquininhas TEF contratadas no convite. R$ 99 cada, na mesma fatura. */
  tef_maquininhas?: number | null;
  /** true = checkout do convite só oferece o plano anual. */
  somente_anual?: boolean | null;
  /** null, implantacao, avulsa ou consultoria. Cobrança única, fora do mensal. */
  cobranca_reuniao_tipo?: 'implantacao' | 'avulsa' | 'consultoria' | string | null;
  /** Créditos da cobrança única. Implantação = pacote. Avulsa = quantidade. Consultoria = 0. */
  reunioes_contratadas?: number | null;
  /** Valor único já calculado. Avulsa = quantidade × preço unitário. Consultoria = 4320, sem parcela. */
  valor_reuniao?: number | null;
  /** Horas de consultoria por mês deste pagamento único. 0 quando não é consultoria. */
  consultoria_horas_mes?: number | null;
  valor_mensal_calculado: number;
  valor_mensal_override?: number | null;
  valor_anual_calculado: number;
  valor_anual_override?: number | null;
  desconto_anual_percent_usado: number;
  nome_dono?: string | null;
  cpf?: string | null;
  email: string;
  telefone?: string | null;
  cep?: string | null;
  rua?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  pais_codigo?: string | null;
  cnpj?: string | null;
  razao_social?: string | null;
  nome_fantasia?: string | null;
  ie?: string | null;
  cep_empresa?: string | null;
  rua_empresa?: string | null;
  numero_empresa?: string | null;
  bairro_empresa?: string | null;
  cidade_empresa?: string | null;
  estado_empresa?: string | null;
  regime_tributario?: string | null;
  apuracao_pis_cofins?: string | null;
  cliente_id?: string | null;
  empresa_id?: string | null;
  assinatura_id?: number | null;
  /** Ciclo vigente quando o convite já é cliente oficial. Espelhado da assinatura. */
  ciclo_cobranca?: string | null;
  criado_por_admin?: string | null;
  expira_em?: string | null;
  criado_em?: string | null;
  atualizado_em?: string | null;
}

export type InserirPreCadastroInput = {
  /** Obrigatório no legado; null/omitido no avulso. */
  plano_id?: number | null;
  modelo_cobranca?: ModeloCobrancaPreCadastro | null;
  modulo_cobranca?: ModuloCobrancaAvulso | null;
  usuarios_contratados?: number | null;
  usuarios_adicionais?: number;
  empresas_adicionais?: number;
  pdv_assentos?: number;
  ecommerce_lojas?: number;
  conciliacao_contas?: number;
  tef_maquininhas?: number;
  somente_anual?: boolean | null;
  cobranca_reuniao_tipo?: 'implantacao' | 'avulsa' | 'consultoria' | null;
  reunioes_contratadas?: number | null;
  valor_reuniao?: number | null;
  consultoria_horas_mes?: number | null;
  valor_mensal_calculado: number;
  valor_mensal_override?: number | null;
  valor_anual_calculado: number;
  valor_anual_override?: number | null;
  desconto_anual_percent_usado: number;
  nome_dono?: string | null;
  cpf?: string | null;
  email: string;
  telefone?: string | null;
  cep?: string | null;
  rua?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  pais_codigo?: string | null;
  cnpj?: string | null;
  razao_social?: string | null;
  nome_fantasia?: string | null;
  ie?: string | null;
  cep_empresa?: string | null;
  rua_empresa?: string | null;
  numero_empresa?: string | null;
  bairro_empresa?: string | null;
  cidade_empresa?: string | null;
  estado_empresa?: string | null;
  regime_tributario?: string | null;
  apuracao_pis_cofins?: string | null;
  criado_por_admin?: string | null;
  status?: PreCadastroStatus;
};

export interface CfopPadraoRow {
  codigo: string;
  descricao: string;
  ativo: boolean;
  updated_by_admin?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface AdminClienteConversaRow {
  id: string;
  cliente_id: string;
  data_conversa: string;
  /** Horário em que a conversa ocorreu (HH:MM ou HH:MM:SS). */
  hora_conversa?: string | null;
  descricao: string;
  admin_email?: string | null;
  created_at?: string | null;
}

export interface AdminClienteMensagemDiariaRow {
  cliente_id: string;
  data_marcacao: string;
  admin_email?: string | null;
  updated_at?: string | null;
}

export interface AdminAcompanhamentoObservacaoRow {
  id: string;
  cliente_id: string;
  observacao: string;
  admin_email?: string | null;
  created_at?: string | null;
}

export interface AdminAcompanhamentoKanbanRow {
  cliente_id: string;
  coluna: string;
  ordem?: number | null;
  admin_email?: string | null;
  updated_at?: string | null;
  ultima_reuniao?: string | null;
  proxima_reuniao?: string | null;
  pendencias_abertas?: number | null;
  ultima_dificuldade?: string | null;
  proxima_acao?: string | null;
  aguardando_retorno?: boolean | null;
  motivo_cancelamento?: string | null;
}

export interface AdminClienteCongelamentoRow {
  cliente_id: string;
  congelado: boolean;
  data_retorno?: string | null;
  observacao?: string | null;
  admin_email?: string | null;
  congelado_em?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
}

export interface AdminClienteCongelamentoHistoricoRow {
  id: string;
  cliente_id: string;
  congelado_em: string;
  descongelado_em: string;
  data_retorno?: string | null;
  observacao?: string | null;
  admin_email_congelou?: string | null;
  admin_email_descongelou?: string | null;
  created_at?: string | null;
}

export interface AdminAuditLogRow {
  id: string;
  admin_email?: string | null;
  target_type?: string | null;
  target_id?: string | null;
  admin_user_id?: string | null;
  admin_id?: string | null;
  user_id?: string | null;
  created_by?: string | null;
  created_by_admin_id?: string | null;
  acao?: string | null;
  entidade?: string | null;
  entidade_id?: string | null;
  valores_anteriores?: Record<string, unknown> | null;
  valores_novos?: Record<string, unknown> | null;
  ip?: string | null;
  user_agent?: string | null;
  created_at?: string | null;
  /** Compat: alguns schemas podem usar nomes em inglês */
  action?: string | null;
  entity_type?: string | null;
  entity_id?: string | null;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  details?: Record<string, unknown> | null;
  payload?: Record<string, unknown> | null;
  dados?: Record<string, unknown> | null;
}

export interface ClienteMarketingUtmRow {
  id: string;
  cliente_id: string;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
  capturado_em?: string | null;
  atualizado_em?: string | null;
  clientes_azoup?: Pick<ClienteAzoupRow, 'nome' | 'email'> | null;
}

export interface SuporteVideoRow {
  id: string;
  titulo: string;
  youtube_url: string;
  categoria: string;
  ordem?: number | null;
  ativo?: boolean | null;
  created_by_admin?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export type CriarSuporteVideoInput = {
  titulo: string;
  youtube_url: string;
  categoria: string;
  created_by_admin?: string | null;
};

export interface Metodo360ChecklistItemRow {
  id: string;
  missao_numero: number;
  nome: string;
  tela_referencia?: string | null;
  suporte_video_id?: string | null;
  criterio_verificacao?: string | null;
  ordem: number;
  ativo?: boolean | null;
  created_at?: string | null;
  updated_at?: string | null;
  suporte_videos?: Pick<SuporteVideoRow, 'id' | 'titulo' | 'youtube_url' | 'categoria' | 'ativo'> | null;
}

export type CriarMetodo360ChecklistItemInput = {
  missao_numero: number;
  nome: string;
  tela_referencia?: string | null;
  suporte_video_id?: string | null;
  criterio_verificacao?: string | null;
  ordem?: number;
  ativo?: boolean;
};

export type AtualizarMetodo360ChecklistItemInput = Partial<
  Omit<CriarMetodo360ChecklistItemInput, 'missao_numero'>
> & {
  missao_numero?: number;
};

export interface CreditoIaGastoAgg {
  cliente_id: string;
  total_tokens?: number | null;
  total_requisicoes?: number | null;
}

/** Visão agregada para telas administrativas. */
export type ClienteMetricasUso = {
  empresas_cadastradas: number | null;
  produtos_cadastrados: number | null;
  vendas: number | null;
  ordens_producao: number | null;
  /** NF-e geradas (número atribuído, não canceladas). */
  notas_fiscais_emitidas: number | null;
  /** Último login em auth.users dos usuários do tenant; senão última atividade em venda/produto/OP. */
  ultimo_acesso: string | null;
  ultimo_acesso_fonte?: 'auth' | 'atividade' | null;
};

export interface EmpresaAzoupRow {
  id: string;
  cliente_id: string;
  razao_social: string;
  nome_fantasia?: string | null;
  cnpj?: string | null;
  empresa_matriz?: boolean | null;
  ativo?: boolean | null;
  created_at?: string | null;
}

export interface ClienteAzoupAdminView extends ClienteAzoupRow {
  plano?: PlanoAssinaturaRow | null;
  assinatura?: AssinaturaClienteRow | null;
  limites_override?: AssinaturaLimitesOverrideRow | null;
  historico_faturas?: HistoricoFaturaRow[];
  /** Cupom Asaas ativo mais recente (`assinatura_cupons`). */
  cupom?: AssinaturaCupomRow | null;
  dias_como_assinante?: number;
  meses_em_aberto?: string[];
  cobrancas_falhas?: number;
  metricas_uso?: ClienteMetricasUso | null;
  /** Razão social / nome fantasia da empresa matriz (`empresas.empresa_matriz = true`). */
  empresa_matriz_nome?: string | null;
  empresa_matriz_cnpj?: string | null;
  /** Mensagem/contato marcado como enviado hoje (reset automático a cada dia). */
  mensagem_enviada_hoje?: boolean;
  /** Congelamento de acompanhamento + data para chamar de novo. */
  congelamento?: AdminClienteCongelamentoRow | null;
  congelamento_historico?: AdminClienteCongelamentoHistoricoRow[];
}
