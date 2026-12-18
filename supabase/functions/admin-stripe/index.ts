import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import Stripe from 'https://esm.sh/stripe@14.21.0?target=deno';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const ADMIN_SCREEN_KEYS = [
  'dashboard',
  'clients',
  'conversas',
  'billing',
  'audit',
  'admins',
  'marketing',
  'config_suporte',
  'metodo360',
  'cfop',
  'acompanhamento',
  'pendencias',
  'agendamentos',
  'kanban_confec',
  'notas_atualizacao',
  'excluir',
] as const;

function normalizarTelasAcesso(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((t) => `${t}`.trim())
    .filter((t) => (ADMIN_SCREEN_KEYS as readonly string[]).includes(t));
}

type AuthApiErrorLike = { message?: string; status?: number; code?: string };

function isAuthEmailAlreadyExists(err: AuthApiErrorLike | null | undefined): boolean {
  if (!err) return false;
  const msg = `${err.message ?? ''}`.toLowerCase();
  if (
    msg.includes('already') ||
    msg.includes('registered') ||
    msg.includes('exists') ||
    msg.includes('cadastrad') ||
    msg.includes('existe')
  ) {
    return true;
  }
  if (err.status === 422) return true;
  if (`${err.code ?? ''}`.toLowerCase() === 'email_exists') return true;
  return false;
}

async function criarAuthUserParaAdminLogin(
  supabaseAdmin: ReturnType<typeof createClient>,
  email: string,
  password: string,
): Promise<string> {
  const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (!createErr && created?.user?.id) {
    return created.user.id;
  }

  if (isAuthEmailAlreadyExists(createErr)) {
    throw new Error('Já existe um login com este e-mail. Edite o usuário na lista ou use outro e-mail.');
  }

  throw createErr ?? new Error('Falha ao criar usuário no Auth');
}

const NF_CHUNK = 80;

async function contarNotasFiscaisGeradasDoCliente(
  supabaseAdmin: ReturnType<typeof createClient>,
  clienteId: string,
): Promise<number> {
  const ids = new Set<string>();

  const { data: direto, error: errDireto } = await supabaseAdmin
    .from('nota_fiscal')
    .select('id')
    .eq('cliente_id_tenant', clienteId)
    .not('numero', 'is', null)
    .is('cancelado_em', null);
  if (errDireto) throw errDireto;
  for (const row of direto ?? []) ids.add(String(row.id));

  const [vendasRes, fatRes, empRes] = await Promise.all([
    supabaseAdmin.from('venda').select('id').eq('cliente_id_tenant', clienteId),
    supabaseAdmin.from('venda_faturamento').select('id').eq('cliente_id_tenant', clienteId),
    supabaseAdmin.from('empresas').select('id').eq('cliente_id', clienteId),
  ]);
  if (vendasRes.error) throw vendasRes.error;
  if (fatRes.error) throw fatRes.error;
  if (empRes.error) throw empRes.error;

  const relacoes: Array<{ campo: 'venda_id' | 'venda_faturamento_id' | 'empresa_id'; ids: (string | number)[] }> = [
    { campo: 'venda_id', ids: (vendasRes.data ?? []).map((v) => v.id as number) },
    { campo: 'venda_faturamento_id', ids: (fatRes.data ?? []).map((f) => f.id as string) },
    { campo: 'empresa_id', ids: (empRes.data ?? []).map((e) => e.id as string) },
  ];

  for (const { campo, ids: foreignIds } of relacoes) {
    for (let i = 0; i < foreignIds.length; i += NF_CHUNK) {
      const chunk = foreignIds.slice(i, i + NF_CHUNK);
      const { data, error } = await supabaseAdmin
        .from('nota_fiscal')
        .select('id')
        .in(campo, chunk)
        .not('numero', 'is', null)
        .is('cancelado_em', null);
      if (error) throw error;
      for (const row of data ?? []) ids.add(String(row.id));
    }
  }

  return ids.size;
}

function reaisParaCentavos(reais: number): number {
  return Math.round(Number(reais) * 100);
}

function centavosParaReais(centavos: number): number {
  return Math.round(Number(centavos)) / 100;
}

function isStatusAssinaturaAtivaLocal(status: string | null | undefined): boolean {
  const s = `${status ?? ''}`.trim().toLowerCase();
  if (!s) return false;
  if (s.includes('cancel') || s.includes('encerr') || s.includes('inativ')) return false;
  if (s.includes('trial') || s.includes('teste')) return false;
  if (s.includes('inadimpl') || s.includes('vencid') || s.includes('atrasad') || s.includes('past_due')) return false;
  return s.includes('ativo') || s.includes('ativa') || s === 'active' || s.includes('active');
}

type CupomMrr = {
  cliente_id: string;
  discount_type: string | null;
  discount_value: number | string | null;
  duration: string | null;
  duration_in_months: number | null;
  ciclos_aplicados: number | null;
  cupom_anual: boolean | null;
  ativo: boolean | null;
  criado_em: string | null;
};

type AssinaturaMrr = {
  id: number | string;
  cliente_id: string;
  status: string | null;
  stripe_subscription_id: string | null;
  asaas_subscription_id: string | null;
  valor_mensal_atual: number | null;
};

function cupomAindaVale(cupom: CupomMrr | null | undefined): boolean {
  if (!cupom || cupom.ativo === false) return false;
  const duration = `${cupom.duration ?? ''}`.trim().toLowerCase();
  const ciclos = Math.max(0, Math.floor(Number(cupom.ciclos_aplicados) || 0));
  if (duration === 'forever') return true;
  if (duration === 'once') return ciclos < 1;
  if (duration === 'repeating') {
    const meses = Math.max(1, Math.floor(Number(cupom.duration_in_months) || 1));
    return ciclos < meses;
  }
  return false;
}

/** Cupom em cima do valor cheio. Usado quando a Stripe devolve o preço de tabela. */
function descontoSobreBrutoCentavos(brutoCentavos: number, cupom: CupomMrr | undefined): number {
  const bruto = Math.max(0, Math.round(brutoCentavos));
  if (!cupomAindaVale(cupom) || bruto <= 0 || !cupom) return 0;
  const type = `${cupom.discount_type ?? ''}`.trim().toLowerCase();
  const value = Number(cupom.discount_value) || 0;
  if (value <= 0) return 0;
  if (type === 'percent') {
    const pct = Math.min(100, Math.max(0, value));
    return Math.min(bruto, Math.round((bruto * pct) / 100));
  }
  if (type === 'amount') {
    const reais = cupom.cupom_anual === true ? value / 12 : value;
    return Math.min(bruto, Math.max(0, Math.round(reais * 100)));
  }
  return 0;
}

/** O valor do Asaas já é o que o cliente paga. O cupom só reconstitui o cheio. */
function descontoJaInclusoCentavos(liquidoCentavos: number, cupom: CupomMrr | undefined): number {
  const liquido = Math.max(0, Math.round(liquidoCentavos));
  if (!cupomAindaVale(cupom) || liquido <= 0 || !cupom) return 0;
  const type = `${cupom.discount_type ?? ''}`.trim().toLowerCase();
  const value = Number(cupom.discount_value) || 0;
  if (value <= 0) return 0;
  if (type === 'percent') {
    const pct = Math.min(100, Math.max(0, value));
    if (pct <= 0 || pct >= 100) return 0;
    const bruto = Math.round(liquido / (1 - pct / 100));
    return Math.max(0, bruto - liquido);
  }
  if (type === 'amount') {
    const reais = cupom.cupom_anual === true ? value / 12 : value;
    return Math.max(0, Math.round(reais * 100));
  }
  return 0;
}

function fonteCobranca(assinatura: AssinaturaMrr, provedor: string): 'asaas' | 'stripe' | 'local' {
  const asaasId = `${assinatura.asaas_subscription_id ?? ''}`.trim();
  const stripeId = `${assinatura.stripe_subscription_id ?? ''}`.trim();
  if (provedor === 'asaas' || asaasId) return asaasId ? 'asaas' : 'local';
  if (stripeId) return 'stripe';
  return 'local';
}

function escolherAssinaturaAtiva(rows: AssinaturaMrr[], provedor: string): AssinaturaMrr | null {
  const ativas = rows.filter((row) => isStatusAssinaturaAtivaLocal(row.status));
  if (!ativas.length) return null;
  const peso = (row: AssinaturaMrr) => {
    const fonte = fonteCobranca(row, provedor);
    if (fonte === 'asaas') return 3;
    if (fonte === 'stripe') return 2;
    return 1;
  };
  return [...ativas].sort((a, b) => peso(b) - peso(a))[0];
}

type MrrAssinaturaValor = {
  liquido_centavos: number;
  bruto_centavos: number;
  desconto_centavos: number;
};

type StripeDiscountLike = {
  coupon?: Stripe.Coupon | string | null;
  promotion_code?: Stripe.PromotionCode | string | null;
};

function cupomExpandido(raw: Stripe.Coupon | string | null | undefined): Stripe.Coupon | null {
  if (!raw || typeof raw === 'string') return null;
  return raw;
}

/** Descontos legado (`discount`) + Billing Mode Flexível (`discounts[]`). */
function descontosDaAssinatura(subscription: Stripe.Subscription | null | undefined): StripeDiscountLike[] {
  if (!subscription) return [];
  const lista: StripeDiscountLike[] = [];
  if (subscription.discount) lista.push(subscription.discount as StripeDiscountLike);
  const flex = (subscription as { discounts?: Array<string | StripeDiscountLike> | null }).discounts;
  if (Array.isArray(flex)) {
    for (const item of flex) {
      if (item && typeof item === 'object') lista.push(item);
    }
  }
  return lista;
}

function cuponsDaAssinatura(subscription: Stripe.Subscription | null | undefined): Stripe.Coupon[] {
  const cupons: Stripe.Coupon[] = [];
  const vistos = new Set<string>();
  for (const d of descontosDaAssinatura(subscription)) {
    const coupon = cupomExpandido(d.coupon ?? null);
    if (!coupon?.id || vistos.has(coupon.id)) continue;
    vistos.add(coupon.id);
    cupons.push(coupon);
  }
  return cupons;
}

function aplicarDescontosStripe(brutoCentavos: number, cupons: Stripe.Coupon[]): MrrAssinaturaValor {
  const bruto = Math.max(0, Math.round(brutoCentavos));
  if (!cupons.length || bruto <= 0) {
    return { liquido_centavos: bruto, bruto_centavos: bruto, desconto_centavos: 0 };
  }
  let liquido = bruto;
  let desconto = 0;
  for (const coupon of cupons) {
    let parcela = 0;
    if (coupon.percent_off != null) {
      parcela = Math.round((liquido * Number(coupon.percent_off)) / 100);
    } else if (coupon.amount_off != null) {
      parcela = Math.min(liquido, Math.round(Number(coupon.amount_off)));
    }
    desconto += parcela;
    liquido = Math.max(0, liquido - parcela);
  }
  return {
    bruto_centavos: bruto,
    desconto_centavos: desconto,
    liquido_centavos: liquido,
  };
}

function mrrDeItensAssinatura(subscription: Stripe.Subscription): MrrAssinaturaValor {
  let bruto = 0;
  for (const item of subscription.items?.data ?? []) {
    const unit = item.price?.unit_amount ?? 0;
    const qty = item.quantity ?? 1;
    if (item.price?.recurring?.interval === 'year') {
      bruto += Math.round((unit * qty) / 12);
    } else {
      bruto += unit * qty;
    }
  }
  return aplicarDescontosStripe(bruto, cuponsDaAssinatura(subscription));
}

const EXPAND_ASSINATURA_MRR = [
  'discount.coupon',
  'discount.promotion_code',
  'discounts',
  'discounts.coupon',
  'discounts.promotion_code',
  'items.data.price',
] as const;

async function carregarAssinaturaStripeMrr(stripe: Stripe, subscriptionId: string): Promise<Stripe.Subscription> {
  return stripe.subscriptions.retrieve(subscriptionId, {
    expand: [...EXPAND_ASSINATURA_MRR],
  });
}

async function mrrDeAssinaturaStripe(
  stripe: Stripe,
  subscriptionId: string,
  assinaturaCarregada?: Stripe.Subscription,
): Promise<MrrAssinaturaValor> {
  const subscription = assinaturaCarregada ?? (await carregarAssinaturaStripeMrr(stripe, subscriptionId));
  const pelosItens = mrrDeItensAssinatura(subscription);

  try {
    const upcoming = await stripe.invoices.retrieveUpcoming({ subscription: subscriptionId });
    const liquido = Math.max(0, Math.round(Number(upcoming.total ?? 0)));
    const descontoLista = upcoming.total_discount_amounts ?? [];
    const desconto = Math.max(
      0,
      descontoLista.reduce((acc, d) => acc + Math.round(Number(d.amount ?? 0)), 0),
    );
    const bruto = Math.max(liquido + desconto, Math.round(Number(upcoming.subtotal ?? liquido + desconto)));
    const pelaFatura: MrrAssinaturaValor = {
      liquido_centavos: liquido,
      bruto_centavos: bruto,
      desconto_centavos: Math.min(desconto, bruto),
    };

    // Flexível às vezes devolve fatura sem total_discount_amounts; prioriza itens+cupom.
    if (pelaFatura.desconto_centavos <= 0 && pelosItens.desconto_centavos > 0) {
      return pelosItens;
    }
    return pelaFatura;
  } catch {
    return pelosItens;
  }
}

type ClienteCobrancaInfo = {
  tem_cupom: boolean;
  cupom_codigo: string | null;
  cupom_nome: string | null;
  desconto_tipo: 'percent' | 'amount' | null;
  desconto_percentual: number | null;
  desconto_valor_centavos: number | null;
  desconto_centavos: number;
  valor_bruto_centavos: number | null;
  valor_liquido_centavos: number | null;
  duracao: string | null;
  duracao_meses: number | null;
  fonte: 'stripe' | 'local';
};

type CobrancaPdfInfo = {
  invoice_id: string;
  status: string;
  valor_centavos: number;
  vencimento: string | null;
  invoice_pdf_url: string | null;
  hosted_invoice_url: string | null;
  boleto_linha_digitavel: string | null;
  boleto_pdf_url: string | null;
  pdf_url: string;
  aviso: string | null;
};

function soDigitos(raw: string | null | undefined): string {
  return `${raw ?? ''}`.replace(/\D/g, '');
}

const STATUS_ASSINATURA_CONTRATADA = new Set(['active', 'trialing', 'past_due', 'unpaid']);

function refStripeId(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value === 'object' && 'id' in value) {
    return `${(value as { id?: unknown }).id ?? ''}`.trim();
  }
  return '';
}

async function listarServicosContratados(
  stripe: Stripe,
  supabaseAdmin: ReturnType<typeof createClient>,
): Promise<{ por_assinatura: Record<string, string[]>; por_customer: Record<string, string[]> }> {
  const { data: planos, error } = await supabaseAdmin
    .from('planos_assinatura')
    .select('stripe_price_id_base, stripe_price_id, stripe_price_id_usuario_adicional, stripe_price_id_empresa_adicional');
  if (error) throw error;

  const precosPlano = new Set<string>();
  for (const plano of planos ?? []) {
    const row = plano as Record<string, unknown>;
    for (const campo of [
      'stripe_price_id_base',
      'stripe_price_id',
      'stripe_price_id_usuario_adicional',
      'stripe_price_id_empresa_adicional',
    ]) {
      const id = `${row[campo] ?? ''}`.trim();
      if (id) precosPlano.add(id);
    }
  }

  const produtos = new Map<string, string>();
  let produtoCursor: string | undefined;
  for (let page = 0; page < 8; page++) {
    const lista = await stripe.products.list({ limit: 100, starting_after: produtoCursor });
    for (const produto of lista.data) {
      const nome = `${produto.name ?? ''}`.trim();
      if (nome) produtos.set(produto.id, nome);
    }
    if (!lista.has_more || !lista.data.length) break;
    produtoCursor = lista.data[lista.data.length - 1]?.id;
  }

  const porAssinatura = new Map<string, Set<string>>();
  const porCustomer = new Map<string, Set<string>>();
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const lista = await stripe.subscriptions.list({
      limit: 100,
      status: 'all',
      starting_after: cursor,
      expand: ['data.items.data.price'],
    });
    for (const sub of lista.data) {
      if (!STATUS_ASSINATURA_CONTRATADA.has(sub.status)) continue;
      const customerId = refStripeId(sub.customer);
      const nomes = new Set<string>();
      for (const item of sub.items?.data ?? []) {
        const priceId = refStripeId(item.price);
        if (!priceId || precosPlano.has(priceId)) continue;
        const productId = refStripeId(item.price?.product);
        const nome = produtos.get(productId) || `${item.price?.nickname ?? ''}`.trim();
        if (nome) nomes.add(nome);
      }
      if (!nomes.size) continue;
      porAssinatura.set(sub.id, nomes);
      if (customerId) {
        const atual = porCustomer.get(customerId) ?? new Set<string>();
        for (const nome of nomes) atual.add(nome);
        porCustomer.set(customerId, atual);
      }
    }
    if (!lista.has_more || !lista.data.length) break;
    cursor = lista.data[lista.data.length - 1]?.id;
  }

  const objeto = (map: Map<string, Set<string>>) =>
    Object.fromEntries([...map.entries()].map(([chave, nomes]) => [chave, [...nomes]]));

  return { por_assinatura: objeto(porAssinatura), por_customer: objeto(porCustomer) };
}

function unixToIso(unix: number | null | undefined): string | null {
  if (unix == null || !Number.isFinite(unix)) return null;
  return new Date(unix * 1000).toISOString();
}

async function garantirDocumentoFiscalCustomer(
  stripe: Stripe,
  customerId: string,
  cpf: string | null | undefined,
  cnpj: string | null | undefined,
): Promise<void> {
  const customer = await stripe.customers.retrieve(customerId);
  if ((customer as Stripe.DeletedCustomer).deleted) {
    throw new Error('Customer Stripe excluído');
  }

  const taxIds = await stripe.customers.listTaxIds(customerId, { limit: 10 });
  if (!taxIds.data.length) {
    const cnpjDigits = soDigitos(cnpj);
    const cpfDigits = soDigitos(cpf);
    try {
      if (cnpjDigits.length === 14) {
        await stripe.customers.createTaxId(customerId, { type: 'br_cnpj', value: cnpjDigits });
      } else if (cpfDigits.length === 11) {
        await stripe.customers.createTaxId(customerId, { type: 'br_cpf', value: cpfDigits });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : `${e}`;
      // Já existe / inválido: segue e deixa o Stripe falhar na finalização se necessário
      console.warn('[gerar_cobranca_pdf] tax_id:', msg);
    }
  }

  const cust = customer as Stripe.Customer;
  if (!cust.address?.country || cust.address.country !== 'BR') {
    try {
      await stripe.customers.update(customerId, {
        address: {
          country: 'BR',
          line1: cust.address?.line1 || 'Brasil',
          city: cust.address?.city || 'Sao Paulo',
          state: cust.address?.state || 'SP',
          postal_code: cust.address?.postal_code || '01000000',
        },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : `${e}`;
      console.warn('[gerar_cobranca_pdf] address:', msg);
    }
  }
}

async function tentarHabilitarBoletoNaFatura(stripe: Stripe, invoiceId: string): Promise<void> {
  try {
    await stripe.invoices.update(invoiceId, {
      payment_settings: {
        payment_method_types: ['boleto', 'card'],
      },
    } as Stripe.InvoiceUpdateParams);
  } catch {
    // Fatura já finalizada ou conta sem boleto — segue com PDF/link disponíveis
  }
}

async function extrairDadosBoleto(
  stripe: Stripe,
  invoice: Stripe.Invoice,
): Promise<{ linha: string | null; pdf: string | null }> {
  let linha: string | null = null;
  let pdf: string | null = null;

  const piRef = invoice.payment_intent;
  if (!piRef) return { linha, pdf };

  const piId = typeof piRef === 'string' ? piRef : piRef.id;
  try {
    const pi = await stripe.paymentIntents.retrieve(piId, {
      expand: ['latest_charge', 'payment_method'],
    });

    const next = pi.next_action as {
      type?: string;
      boleto_display_details?: {
        number?: string | null;
        hosted_voucher_url?: string | null;
        pdf?: string | null;
      };
    } | null;

    const details = next?.boleto_display_details;
    if (details) {
      linha = details.number ?? null;
      pdf = details.hosted_voucher_url ?? details.pdf ?? null;
    }

    const charge = pi.latest_charge;
    if (typeof charge === 'object' && charge && !('deleted' in charge && charge.deleted)) {
      const boleto = (charge as Stripe.Charge).payment_method_details?.boleto as
        | { number?: string | null; pdf?: string | null }
        | null
        | undefined;
      if (boleto) {
        linha = linha ?? boleto.number ?? null;
        pdf = pdf ?? boleto.pdf ?? null;
      }
    }
  } catch (e) {
    console.warn('[gerar_cobranca_pdf] boleto extract:', e instanceof Error ? e.message : e);
  }

  return { linha, pdf };
}

async function montarCobrancaPdfInfo(
  stripe: Stripe,
  invoice: Stripe.Invoice,
  aviso: string | null = null,
): Promise<CobrancaPdfInfo> {
  const full = await stripe.invoices.retrieve(invoice.id, {
    expand: ['payment_intent', 'payment_intent.latest_charge'],
  });

  if (full.status === 'paid') {
    throw new Error('A fatura Stripe já está paga — não há boleto pendente.');
  }

  const boleto = await extrairDadosBoleto(stripe, full);
  const invoice_pdf_url = full.invoice_pdf ?? null;
  const hosted_invoice_url = full.hosted_invoice_url ?? null;
  const boleto_pdf_url = boleto.pdf;
  const pdf_url = boleto_pdf_url ?? invoice_pdf_url ?? hosted_invoice_url;

  if (!pdf_url) {
    throw new Error(
      'Stripe não retornou PDF nem link de pagamento. Verifique se a fatura foi finalizada e se boleto/cartão estão habilitados na conta.',
    );
  }

  return {
    invoice_id: full.id,
    status: full.status ?? 'unknown',
    valor_centavos: Math.max(0, Math.round(Number(full.amount_due ?? full.total ?? 0))),
    vencimento: unixToIso(full.due_date) ?? unixToIso(full.status_transitions?.finalized_at ?? null),
    invoice_pdf_url,
    hosted_invoice_url,
    boleto_linha_digitavel: boleto.linha,
    boleto_pdf_url,
    pdf_url,
    aviso,
  };
}

async function obterOuCriarFaturaParaCobranca(
  stripe: Stripe,
  customerId: string,
  subscriptionId: string,
): Promise<{ invoice: Stripe.Invoice; aviso: string | null }> {
  const abertas = await stripe.invoices.list({
    customer: customerId,
    subscription: subscriptionId,
    status: 'open',
    limit: 10,
  });
  if (abertas.data.length) {
    const invoice = [...abertas.data].sort((a, b) => (b.created ?? 0) - (a.created ?? 0))[0];
    await tentarHabilitarBoletoNaFatura(stripe, invoice.id);
    return { invoice, aviso: null };
  }

  const drafts = await stripe.invoices.list({
    customer: customerId,
    subscription: subscriptionId,
    status: 'draft',
    limit: 10,
  });
  if (drafts.data.length) {
    const draft = [...drafts.data].sort((a, b) => (b.created ?? 0) - (a.created ?? 0))[0];
    try {
      await stripe.invoices.update(draft.id, {
        collection_method: 'send_invoice',
        days_until_due: 3,
        payment_settings: { payment_method_types: ['boleto', 'card'] },
      } as Stripe.InvoiceUpdateParams);
    } catch {
      await tentarHabilitarBoletoNaFatura(stripe, draft.id);
    }
    const finalized = await stripe.invoices.finalizeInvoice(draft.id);
    return { invoice: finalized, aviso: null };
  }

  const sub = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ['latest_invoice'],
  });
  const latest = sub.latest_invoice;
  if (latest && typeof latest === 'object') {
    if (latest.status === 'open') {
      await tentarHabilitarBoletoNaFatura(stripe, latest.id);
      return { invoice: latest, aviso: null };
    }
    if (latest.status === 'draft') {
      await tentarHabilitarBoletoNaFatura(stripe, latest.id);
      const finalized = await stripe.invoices.finalizeInvoice(latest.id);
      return { invoice: finalized, aviso: null };
    }
  }

  try {
    let created = await stripe.invoices.create({
      customer: customerId,
      subscription: subscriptionId,
      collection_method: 'send_invoice',
      days_until_due: 3,
      pending_invoice_items_behavior: 'include',
      payment_settings: { payment_method_types: ['boleto', 'card'] },
      auto_advance: false,
      metadata: { origem: 'painel_adm_gerar_cobranca_pdf' },
    } as Stripe.InvoiceCreateParams);

    if ((created.amount_due ?? 0) > 0 || (created.total ?? 0) > 0) {
      if (created.status === 'draft') {
        created = await stripe.invoices.finalizeInvoice(created.id);
      }
      return { invoice: created, aviso: null };
    }

    if (created.status === 'draft') {
      try {
        await stripe.invoices.del(created.id);
      } catch {
        /* ignore */
      }
    }
  } catch (e) {
    console.warn('[gerar_cobranca_pdf] create subscription invoice:', e instanceof Error ? e.message : e);
  }

  let upcoming: Stripe.Invoice;
  try {
    upcoming = await stripe.invoices.retrieveUpcoming({
      customer: customerId,
      subscription: subscriptionId,
    });
  } catch {
    throw new Error(
      'Não há fatura aberta nem próxima cobrança no Stripe para esta assinatura. Se o cliente já está em dia, não há boleto a gerar.',
    );
  }

  const valor = Math.max(0, Math.round(Number(upcoming.amount_due ?? upcoming.total ?? 0)));
  if (valor <= 0) {
    throw new Error('Próxima cobrança Stripe está zerada — nada a gerar.');
  }

  const descricao =
    upcoming.lines?.data?.[0]?.description?.trim() ||
    `Próxima cobrança da assinatura ${subscriptionId}`;

  await stripe.invoiceItems.create({
    customer: customerId,
    amount: valor,
    currency: upcoming.currency || 'brl',
    description: descricao,
    metadata: {
      origem: 'painel_adm_gerar_cobranca_pdf',
      stripe_subscription_id: subscriptionId,
      equivalente_upcoming: 'true',
    },
  });

  let avulsa = await stripe.invoices.create({
    customer: customerId,
    collection_method: 'send_invoice',
    days_until_due: 3,
    payment_settings: { payment_method_types: ['boleto', 'card'] },
    auto_advance: false,
    metadata: {
      origem: 'painel_adm_gerar_cobranca_pdf',
      stripe_subscription_id: subscriptionId,
      equivalente_upcoming: 'true',
    },
  } as Stripe.InvoiceCreateParams);

  if (avulsa.status === 'draft') {
    avulsa = await stripe.invoices.finalizeInvoice(avulsa.id);
  }

  return {
    invoice: avulsa,
    aviso:
      'PDF gerado com base na próxima cobrança (ainda não havia fatura aberta). Confira no Stripe para evitar cobrança duplicada na renovação automática.',
  };
}

function extrairCupomAssinatura(
  subscription: Stripe.Subscription | null,
  valores: MrrAssinaturaValor,
): Omit<ClienteCobrancaInfo, 'fonte'> {
  const descontos = descontosDaAssinatura(subscription);
  const primeiro = descontos[0] ?? null;
  const coupon = cupomExpandido(primeiro?.coupon ?? null) ?? cuponsDaAssinatura(subscription)[0] ?? null;
  const descontoCentavos = valores.desconto_centavos;

  if (!coupon && descontoCentavos <= 0) {
    return {
      tem_cupom: false,
      cupom_codigo: null,
      cupom_nome: null,
      desconto_tipo: null,
      desconto_percentual: null,
      desconto_valor_centavos: null,
      desconto_centavos: 0,
      valor_bruto_centavos: valores.bruto_centavos,
      valor_liquido_centavos: valores.liquido_centavos,
      duracao: null,
      duracao_meses: null,
    };
  }

  if (!coupon) {
    return {
      tem_cupom: true,
      cupom_codigo: 'Cupom Stripe',
      cupom_nome: null,
      desconto_tipo: 'amount',
      desconto_percentual: null,
      desconto_valor_centavos: descontoCentavos,
      desconto_centavos: descontoCentavos,
      valor_bruto_centavos: valores.bruto_centavos,
      valor_liquido_centavos: valores.liquido_centavos,
      duracao: null,
      duracao_meses: null,
    };
  }

  const promo = primeiro?.promotion_code;
  let codigo: string | null = null;
  if (typeof promo === 'object' && promo?.code) {
    codigo = promo.code;
  }

  return {
    tem_cupom: true,
    cupom_codigo: codigo ?? coupon.name ?? coupon.id,
    cupom_nome: coupon.name ?? null,
    desconto_tipo: coupon.percent_off != null ? 'percent' : 'amount',
    desconto_percentual: coupon.percent_off ?? null,
    desconto_valor_centavos: coupon.amount_off ?? null,
    desconto_centavos: descontoCentavos,
    valor_bruto_centavos: valores.bruto_centavos,
    valor_liquido_centavos: valores.liquido_centavos,
    duracao: coupon.duration ?? null,
    duracao_meses: coupon.duration_in_months ?? null,
  };
}

async function mapInBatches<T, R>(
  items: T[],
  batchSize: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const partial = await Promise.all(chunk.map(fn));
    out.push(...partial);
  }
  return out;
}

function parseNumeroPositivo(raw: unknown, campo: string, obrigatorio = true): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    if (!obrigatorio && (raw == null || `${raw}`.trim() === '')) return 0;
    throw new Error(`${campo} inválido`);
  }
  if (n < 0) throw new Error(`${campo} não pode ser negativo`);
  return n;
}

async function criarPrecoMensalStripe(
  stripe: Stripe,
  productId: string,
  valorReais: number,
  metadata: Record<string, string>,
) {
  if (valorReais <= 0) return null;
  return stripe.prices.create({
    product: productId,
    unit_amount: reaisParaCentavos(valorReais),
    currency: 'brl',
    recurring: { interval: 'month' },
    metadata,
  });
}

function contarPorCampo(
  rows: Array<Record<string, unknown>> | null | undefined,
  campo: string,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows ?? []) {
    const key = `${row[campo] ?? ''}`.trim();
    if (!key) continue;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

function pickBestAssinatura(
  rows: Array<Record<string, unknown>>,
): Record<string, unknown> | null {
  if (!rows.length) return null;
  const score = (status: unknown) => {
    const s = `${status ?? ''}`.trim().toLowerCase();
    if (s.includes('cancel') || s.includes('encerr') || s.includes('inativ')) return 10;
    if (s.includes('trial') || s.includes('teste')) return 90;
    if (s.includes('inadimpl') || s.includes('past_due')) return 70;
    if (s.includes('ativo') || s.includes('ativa') || s.includes('active')) return 100;
    return 50;
  };
  return [...rows].sort((a, b) => {
    const diff = score(b.status) - score(a.status);
    if (diff !== 0) return diff;
    const da = `${b.atualizado_em ?? b.data_inicio ?? b.criado_em ?? ''}`;
    const db = `${a.atualizado_em ?? a.data_inicio ?? a.criado_em ?? ''}`;
    return da.localeCompare(db);
  })[0] ?? null;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');

    if (!stripeSecret || !supabaseUrl || !serviceRole || !anonKey) {
      throw new Error('Variáveis de ambiente Stripe/Supabase ausentes na função.');
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRole);
    const tokenAsaas = `${req.headers.get('asaas-access-token') ?? ''}`.trim();
    const webhookAsaas = tokenAsaas.length > 0;
    if (webhookAsaas) {
      const esperado = `${Deno.env.get('ASAAS_WEBHOOK_TOKEN') ?? ''}`.trim();
      if (!esperado || tokenAsaas !== esperado) {
        return new Response(JSON.stringify({ error: 'Webhook não autorizado' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    const authHeader = req.headers.get('Authorization');
    if (!webhookAsaas && !authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const jwt = webhookAsaas ? '' : authHeader!.replace('Bearer ', '').trim();

    let user = null;
    let userErr: { message?: string } | null = null;

    if (!webhookAsaas && anonKey && authHeader) {
      const supabaseAuth = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const authResult = await supabaseAuth.auth.getUser(jwt);
      user = authResult.data.user;
      userErr = authResult.error;
    }

    if (!webhookAsaas && !user) {
      const adminAuthResult = await supabaseAdmin.auth.getUser(jwt);
      user = adminAuthResult.data.user;
      userErr = adminAuthResult.error ?? userErr;
    }

    if (!webhookAsaas && (userErr || !user)) {
      return new Response(JSON.stringify({ error: 'Token inválido' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: adminRow, error: adminErr } = webhookAsaas
      ? { data: { id: null, role: 'owner', active: true, email: 'asaas-webhook', telas_acesso: [] }, error: null }
      : await supabaseAdmin
          .from('admin_users')
          .select('id,role,active,email,telas_acesso')
          .ilike('email', `${user?.email ?? ''}`.trim())
          .eq('active', true)
          .maybeSingle();

    if (!webhookAsaas && (adminErr || !adminRow)) {
      return new Response(JSON.stringify({ error: 'Permissão negada' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const bruto = (await req.json()) as Record<string, unknown>;
    if (webhookAsaas) {
      const resultado = await aplicarPagamentoAdicionalAsaas(bruto);
      return new Response(JSON.stringify(resultado), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const body = bruto as { op?: string; payload?: Record<string, unknown> };

    if (body.op === 'get_admin_profile') {
      return new Response(JSON.stringify({ admin_profile: adminRow }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'register_audit_log') {
      const p = body.payload ?? {};
      const action = `${p.acao ?? p.action ?? ''}`.trim();
      if (!action) throw new Error('acao/action obrigatório');

      const { data: inserted, error: insErr } = await supabaseAdmin
        .from('admin_audit_logs')
        .insert({
          action,
          target_type: p.entidade ?? p.target_type ?? null,
          target_id: p.entidade_id != null ? String(p.entidade_id) : p.target_id != null ? String(p.target_id) : null,
          admin_email: user.email ?? null,
          payload: {
            valores_anteriores: p.valores_anteriores ?? p.old_values ?? null,
            valores_novos: p.valores_novos ?? p.new_values ?? null,
          },
        } as never)
        .select('id')
        .single();

      if (insErr) throw insErr;

      return new Response(JSON.stringify({ ok: true, id: inserted?.id ?? null }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'get_cliente_resumo_uso') {
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      if (!clienteId) throw new Error('cliente_id obrigatório');

      const diaSp = (raw: unknown): string | null => {
        const t = `${raw ?? ''}`.trim();
        if (!t) return null;
        if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
        const d = new Date(t.includes(' ') && !t.includes('T') ? t.replace(' ', 'T') : t);
        if (Number.isNaN(d.getTime())) return null;
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
      };

      const metrica = async (
        tabela: string,
        campoCliente: string,
        campoData = 'created_at',
      ): Promise<{ quantidade: number | null; ultima_data: string | null }> => {
        const [countRes, lastRes] = await Promise.all([
          supabaseAdmin.from(tabela).select('id', { count: 'exact', head: true }).eq(campoCliente, clienteId),
          supabaseAdmin
            .from(tabela)
            .select(campoData)
            .eq(campoCliente, clienteId)
            .order(campoData, { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
        if (countRes.error) {
          console.warn(`[get_cliente_resumo_uso] ${tabela}:`, countRes.error);
          return { quantidade: null, ultima_data: null };
        }
        const raw = lastRes.data ? (lastRes.data as Record<string, unknown>)[campoData] : null;
        return { quantidade: countRes.count ?? 0, ultima_data: diaSp(raw) };
      };

      const [
        clientes,
        fornecedores,
        produtos,
        tecidos,
        aviamentos,
        vendas,
        notas,
        ops,
        cr,
        cp,
        mov,
      ] = await Promise.all([
        metrica('clientes_cadastros', 'cliente_id'),
        metrica('fornecedores_cadastros', 'cliente_id'),
        metrica('produtos', 'cliente_id'),
        metrica('tecidos', 'cliente_id'),
        metrica('aviamentos', 'cliente_id'),
        metrica('venda', 'cliente_id_tenant'),
        metrica('nota_fiscal', 'cliente_id_tenant'),
        metrica('producao_op', 'cliente_id_tenant'),
        metrica('contas_receber', 'cliente_id_tenant'),
        metrica('contas_pagar', 'cliente_id_tenant'),
        metrica('estoque_movimentacao', 'cliente_id_tenant', 'data_movimentacao'),
      ]);

      return new Response(
        JSON.stringify({
          uso: {
            cadastros: { clientes, fornecedores, produtos, tecidos, aviamentos },
            vendas: { vendas, notas_fiscais: notas },
            producao: { ops },
            financeiro: { contas_receber: cr, contas_pagar: cp },
            estoque: { movimentacoes: mov },
            pdv: {},
          },
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (body.op === 'get_cliente_metricas') {
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      if (!clienteId) throw new Error('cliente_id obrigatório');

      const [empresasRes, produtosRes, vendasRes, opsRes, usuariosRes, vendaAt, prodAt, opAt] = await Promise.all([
        supabaseAdmin.from('empresas').select('id', { count: 'exact', head: true }).eq('cliente_id', clienteId),
        supabaseAdmin.from('produtos').select('id', { count: 'exact', head: true }).eq('cliente_id', clienteId),
        supabaseAdmin.from('venda').select('id', { count: 'exact', head: true }).eq('cliente_id_tenant', clienteId),
        supabaseAdmin.from('producao_op').select('id', { count: 'exact', head: true }).eq('cliente_id_tenant', clienteId),
        supabaseAdmin.from('usuarios').select('auth_id').eq('cliente_id', clienteId).not('auth_id', 'is', null),
        supabaseAdmin
          .from('venda')
          .select('updated_at,created_at')
          .eq('cliente_id_tenant', clienteId)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabaseAdmin
          .from('produtos')
          .select('updated_at,created_at')
          .eq('cliente_id', clienteId)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabaseAdmin
          .from('producao_op')
          .select('updated_at,created_at')
          .eq('cliente_id_tenant', clienteId)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (empresasRes.error) throw empresasRes.error;
      if (produtosRes.error) throw produtosRes.error;
      if (vendasRes.error) throw vendasRes.error;
      if (opsRes.error) throw opsRes.error;
      if (usuariosRes.error) throw usuariosRes.error;

      const notasFiscaisEmitidas = await contarNotasFiscaisGeradasDoCliente(supabaseAdmin, clienteId);

      const authIds = [...new Set((usuariosRes.data ?? []).map((u) => u.auth_id).filter(Boolean))] as string[];

      let ultimoLoginAuth: string | null = null;
      for (const authId of authIds) {
        const { data: authData, error: authUserErr } = await supabaseAdmin.auth.admin.getUserById(authId);
        if (authUserErr) continue;
        const at = authData?.user?.last_sign_in_at ?? null;
        if (at && (!ultimoLoginAuth || at > ultimoLoginAuth)) ultimoLoginAuth = at;
      }

      let ultimaAtividade: string | null = null;
      for (const row of [vendaAt.data, prodAt.data, opAt.data]) {
        const rec = row as { updated_at?: string | null; created_at?: string | null } | null;
        const at = rec?.updated_at ?? rec?.created_at ?? null;
        if (at && (!ultimaAtividade || at > ultimaAtividade)) ultimaAtividade = at;
      }

      const ultimoAcesso =
        ultimoLoginAuth && ultimaAtividade
          ? ultimoLoginAuth >= ultimaAtividade
            ? ultimoLoginAuth
            : ultimaAtividade
          : ultimoLoginAuth ?? ultimaAtividade;

      const ultimoAcessoFonte: 'auth' | 'atividade' | null = !ultimoAcesso
        ? null
        : ultimoLoginAuth && (!ultimaAtividade || ultimoLoginAuth >= ultimaAtividade)
          ? 'auth'
          : 'atividade';

      return new Response(
        JSON.stringify({
          metricas: {
            empresas_cadastradas: empresasRes.count ?? 0,
            produtos_cadastrados: produtosRes.count ?? 0,
            vendas: vendasRes.count ?? 0,
            ordens_producao: opsRes.count ?? 0,
            notas_fiscais_emitidas: notasFiscaisEmitidas,
            ultimo_acesso: ultimoAcesso,
            ultimo_acesso_fonte: ultimoAcessoFonte,
          },
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (body.op === 'get_cliente_cobranca') {
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      let subId = `${body.payload?.stripe_subscription_id ?? ''}`.trim();

      let assinaturaLocal: {
        stripe_subscription_id: string | null;
        valor_mensal_atual: number | null;
      } | null = null;

      if (clienteId) {
        const { data, error } = await supabaseAdmin
          .from('assinaturas_clientes')
          .select('stripe_subscription_id, valor_mensal_atual')
          .eq('cliente_id', clienteId)
          .order('data_inicio', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        assinaturaLocal = data;
        if (!subId && data?.stripe_subscription_id) {
          subId = `${data.stripe_subscription_id}`.trim();
        }
      }

      if (!subId) {
        const valorLocal =
          assinaturaLocal?.valor_mensal_atual != null
            ? Math.round(Number(assinaturaLocal.valor_mensal_atual) * 100)
            : null;

        const cobranca: ClienteCobrancaInfo = {
          tem_cupom: false,
          cupom_codigo: null,
          cupom_nome: null,
          desconto_tipo: null,
          desconto_percentual: null,
          desconto_valor_centavos: null,
          desconto_centavos: 0,
          valor_bruto_centavos: valorLocal,
          valor_liquido_centavos: valorLocal,
          duracao: null,
          duracao_meses: null,
          fonte: 'local',
        };

        return new Response(JSON.stringify({ cobranca }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const stripe = new Stripe(stripeSecret, { apiVersion: '2023-10-16' });

      const subscription = await carregarAssinaturaStripeMrr(stripe, subId);
      const valores = await mrrDeAssinaturaStripe(stripe, subId, subscription);

      let cobranca: ClienteCobrancaInfo = {
        ...extrairCupomAssinatura(subscription, valores),
        fonte: 'stripe',
      };

      const couponId = cuponsDaAssinatura(subscription)[0]?.id;
      if (couponId && cobranca.tem_cupom) {
        const { data: adminCoupon } = await supabaseAdmin
          .from('admin_coupons')
          .select('code, discount_type, discount_value, duration, duration_in_months')
          .eq('stripe_coupon_id', couponId)
          .limit(1)
          .maybeSingle();

        if (adminCoupon?.code) {
          cobranca = {
            ...cobranca,
            cupom_codigo: adminCoupon.code,
            desconto_tipo: adminCoupon.discount_type === 'amount' ? 'amount' : 'percent',
            desconto_percentual:
              adminCoupon.discount_type === 'percent' ? Number(adminCoupon.discount_value) : null,
            desconto_valor_centavos:
              adminCoupon.discount_type === 'amount'
                ? Math.round(Number(adminCoupon.discount_value) * 100)
                : null,
            duracao: adminCoupon.duration ?? cobranca.duracao,
            duracao_meses: adminCoupon.duration_in_months ?? cobranca.duracao_meses,
          };
        }
      }

      return new Response(JSON.stringify({ cobranca }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'list_acompanhamento') {
      let clientes: Array<Record<string, unknown>> | null = null;
      {
        const comReuniao = await supabaseAdmin
          .from('clientes_azoup')
          .select(
            'id,nome,email,telefone,created_at,tem_reuniao,reunioes_ilimitadas,reunioes_saldo,implantacao_contratada',
          )
          .eq('tem_reuniao', true)
          .order('created_at', { ascending: false })
          .limit(5000);
        if (comReuniao.error && /tem_reuniao/i.test(comReuniao.error.message)) {
          const legado = await supabaseAdmin
            .from('clientes_azoup')
            .select('id,nome,email,telefone,created_at')
            .order('created_at', { ascending: false })
            .limit(5000);
          if (legado.error) throw legado.error;
          clientes = (legado.data ?? []) as Array<Record<string, unknown>>;
        } else if (comReuniao.error) {
          throw comReuniao.error;
        } else {
          clientes = (comReuniao.data ?? []) as Array<Record<string, unknown>>;
        }
      }

      const rows = clientes ?? [];
      const ids = rows.map((c) => c.id as string);
      if (!ids.length) {
        return new Response(JSON.stringify({ clientes: [] }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Evita URL/filtro enorme no PostgREST: processa IDs em lotes.
      // Para contagens, pagina até o fim (sem cortar em 20k — isso zerava/subcontava uso).
      async function carregarEmLotes<T>(
        carregar: (chunk: string[]) => Promise<{ data: T[] | null; error: { message: string } | null }>,
      ): Promise<{ data: T[]; error: string | null }> {
        const out: T[] = [];
        const chunkSize = 200;
        for (let i = 0; i < ids.length; i += chunkSize) {
          const chunk = ids.slice(i, i + chunkSize);
          const { data, error } = await carregar(chunk);
          if (error) return { data: out, error: error.message };
          if (data?.length) out.push(...data);
        }
        return { data: out, error: null };
      }

      async function carregarContagemEmLotes(
        carregarPage: (
          chunk: string[],
          from: number,
          to: number,
        ) => Promise<{ data: Array<Record<string, unknown>> | null; error: { message: string } | null }>,
      ): Promise<{ data: Array<Record<string, unknown>>; error: string | null }> {
        const out: Array<Record<string, unknown>> = [];
        const chunkSize = 150;
        const pageSize = 1000;
        for (let i = 0; i < ids.length; i += chunkSize) {
          const chunk = ids.slice(i, i + chunkSize);
          let from = 0;
          for (;;) {
            const to = from + pageSize - 1;
            const { data, error } = await carregarPage(chunk, from, to);
            if (error) return { data: out, error: error.message };
            const rows = data ?? [];
            if (rows.length) out.push(...rows);
            if (rows.length < pageSize) break;
            from += pageSize;
          }
        }
        return { data: out, error: null };
      }

      const [
        assinaturasPack,
        empresasPack,
        produtosPack,
        vendasPack,
        opsPack,
        clientesCadPack,
        fornecedoresPack,
        planosRes,
      ] = await Promise.all([
        carregarEmLotes((chunk) =>
          supabaseAdmin
            .from('assinaturas_clientes')
            .select(
              'id,cliente_id,plano_id,status,trial_fim,data_inicio,data_proxima_cobranca,periodo_fim,criado_em,atualizado_em,valor_mensal_atual',
            )
            .in('cliente_id', chunk)
            .limit(5000),
        ),
        carregarEmLotes((chunk) =>
          supabaseAdmin
            .from('empresas')
            .select('cliente_id,razao_social,nome_fantasia,cnpj,empresa_matriz')
            .in('cliente_id', chunk)
            .limit(5000),
        ),
        carregarContagemEmLotes((chunk, from, to) =>
          supabaseAdmin.from('produtos').select('cliente_id').in('cliente_id', chunk).range(from, to),
        ),
        carregarContagemEmLotes((chunk, from, to) =>
          supabaseAdmin
            .from('venda')
            .select('cliente_id_tenant')
            .in('cliente_id_tenant', chunk)
            .range(from, to),
        ),
        carregarContagemEmLotes((chunk, from, to) =>
          supabaseAdmin
            .from('producao_op')
            .select('cliente_id_tenant')
            .in('cliente_id_tenant', chunk)
            .range(from, to),
        ),
        carregarContagemEmLotes((chunk, from, to) =>
          supabaseAdmin.from('clientes_cadastros').select('cliente_id').in('cliente_id', chunk).range(from, to),
        ),
        carregarContagemEmLotes((chunk, from, to) =>
          supabaseAdmin.from('fornecedores_cadastros').select('cliente_id').in('cliente_id', chunk).range(from, to),
        ),
        supabaseAdmin.from('planos_assinatura').select('id,nome'),
      ]);

      if (assinaturasPack.error) throw new Error(`assinaturas_clientes: ${assinaturasPack.error}`);
      if (empresasPack.error) throw new Error(`empresas: ${empresasPack.error}`);
      if (produtosPack.error) console.warn('[list_acompanhamento] produtos:', produtosPack.error);
      if (vendasPack.error) console.warn('[list_acompanhamento] venda:', vendasPack.error);
      if (opsPack.error) console.warn('[list_acompanhamento] producao_op:', opsPack.error);
      if (clientesCadPack.error) console.warn('[list_acompanhamento] clientes_cadastros:', clientesCadPack.error);
      if (fornecedoresPack.error) {
        console.warn('[list_acompanhamento] fornecedores_cadastros:', fornecedoresPack.error);
      }
      if (planosRes.error) console.warn('[list_acompanhamento] planos_assinatura:', planosRes.error.message);

      const planosMap = new Map<string, string>();
      for (const p of planosRes.data ?? []) {
        planosMap.set(String(p.id), `${p.nome ?? p.id}`);
      }

      const assinPorCliente = new Map<string, Record<string, unknown>[]>();
      for (const a of assinaturasPack.data as Record<string, unknown>[]) {
        const cid = `${a.cliente_id}`;
        const arr = assinPorCliente.get(cid) ?? [];
        arr.push(a);
        assinPorCliente.set(cid, arr);
      }

      const empresaPorCliente = new Map<string, Record<string, unknown>>();
      const empresasOrdenadas = [...(empresasPack.data as Record<string, unknown>[])].sort((a, b) => {
        const am = a.empresa_matriz ? 0 : 1;
        const bm = b.empresa_matriz ? 0 : 1;
        return am - bm;
      });
      for (const e of empresasOrdenadas) {
        const cid = `${e.cliente_id}`;
        if (!empresaPorCliente.has(cid)) empresaPorCliente.set(cid, e);
      }

      const produtosCount = contarPorCampo(produtosPack.data as Array<Record<string, unknown>>, 'cliente_id');
      const vendasCount = contarPorCampo(
        vendasPack.data as Array<Record<string, unknown>>,
        'cliente_id_tenant',
      );
      const opsCount = contarPorCampo(
        opsPack.data as Array<Record<string, unknown>>,
        'cliente_id_tenant',
      );
      const clientesCadCount = contarPorCampo(
        clientesCadPack.data as Array<Record<string, unknown>>,
        'cliente_id',
      );
      const fornecedoresCount = contarPorCampo(
        fornecedoresPack.data as Array<Record<string, unknown>>,
        'cliente_id',
      );

      const payload = rows.map((c) => {
        const id = c.id as string;
        const assinatura = pickBestAssinatura(assinPorCliente.get(id) ?? []);
        const empresa = empresaPorCliente.get(id) ?? null;
        const planoId = assinatura?.plano_id != null ? String(assinatura.plano_id) : null;
        return {
          id,
          nome: c.nome ?? c.email ?? `Cliente ${id.slice(0, 8)}`,
          email: c.email ?? null,
          telefone: c.telefone ?? null,
          celular: null,
          created_at: c.created_at ?? null,
          empresa_nome: empresa
            ? `${empresa.nome_fantasia ?? ''}`.trim() || `${empresa.razao_social ?? ''}`.trim() || null
            : null,
          empresa_razao_social: empresa ? `${empresa.razao_social ?? ''}`.trim() || null : null,
          empresa_cnpj: empresa?.cnpj ?? null,
          produtos: produtosCount.get(id) ?? 0,
          vendas: vendasCount.get(id) ?? 0,
          ordens_producao: opsCount.get(id) ?? 0,
          clientes_cadastrados: clientesCadCount.get(id) ?? 0,
          fornecedores_cadastrados: fornecedoresCount.get(id) ?? 0,
          plano_id: planoId,
          plano_nome: planoId ? planosMap.get(planoId) ?? null : null,
          assinatura_status: assinatura?.status ?? null,
          trial_fim: assinatura?.trial_fim ?? null,
          data_inicio: assinatura?.data_inicio ?? null,
          data_renovacao: assinatura?.data_proxima_cobranca ?? assinatura?.periodo_fim ?? null,
          valor_mensal_atual: assinatura?.valor_mensal_atual ?? null,
        };
      });

      return new Response(JSON.stringify({ clientes: payload }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'list_admin_users') {
      if (`${adminRow.role}` !== 'owner') {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data: admins, error: listErr } = await supabaseAdmin
        .from('admin_users')
        .select('id,email,role,active,telas_acesso,created_at,updated_at')
        .order('created_at', { ascending: false });
      if (listErr) throw listErr;
      return new Response(JSON.stringify({ admins: admins ?? [] }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'create_admin_login') {
      if (`${adminRow.role}` !== 'owner') {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const p = body.payload ?? {};
      const email = `${p.email ?? ''}`.trim().toLowerCase();
      const role = `${p.role ?? 'viewer'}` as 'owner' | 'manager' | 'viewer';
      const active = Boolean(p.active ?? true);
      const password = `${p.password ?? ''}`;

      if (!email) throw new Error('email obrigatório');
      if (!['owner', 'manager', 'viewer'].includes(role)) throw new Error('role inválido');
      if (password.length < 6) throw new Error('password deve ter ao menos 6 caracteres');

      const telas_acesso = normalizarTelasAcesso(p.telas_acesso);
      if (telas_acesso.length === 0) throw new Error('Selecione ao menos uma tela');
      if (telas_acesso.includes('admins') && role !== 'owner') {
        throw new Error('A tela Acessos só pode ser liberada para perfil owner');
      }

      const { data: adminExistente, error: adminExistenteErr } = await supabaseAdmin
        .from('admin_users')
        .select('id')
        .eq('email', email)
        .maybeSingle();
      if (adminExistenteErr) throw adminExistenteErr;
      if (adminExistente) {
        throw new Error('Já existe um acesso com este e-mail. Edite o usuário na lista ou use outro e-mail.');
      }

      const authUserId = await criarAuthUserParaAdminLogin(supabaseAdmin, email, password);

      const { data: adminCriado, error: adminCriadoErr } = await supabaseAdmin
        .from('admin_users')
        .insert({
          email,
          role,
          active,
          telas_acesso,
          created_by_admin: user.email ?? null,
          updated_at: new Date().toISOString(),
        } as never)
        .select('id,email,role,active,telas_acesso,created_at,updated_at')
        .single();

      if (adminCriadoErr) {
        if (/duplicate|unique|already exists/i.test(adminCriadoErr.message)) {
          throw new Error('Já existe um acesso com este e-mail. Edite o usuário na lista ou use outro e-mail.');
        }
        throw adminCriadoErr;
      }

      return new Response(JSON.stringify({
        admin: adminCriado,
        auth_user_id: authUserId,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'update_admin_user') {
      if (`${adminRow.role}` !== 'owner') {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const p = body.payload ?? {};
      const id = `${p.id ?? ''}`.trim();
      const role = `${p.role ?? ''}`.trim() as 'owner' | 'manager' | 'viewer';
      const active = Boolean(p.active ?? true);

      if (!id) throw new Error('id obrigatório');
      if (!['owner', 'manager', 'viewer'].includes(role)) throw new Error('role inválido');

      const telas_acesso = normalizarTelasAcesso(p.telas_acesso);
      if (telas_acesso.length === 0) throw new Error('Selecione ao menos uma tela');
      if (telas_acesso.includes('admins') && role !== 'owner') {
        throw new Error('A tela Acessos só pode ser liberada para perfil owner');
      }

      const { data: alvo, error: alvoErr } = await supabaseAdmin
        .from('admin_users')
        .select('id,email,role')
        .eq('id', id)
        .maybeSingle();

      if (alvoErr) throw alvoErr;
      if (!alvo) throw new Error('Admin não encontrado');

      const { data: atualizado, error: updErr } = await supabaseAdmin
        .from('admin_users')
        .update({
          role,
          active,
          telas_acesso,
          updated_at: new Date().toISOString(),
        } as never)
        .eq('id', id)
        .select('id,email,role,active,telas_acesso,created_at,updated_at')
        .single();

      if (updErr) throw updErr;

      return new Response(JSON.stringify({ admin: atualizado }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!['owner', 'manager'].includes(`${adminRow.role}`)) {
      return new Response(JSON.stringify({ error: 'Permissão negada' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'update_desconto_plano_anual') {
      const tipoRaw = `${body.payload?.desconto_plano_anual_tipo ?? 'percent'}`.trim().toLowerCase();
      const tipo = tipoRaw === 'amount' ? 'amount' : 'percent';
      let percent = 0;
      let reais = 0;
      if (tipo === 'percent') {
        const bruto = Number(body.payload?.desconto_plano_anual_percent);
        if (!Number.isFinite(bruto) || bruto < 0 || bruto > 100) {
          throw new Error('O desconto deve ser de 0 a 100.');
        }
        percent = Math.round(bruto * 100) / 100;
      } else {
        const bruto = Number(body.payload?.desconto_plano_anual_reais);
        if (!Number.isFinite(bruto) || bruto < 0) {
          throw new Error('Informe o desconto em reais (0 ou mais).');
        }
        reais = Math.round(bruto * 100) / 100;
      }
      const adminEmail = `${body.payload?.updated_by_admin ?? adminRow.email ?? ''}`.trim() || null;
      const { data: settings, error: updErr } = await supabaseAdmin
        .from('admin_billing_settings')
        .update({
          desconto_plano_anual_tipo: tipo,
          desconto_plano_anual_percent: percent,
          desconto_plano_anual_reais: reais,
          updated_by_admin: adminEmail,
        } as never)
        .eq('id', 1)
        .select('*')
        .maybeSingle();
      if (updErr) {
        if (/desconto_plano_anual_tipo|desconto_plano_anual_reais/i.test(updErr.message)) {
          throw new Error('Colunas do desconto em reais ausentes. Rode migration_desconto_plano_anual_reais.sql no Supabase.');
        }
        if (/desconto_plano_anual_percent/i.test(updErr.message)) {
          throw new Error('Coluna desconto_plano_anual_percent ausente. Rode migration_asaas_plano_anual.sql no Supabase.');
        }
        throw updErr;
      }
      if (!settings) throw new Error('Configuração de cobrança não encontrada (admin_billing_settings id = 1).');
      return new Response(JSON.stringify({ settings }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'update_promocao_planos') {
      const p = body.payload ?? {};
      const ativa = p.promocao_ativa === true;
      const nome = `${p.promocao_nome ?? ''}`.trim();
      if (ativa && !nome) throw new Error('Informe o nome da promoção.');
      const tipoRaw = `${p.promocao_desconto_tipo ?? 'percent'}`.trim().toLowerCase();
      const descontoTipo = tipoRaw === 'amount' ? 'amount' : 'percent';
      let descontoPercent = 0;
      let descontoReais = 0;
      if (descontoTipo === 'percent') {
        const bruto = Number(p.promocao_desconto_percent);
        if (!Number.isFinite(bruto) || bruto < 0 || bruto > 100) {
          throw new Error('O desconto percentual deve ser de 0 a 100.');
        }
        descontoPercent = Math.round(bruto * 100) / 100;
      } else {
        const bruto = Number(p.promocao_desconto_reais);
        if (!Number.isFinite(bruto) || bruto < 0) {
          throw new Error('Informe um valor de desconto em reais válido (≥ 0).');
        }
        descontoReais = Math.round(bruto * 100) / 100;
      }
      const mesRaw = p.promocao_cobranca_mes;
      const anoRaw = p.promocao_cobranca_ano;
      const mesVazio = mesRaw == null || `${mesRaw}`.trim() === '';
      const anoVazio = anoRaw == null || `${anoRaw}`.trim() === '';
      let cobrancaMes: number | null = null;
      let cobrancaAno: number | null = null;
      if (!mesVazio || !anoVazio) {
        if (mesVazio || anoVazio) {
          throw new Error('Preencha mês e ano juntos, ou deixe os dois vazios para cobrar na hora.');
        }
        cobrancaMes = Number(mesRaw);
        cobrancaAno = Number(anoRaw);
        if (!Number.isInteger(cobrancaMes) || cobrancaMes < 1 || cobrancaMes > 12) {
          throw new Error('O mês deve ser de 1 a 12.');
        }
        if (!Number.isInteger(cobrancaAno) || cobrancaAno < 2000 || cobrancaAno > 2100) {
          throw new Error('O ano deve ser entre 2000 e 2100.');
        }
        const hojeSp = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
        const hojeMes = Number(hojeSp.slice(5, 7));
        const hojeAno = Number(hojeSp.slice(0, 4));
        if (cobrancaAno < hojeAno || (cobrancaAno === hojeAno && cobrancaMes < hojeMes)) {
          throw new Error('O mês/ano de cobrança não pode ser anterior ao mês atual.');
        }
      }
      const mesesLegado = cobrancaMes != null ? 0 : Number(p.promocao_meses_ate_cobranca ?? 0);
      if (!Number.isInteger(mesesLegado) || mesesLegado < 0 || mesesLegado > 12) {
        throw new Error('Os meses grátis devem ser um número inteiro de 0 a 12.');
      }
      const ymd = (value: unknown, campo: string): string | null => {
        const texto = `${value ?? ''}`.trim();
        if (!texto) return null;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) throw new Error(`${campo} inválida.`);
        return texto;
      };
      const inicio = ymd(p.promocao_inicio, 'Data de início');
      const fim = ymd(p.promocao_fim, 'Data de fim');
      if (inicio && fim && fim < inicio) throw new Error('A data de fim não pode ser anterior à de início.');
      const imagem = `${p.promocao_imagem_url ?? ''}`.trim();
      if (imagem && !/^https:\/\//i.test(imagem)) {
        throw new Error('A URL da imagem precisa começar com https://');
      }
      const adminEmail = `${p.updated_by_admin ?? adminRow.email ?? ''}`.trim() || null;
      const { data: settings, error: updErr } = await supabaseAdmin
        .from('admin_billing_settings')
        .update({
          promocao_ativa: ativa,
          promocao_inicio: inicio,
          promocao_fim: fim,
          promocao_nome: nome,
          promocao_desconto_tipo: descontoTipo,
          promocao_desconto_percent: descontoPercent,
          promocao_desconto_reais: descontoReais,
          promocao_meses_ate_cobranca: mesesLegado,
          promocao_cobranca_mes: cobrancaMes,
          promocao_cobranca_ano: cobrancaAno,
          promocao_imagem_url: imagem || null,
          updated_by_admin: adminEmail,
        } as never)
        .eq('id', 1)
        .select('*')
        .maybeSingle();
      if (updErr) {
        if (/promocao_/i.test(updErr.message)) {
          throw new Error(
            'Colunas da promoção ausentes. Rode migration_asaas_promocao_planos.sql, migration_asaas_promocao_inicio_cobranca.sql e migration_asaas_promocao_desconto_reais.sql no Supabase.',
          );
        }
        throw updErr;
      }
      if (!settings) throw new Error('Configuração de cobrança não encontrada (admin_billing_settings id = 1).');
      return new Response(JSON.stringify({ settings }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'upsert_cfop_padrao') {
      const p = body.payload ?? {};
      const codigo = `${p.codigo ?? ''}`.replace(/\D/g, '');
      if (codigo.length < 4 || codigo.length > 10) throw new Error('O CFOP precisa ter de 4 a 10 dígitos.');
      const descricao = `${p.descricao ?? ''}`.trim();
      if (!descricao) throw new Error('Informe a descrição do CFOP.');
      if (descricao.length > 255) throw new Error('A descrição pode ter no máximo 255 caracteres.');
      const ativo = p.ativo !== false;
      const adminEmail = `${p.updated_by_admin ?? adminRow.email ?? ''}`.trim() || null;
      const { data: cfop, error: upsertErr } = await supabaseAdmin
        .from('cfop_codigos_padrao')
        .upsert(
          {
            codigo,
            descricao,
            ativo,
            updated_by_admin: adminEmail,
            updated_at: new Date().toISOString(),
          } as never,
          { onConflict: 'codigo' },
        )
        .select('codigo,descricao,ativo,updated_by_admin,created_at,updated_at')
        .single();
      if (upsertErr) {
        if (/cfop_codigos_padrao|schema cache/i.test(upsertErr.message)) {
          throw new Error('Tabela de CFOP padrão ausente. Rode supabase/sql/cfop_codigos_padrao.sql no Supabase.');
        }
        throw upsertErr;
      }
      return new Response(JSON.stringify({ cfop }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'delete_cfop_padrao') {
      const codigo = `${body.payload?.codigo ?? ''}`.replace(/\D/g, '');
      if (codigo.length < 4 || codigo.length > 10) throw new Error('O CFOP precisa ter de 4 a 10 dígitos.');
      const { data: existente, error: loadErr } = await supabaseAdmin
        .from('cfop_codigos_padrao')
        .select('codigo,descricao,ativo,updated_by_admin,created_at,updated_at')
        .eq('codigo', codigo)
        .maybeSingle();
      if (loadErr) {
        if (/cfop_codigos_padrao|schema cache/i.test(loadErr.message)) {
          throw new Error('Tabela de CFOP padrão ausente. Rode supabase/sql/cfop_codigos_padrao.sql no Supabase.');
        }
        throw loadErr;
      }
      if (!existente) throw new Error('CFOP não encontrado.');
      const { error: delClientesErr } = await supabaseAdmin.from('cfop_codigos').delete().eq('codigo', codigo);
      if (delClientesErr) throw delClientesErr;
      const { error: delPadraoErr } = await supabaseAdmin.from('cfop_codigos_padrao').delete().eq('codigo', codigo);
      if (delPadraoErr) throw delPadraoErr;
      return new Response(JSON.stringify({ ok: true, cfop: existente }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const stripe = new Stripe(stripeSecret, { apiVersion: '2023-10-16' });

    if (body.op === 'list_servicos_contratados') {
      const servicos = await listarServicosContratados(stripe, supabaseAdmin);
      return new Response(JSON.stringify(servicos), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'get_subscription') {
      const subId = body.payload?.stripe_subscription_id as string | undefined;
      if (!subId) throw new Error('stripe_subscription_id obrigatório');
      const subscription = await stripe.subscriptions.retrieve(subId, {
        expand: ['latest_invoice', 'customer'],
      });
      return new Response(JSON.stringify({ subscription }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'gerar_cobranca_pdf') {
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      if (!clienteId) throw new Error('cliente_id obrigatório');

      const { data: assinatura, error: assErr } = await supabaseAdmin
        .from('assinaturas_clientes')
        .select('id, cliente_id, stripe_subscription_id, stripe_customer_id, status')
        .eq('cliente_id', clienteId)
        .order('data_inicio', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (assErr) throw assErr;
      if (!assinatura) throw new Error('Cliente sem assinatura local');

      let subId = `${assinatura.stripe_subscription_id ?? ''}`.trim();
      let customerId = `${assinatura.stripe_customer_id ?? ''}`.trim();

      if (!subId) throw new Error('Assinatura sem stripe_subscription_id — não é possível gerar boleto');

      if (!customerId) {
        const sub = await stripe.subscriptions.retrieve(subId);
        customerId =
          typeof sub.customer === 'string' ? sub.customer : `${sub.customer?.id ?? ''}`.trim();
      }
      if (!customerId) throw new Error('Não foi possível resolver stripe_customer_id');

      const [{ data: clienteRow }, { data: empresaRow }] = await Promise.all([
        supabaseAdmin.from('clientes_azoup').select('cpf').eq('id', clienteId).maybeSingle(),
        supabaseAdmin
          .from('empresas')
          .select('cnpj')
          .eq('cliente_id', clienteId)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle(),
      ]);

      const cpf = (clienteRow as { cpf?: string | null } | null)?.cpf ?? null;
      const cnpj = (empresaRow as { cnpj?: string | null } | null)?.cnpj ?? null;

      await garantirDocumentoFiscalCustomer(stripe, customerId, cpf, cnpj);

      const { invoice, aviso } = await obterOuCriarFaturaParaCobranca(stripe, customerId, subId);
      const cobranca = await montarCobrancaPdfInfo(stripe, invoice, aviso);

      return new Response(JSON.stringify({ cobranca }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'compute_mrr') {
      const [assinaturasRes, clientesRes, cuponsRes] = await Promise.all([
        supabaseAdmin
          .from('assinaturas_clientes')
          .select('id,cliente_id,status,stripe_subscription_id,asaas_subscription_id,valor_mensal_atual')
          .limit(5000),
        supabaseAdmin.from('clientes_azoup').select('id,provedor_pagamento').limit(5000),
        supabaseAdmin
          .from('assinatura_cupons')
          .select(
            'cliente_id,discount_type,discount_value,duration,duration_in_months,ciclos_aplicados,cupom_anual,ativo,criado_em',
          )
          .eq('ativo', true)
          .limit(5000),
      ]);

      if (assinaturasRes.error) throw assinaturasRes.error;
      if (clientesRes.error) throw clientesRes.error;

      const provedorPorCliente = new Map<string, string>();
      for (const cliente of clientesRes.data ?? []) {
        provedorPorCliente.set(`${cliente.id}`, `${cliente.provedor_pagamento ?? ''}`.trim().toLowerCase());
      }

      const cupomPorCliente = new Map<string, CupomMrr>();
      for (const cupom of (cuponsRes.error ? [] : cuponsRes.data ?? []) as CupomMrr[]) {
        if (!cupomAindaVale(cupom)) continue;
        const atual = cupomPorCliente.get(cupom.cliente_id);
        if (!atual || `${cupom.criado_em ?? ''}`.localeCompare(`${atual.criado_em ?? ''}`) > 0) {
          cupomPorCliente.set(cupom.cliente_id, cupom);
        }
      }

      const porCliente = new Map<string, AssinaturaMrr[]>();
      for (const row of (assinaturasRes.data ?? []) as AssinaturaMrr[]) {
        const clienteId = `${row.cliente_id ?? ''}`.trim();
        if (!clienteId) continue;
        const lista = porCliente.get(clienteId) ?? [];
        lista.push(row);
        porCliente.set(clienteId, lista);
      }

      const escolhidas: AssinaturaMrr[] = [];
      for (const [clienteId, rows] of porCliente) {
        const escolhida = escolherAssinaturaAtiva(rows, provedorPorCliente.get(clienteId) ?? '');
        if (escolhida) escolhidas.push(escolhida);
      }

      type ItemResult = {
        id: number | string;
        ok: boolean;
        contar: boolean;
        liquido_centavos: number;
        bruto_centavos: number;
        desconto_centavos: number;
        erro?: string;
      };

      const resultados = await mapInBatches(escolhidas, 6, async (a): Promise<ItemResult> => {
        const clienteId = `${a.cliente_id}`;
        const provedor = provedorPorCliente.get(clienteId) ?? '';
        const fonte = fonteCobranca(a, provedor);
        const cupom = cupomPorCliente.get(clienteId);
        const localCentavos =
          a.valor_mensal_atual != null ? Math.round(Number(a.valor_mensal_atual) * 100) : 0;

        const gravarLiquido = async (liquidoCentavos: number) => {
          const valorReais = centavosParaReais(liquidoCentavos);
          const atual = a.valor_mensal_atual == null ? null : Number(a.valor_mensal_atual);
          if (atual != null && Math.abs(atual - valorReais) < 0.01) return;
          await supabaseAdmin
            .from('assinaturas_clientes')
            .update({
              valor_mensal_atual: valorReais,
              atualizado_em: new Date().toISOString(),
            } as never)
            .eq('id', a.id);
        };

        try {
          if (fonte === 'asaas') {
            const asaasId = `${a.asaas_subscription_id ?? ''}`.trim();
            const remoto = (await asaasRequest('GET', `/subscriptions/${encodeURIComponent(asaasId)}`)) as {
              value?: number | string;
              status?: string;
            };
            const statusAsaas = `${remoto.status ?? ''}`.trim().toUpperCase();
            if (statusAsaas && statusAsaas !== 'ACTIVE') {
              return {
                id: a.id,
                ok: true,
                contar: false,
                liquido_centavos: 0,
                bruto_centavos: 0,
                desconto_centavos: 0,
              };
            }
            const liquido = Math.max(0, Math.round(Number(remoto.value) * 100));
            const desconto = descontoJaInclusoCentavos(liquido, cupom);
            await gravarLiquido(liquido);
            return {
              id: a.id,
              ok: true,
              contar: true,
              liquido_centavos: liquido,
              bruto_centavos: liquido + desconto,
              desconto_centavos: desconto,
            };
          }

          if (fonte === 'stripe') {
            const subId = `${a.stripe_subscription_id ?? ''}`.trim();
            const subscription = await carregarAssinaturaStripeMrr(stripe, subId);
            if (
              subscription.status === 'canceled' ||
              subscription.status === 'incomplete' ||
              subscription.status === 'incomplete_expired'
            ) {
              return {
                id: a.id,
                ok: true,
                contar: false,
                liquido_centavos: 0,
                bruto_centavos: 0,
                desconto_centavos: 0,
              };
            }
            let valores = await mrrDeAssinaturaStripe(stripe, subId, subscription);
            if (valores.desconto_centavos <= 0) {
              const descontoCupom = descontoSobreBrutoCentavos(valores.bruto_centavos, cupom);
              if (descontoCupom > 0) {
                valores = {
                  bruto_centavos: valores.bruto_centavos,
                  desconto_centavos: descontoCupom,
                  liquido_centavos: Math.max(0, valores.bruto_centavos - descontoCupom),
                };
              }
            }
            await gravarLiquido(valores.liquido_centavos);
            return {
              id: a.id,
              ok: true,
              contar: true,
              liquido_centavos: valores.liquido_centavos,
              bruto_centavos: valores.bruto_centavos,
              desconto_centavos: valores.desconto_centavos,
            };
          }

          const desconto = descontoJaInclusoCentavos(localCentavos, cupom);
          return {
            id: a.id,
            ok: true,
            contar: localCentavos > 0,
            liquido_centavos: localCentavos,
            bruto_centavos: localCentavos + desconto,
            desconto_centavos: desconto,
          };
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Falha ao consultar a cobrança';
          const desconto = fonte === 'stripe' ? 0 : descontoJaInclusoCentavos(localCentavos, cupom);
          return {
            id: a.id,
            ok: false,
            contar: localCentavos > 0,
            liquido_centavos: localCentavos,
            bruto_centavos: localCentavos + desconto,
            desconto_centavos: desconto,
            erro: msg,
          };
        }
      });

      let mrr_centavos = 0;
      let mrr_bruto_centavos = 0;
      let desconto_centavos = 0;
      let assinaturas_com_desconto = 0;
      let assinaturas_consultadas = 0;
      let assinaturas_com_erro = 0;

      for (const r of resultados) {
        assinaturas_consultadas += 1;
        if (!r.ok) assinaturas_com_erro += 1;
        if (!r.contar) continue;
        mrr_centavos += r.liquido_centavos;
        mrr_bruto_centavos += r.bruto_centavos;
        desconto_centavos += r.desconto_centavos;
        if (r.desconto_centavos > 0) assinaturas_com_desconto += 1;
      }

      return new Response(
        JSON.stringify({
          mrr_centavos,
          mrr_bruto_centavos,
          desconto_centavos,
          assinaturas_com_desconto,
          assinaturas_consultadas,
          assinaturas_com_erro,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (body.op === 'create_coupon') {
      const p = body.payload ?? {};
      const codigo = `${p.codigo ?? ''}`.trim();
      if (!codigo) throw new Error('Código promocional obrigatório');

      const duration = p.duration as 'once' | 'repeating' | 'forever';
      const couponParams: Stripe.CouponCreateParams = {
        name: (p.nome as string | undefined) ?? codigo,
        duration,
        ...(duration === 'repeating'
          ? { duration_in_months: Number(p.duration_in_months ?? 3) }
          : {}),
      };

      if (p.percent_off != null) {
        couponParams.percent_off = Number(p.percent_off);
      } else if (p.amount_off_centavos != null) {
        couponParams.amount_off = Number(p.amount_off_centavos);
        couponParams.currency = ((p.currency as string | undefined) ?? 'brl').toLowerCase();
      } else {
        throw new Error('Informe percent_off ou amount_off_centavos');
      }

      if (p.max_redemptions != null) couponParams.max_redemptions = Number(p.max_redemptions);
      if (p.redeem_by) {
        const raw = `${p.redeem_by}`.trim();
        const ymd = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
        // Interpreta AAAA-MM-DD como fim do dia em America/Sao_Paulo (23:59:59).
        const redeemAt = ymd
          ? new Date(`${ymd[1]}-${ymd[2]}-${ymd[3]}T23:59:59-03:00`)
          : new Date(raw);
        const redeemByUnix = Math.floor(redeemAt.getTime() / 1000);
        const agoraUnix = Math.floor(Date.now() / 1000);
        if (!Number.isFinite(redeemByUnix) || Number.isNaN(redeemAt.getTime())) {
          throw new Error('Data "Válido até" inválida. Use o formato AAAA-MM-DD.');
        }
        if (redeemByUnix <= agoraUnix) {
          throw new Error(
            'A data "Válido até" precisa ser hoje ou uma data futura (AAAA-MM-DD).',
          );
        }
        couponParams.redeem_by = redeemByUnix;
      }

      const productIds = new Set<string>(
        ((p.aplicavel_product_ids as string[] | undefined) ?? []).filter(Boolean),
      );

      const priceIds = ((p.aplicavel_price_ids as string[] | undefined) ?? []).filter(Boolean);
      for (const priceId of priceIds) {
        const price = await stripe.prices.retrieve(priceId);
        const prod = price.product;
        const prodId = typeof prod === 'string' ? prod : prod?.id;
        if (prodId) productIds.add(prodId);
      }

      if (productIds.size) {
        couponParams.applies_to = { products: [...productIds] };
      }

      const coupon = await stripe.coupons.create(couponParams);

      const promotion_code = await stripe.promotionCodes.create({
        coupon: coupon.id,
        code: codigo,
        max_redemptions: p.max_redemptions != null ? Number(p.max_redemptions) : undefined,
        restrictions: { first_time_transaction: Boolean(p.apenas_novas_assinaturas) },
      });

      return new Response(JSON.stringify({ coupon, promotion_code }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'create_plano') {
      const p = body.payload ?? {};
      const nome = `${p.nome ?? ''}`.trim();
      if (!nome) throw new Error('Nome do plano é obrigatório');

      const isEnterprise = Boolean(p.is_enterprise);
      const temUpgrades = Boolean(p.tem_upgrades);
      const exibirParaClientes = Boolean(p.exibir_para_clientes);
      const requerClienteLogado = Boolean(p.requer_cliente_logado);
      const precoBase = parseNumeroPositivo(p.preco_base_reais, 'Preço mensal', !isEnterprise);
      const usuariosInclusos = parseNumeroPositivo(p.usuarios_inclusos, 'Usuários inclusos');
      const empresasIncluidas = parseNumeroPositivo(p.empresas_incluidas ?? 1, 'Empresas inclusas');
      const armazenamentoGb = parseNumeroPositivo(p.armazenamento_gb, 'Armazenamento (GB)');
      const creditoIa = parseNumeroPositivo(p.credito_ia_mensal ?? 0, 'Crédito IA mensal', false);
      const precoUsuarioAdicional = parseNumeroPositivo(p.preco_usuario_adicional ?? 0, 'Preço usuário adicional', false);
      const precoEmpresaAdicional = parseNumeroPositivo(p.preco_cnpj_adicional ?? 0, 'Preço empresa adicional', false);

      let limiteNfe: number | null = null;
      if (p.limite_nfe_mensal != null && `${p.limite_nfe_mensal}`.trim() !== '') {
        limiteNfe = parseNumeroPositivo(p.limite_nfe_mensal, 'Limite NF-e mensal');
      }

      const limiteEmpresasEnterprise =
        p.limite_empresas_enterprise != null && `${p.limite_empresas_enterprise}`.trim() !== ''
          ? parseNumeroPositivo(p.limite_empresas_enterprise, 'Limite empresas enterprise')
          : 10;

      if (!isEnterprise && precoBase <= 0) {
        throw new Error('Informe um preço mensal maior que zero (ou marque como Enterprise).');
      }

      const descricao = `${p.descricao ?? ''}`.trim() || null;

      let stripeProductId: string | null = null;
      let stripePriceBaseId: string | null = null;
      let stripePriceUsuarioId: string | null = null;
      let stripePriceEmpresaId: string | null = null;

      if (!isEnterprise) {
        const product = await stripe.products.create({
          name: nome,
          description: descricao ?? undefined,
          metadata: { origem: 'painel_adm_azoup' },
        });
        stripeProductId = product.id;

        try {
          const priceBase = await criarPrecoMensalStripe(stripe, product.id, precoBase, {
            tipo: 'base',
          });
          stripePriceBaseId = priceBase?.id ?? null;
          if (!stripePriceBaseId) throw new Error('Falha ao criar preço base no Stripe.');

          if (precoUsuarioAdicional > 0) {
            const priceUsuario = await criarPrecoMensalStripe(stripe, product.id, precoUsuarioAdicional, {
              tipo: 'usuario_adicional',
            });
            stripePriceUsuarioId = priceUsuario?.id ?? null;
          }

          if (temUpgrades && precoEmpresaAdicional > 0) {
            const priceEmpresa = await criarPrecoMensalStripe(stripe, product.id, precoEmpresaAdicional, {
              tipo: 'empresa_adicional',
            });
            stripePriceEmpresaId = priceEmpresa?.id ?? null;
          }
        } catch (stripeErr) {
          await stripe.products.update(product.id, { active: false }).catch(() => undefined);
          throw stripeErr;
        }
      }

      const agora = new Date().toISOString();
      const { data: plano, error: insertErr } = await supabaseAdmin
        .from('planos_assinatura')
        .insert({
          nome,
          descricao,
          preco_base: precoBase,
          usuarios_inclusos: usuariosInclusos,
          empresas_incluidas: empresasIncluidas,
          limite_nfe_mensal: limiteNfe,
          limite_empresas_enterprise: limiteEmpresasEnterprise,
          armazenamento_gb: armazenamentoGb,
          preco_usuario_adicional: precoUsuarioAdicional,
          preco_cnpj_adicional: precoEmpresaAdicional,
          credito_ia_mensal: creditoIa,
          tem_upgrades: temUpgrades,
          is_enterprise: isEnterprise,
          ativo: true,
          exibir_para_clientes: exibirParaClientes,
          requer_cliente_logado: requerClienteLogado,
          stripe_product_id: stripeProductId,
          stripe_price_id_base: stripePriceBaseId,
          stripe_price_id_usuario_adicional: stripePriceUsuarioId,
          stripe_price_id_empresa_adicional: stripePriceEmpresaId,
          criado_em: agora,
          atualizado_em: agora,
        } as never)
        .select('*')
        .single();

      if (insertErr) {
        if (stripeProductId) {
          await stripe.products.update(stripeProductId, { active: false }).catch(() => undefined);
        }
        throw insertErr;
      }

      if (stripeProductId && plano?.id != null) {
        await stripe.products
          .update(stripeProductId, {
            metadata: { origem: 'painel_adm_azoup', plano_id: String(plano.id) },
          })
          .catch(() => undefined);
      }

      return new Response(JSON.stringify({ plano }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'update_plano_exibicao' || body.op === 'update_plano_opcoes') {
      const planoId = Number(body.payload?.plano_id);
      if (!Number.isFinite(planoId) || planoId <= 0) throw new Error('plano_id inválido');

      const p = body.payload ?? {};
      const patch: Record<string, boolean> = {};
      const flagKeys = [
        'exibir_para_clientes',
        'tem_upgrades',
        'is_enterprise',
        'requer_cliente_logado',
      ] as const;

      for (const key of flagKeys) {
        if (p[key] !== undefined) patch[key] = Boolean(p[key]);
      }

      if (!Object.keys(patch).length) {
        throw new Error('Informe ao menos uma opção do plano para atualizar.');
      }

      const { data: plano, error: updErr } = await supabaseAdmin
        .from('planos_assinatura')
        .update({
          ...patch,
          atualizado_em: new Date().toISOString(),
        } as never)
        .eq('id', planoId)
        .select('*')
        .single();

      if (updErr) throw updErr;

      return new Response(JSON.stringify({ plano }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // --- Implantação / créditos de reunião (Asaas avulso) ---
    async function asaasRequest(method: string, path: string, body?: Record<string, unknown>) {
      let key = `${Deno.env.get('ASAAS_API_KEY') ?? ''}`.trim();
      if (
        (key.startsWith("'") && key.endsWith("'")) ||
        (key.startsWith('"') && key.endsWith('"'))
      ) {
        key = key.slice(1, -1).trim();
      }
      if (/^aact_(prod_|hmlg_)?/.test(key)) key = `$${key}`;
      if (!key) throw new Error('ASAAS_API_KEY não configurada na Edge Function.');
      const env = `${Deno.env.get('ASAAS_ENV') ?? 'sandbox'}`.trim().toLowerCase();
      const prod = key.startsWith('$aact_prod_') || key.startsWith('aact_prod_') || env === 'production' || env === 'prod';
      const base = prod ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3';
      const res = await fetch(`${base}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'PainelAzoup/1.0',
          access_token: key,
        },
        body: body == null ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      } catch {
        data = { message: text.slice(0, 300) };
      }
      if (!res.ok) {
        const errors = data.errors as Array<{ description?: string }> | undefined;
        throw new Error(errors?.[0]?.description || `${data.message ?? ''}` || `ASAAS HTTP ${res.status}`);
      }
      return data;
    }

    function urlHttp(valor: unknown): string {
      const texto = `${valor ?? ''}`.trim();
      return /^https?:\/\//i.test(texto) ? texto : '';
    }

    function primeiraUrlHttp(...valores: unknown[]): string {
      for (const valor of valores) {
        const texto = urlHttp(valor);
        if (texto) return texto;
      }
      return '';
    }

    function asaasCheckoutBase(): string {
      const key = `${Deno.env.get('ASAAS_API_KEY') ?? ''}`.trim();
      const env = `${Deno.env.get('ASAAS_ENV') ?? 'sandbox'}`.trim().toLowerCase();
      const prod = key.includes('aact_prod_') || env === 'production' || env === 'prod';
      return prod ? 'https://www.asaas.com' : 'https://sandbox.asaas.com';
    }

    async function urlsDoPagamentoAsaas(payment: Record<string, unknown>) {
      let invoiceUrl = `${payment.invoiceUrl ?? ''}`.trim();
      let bankSlipUrl = `${payment.bankSlipUrl ?? ''}`.trim();
      const paymentId = `${payment.id ?? ''}`.trim();
      if (paymentId && !invoiceUrl) {
        const atual = await asaasRequest('GET', `/payments/${encodeURIComponent(paymentId)}`);
        invoiceUrl = `${atual.invoiceUrl ?? ''}`.trim();
        if (!bankSlipUrl) bankSlipUrl = `${atual.bankSlipUrl ?? ''}`.trim();
      }
      return {
        invoiceUrl: invoiceUrl || null,
        bankSlipUrl: bankSlipUrl || null,
      };
    }

    function asaasPago(status: unknown): boolean {
      const s = `${status ?? ''}`.toUpperCase();
      return s === 'RECEIVED' || s === 'CONFIRMED' || s === 'RECEIVED_IN_CASH';
    }

    /** Data do pagamento no Asaas. paymentDate vem só como dia; o meio-dia em Brasília evita virar o dia anterior. */
    function instantePagamentoAsaas(payment: Record<string, unknown>): string {
      const confirmado = `${payment.confirmedDate ?? payment.creditDate ?? ''}`.trim();
      if (confirmado) {
        const data = new Date(confirmado);
        if (!Number.isNaN(data.getTime())) return data.toISOString();
      }
      const dia = `${payment.paymentDate ?? payment.clientPaymentDate ?? ''}`.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(dia)) return `${dia}T12:00:00-03:00`;
      if (dia) {
        const data = new Date(dia);
        if (!Number.isNaN(data.getTime())) return data.toISOString();
      }
      return new Date().toISOString();
    }

    /** Até 3x, cada parcela com no mínimo R$ 5. Abaixo disso a implantação fica à vista. */
    function parcelasImplantacao(valor: number): number {
      const limite = Math.min(3, Math.floor(valor / 5));
      return limite >= 2 ? limite : 1;
    }

    async function criarCobrancaAvulsaAsaas(params: {
      tipo: string;
      valor: number;
      descricao: string;
      externalReference: string;
      customerId?: string | null;
      parcelar?: boolean;
      nome?: string;
    }): Promise<{ id: string; invoiceUrl: string | null; bankSlipUrl: string | null; status: string | null }> {
      const parcelas = params.parcelar || params.tipo === 'implantacao' ? parcelasImplantacao(params.valor) : 1;
      const nome =
        params.nome ||
        (params.tipo === 'implantacao'
          ? 'Implantação Azoup'
          : params.tipo === 'consultoria'
            ? 'Consultoria Azoup'
            : params.tipo === 'extra'
              ? 'Valor extra Azoup'
              : params.tipo === 'combo'
                ? 'Serviços Azoup'
                : 'Reunião avulsa Azoup');
      // DETACHED + UNDEFINED: o cliente escolhe PIX, boleto ou cartão. O parcelamento vale só para o cartão.
      const corpo: Record<string, unknown> = {
        name: nome,
        description: params.descricao,
        value: params.valor,
        billingType: 'UNDEFINED',
        chargeType: 'DETACHED',
        dueDateLimitDays: 3,
        externalReference: params.externalReference,
        notificationEnabled: true,
        limit: 1,
      };
      if (parcelas >= 2) corpo.maxInstallmentCount = parcelas;
      const link = await asaasRequest('POST', '/paymentLinks', corpo);
      const id = `${link.id ?? ''}`.trim();
      let url = primeiraUrlHttp(link.url, link.invoiceUrl, link.bankSlipUrl, link.paymentLinkUrl);
      if (id && !url) {
        try {
          const atual = await asaasRequest('GET', `/paymentLinks/${encodeURIComponent(id)}`);
          url = primeiraUrlHttp(atual.url, atual.invoiceUrl, atual.bankSlipUrl, atual.paymentLinkUrl);
        } catch {
          url = '';
        }
      }
      if (id && !url) url = `${asaasCheckoutBase()}/c/${id}`;
      if (!id || !url) throw new Error('Asaas não retornou o link de pagamento.');
      return { id, invoiceUrl: url, bankSlipUrl: null, status: 'PENDING' };
    }

    async function localizarPagamentoAsaas(asaasId: string): Promise<Record<string, unknown>> {
      const id = asaasId.trim();
      if (!id) throw new Error('Link sem pagamento no Asaas.');
      if (id.startsWith('pay_')) {
        return await asaasRequest('GET', `/payments/${encodeURIComponent(id)}`);
      }
      const link = await asaasRequest('GET', `/paymentLinks/${encodeURIComponent(id)}`);
      const ref = `${link.externalReference ?? ''}`.trim();
      if (!ref) throw new Error('O link da implantação não tem referência para localizar o pagamento.');
      const listed = await asaasRequest(
        'GET',
        `/payments?externalReference=${encodeURIComponent(ref)}&limit=12`,
      );
      const payments = Array.isArray(listed.data) ? (listed.data as Record<string, unknown>[]) : [];
      const pago = payments.find((item) => asaasPago(item.status));
      if (pago) return pago;
      if (payments[0]) return payments[0];
      throw new Error('Pagamento ainda não confirmado no Asaas. O cliente precisa concluir o link.');
    }

    async function obterPrecosReuniao() {
      const { data } = await supabaseAdmin.from('admin_billing_settings').select('*').limit(1).maybeSingle();
      const row = (data ?? {}) as Record<string, unknown>;
      const precoImplantacao = Number(row.preco_implantacao) > 0 ? Number(row.preco_implantacao) : 1200;
      const qtd = Number(row.reunioes_por_implantacao) > 0 ? Math.floor(Number(row.reunioes_por_implantacao)) : 5;
      const precoAvulsa = Number(row.preco_reuniao_avulsa) > 0 ? Number(row.preco_reuniao_avulsa) : 300;
      return { precoImplantacao, qtd, precoAvulsa };
    }

    function montarCobrancaServicos(payload: Record<string, unknown>, precos: { precoImplantacao: number; qtd: number; precoAvulsa: number }) {
      const aceitos = ['implantacao', 'avulsa', 'consultoria', 'extra'] as const;
      const pedidos = Array.isArray(payload.servicos) ? payload.servicos : payload.tipo ? [payload.tipo] : [];
      const servicos = aceitos.filter((tipo) => pedidos.some((item) => `${item ?? ''}`.trim() === tipo));
      if (!servicos.length) throw new Error('Selecione ao menos um serviço.');
      const quantidade = Math.max(1, Math.floor(Number(payload.quantidade) || 1));
      const PRECO_CONSULTORIA = 4320;
      const HORAS_CONSULTORIA = 24;
      const itens: Array<{ tipo: (typeof aceitos)[number]; quantidade: number; valor: number; horas: number }> = [];
      for (const tipo of servicos) {
        if (tipo === 'implantacao') {
          itens.push({ tipo, quantidade: precos.qtd, valor: precos.precoImplantacao, horas: 0 });
        } else if (tipo === 'avulsa') {
          itens.push({
            tipo,
            quantidade,
            valor: Math.round(quantidade * precos.precoAvulsa * 100) / 100,
            horas: 0,
          });
        } else if (tipo === 'consultoria') {
          itens.push({ tipo, quantidade: 1, valor: PRECO_CONSULTORIA, horas: HORAS_CONSULTORIA });
        } else {
          const valor = Math.round(Number(payload.valor_extra) * 100) / 100;
          if (!Number.isFinite(valor) || valor <= 0) throw new Error('Informe o valor extra.');
          itens.push({ tipo, quantidade: 1, valor, horas: 0 });
        }
      }
      const valor = Math.round(itens.reduce((soma, item) => soma + item.valor, 0) * 100) / 100;
      if (valor < 5) throw new Error('O valor do link precisa ser de pelo menos R$ 5,00.');
      const tipo = itens.length === 1 ? itens[0].tipo : 'combo';
      const parcelar = servicos.includes('implantacao') && !servicos.includes('avulsa') && !servicos.includes('consultoria');
      const partes = itens.map((item) => {
        if (item.tipo === 'implantacao') return `Implantação (${precos.qtd} reuniões)`;
        if (item.tipo === 'avulsa') {
          return `${item.quantidade} ${item.quantidade === 1 ? 'reunião avulsa' : 'reuniões avulsas'}`;
        }
        if (item.tipo === 'consultoria') return `Consultoria ${HORAS_CONSULTORIA}h/mês`;
        return `Valor extra R$ ${item.valor.toFixed(2).replace('.', ',')}`;
      });
      const nome =
        tipo === 'implantacao'
          ? 'Implantação Azoup'
          : tipo === 'consultoria'
            ? 'Consultoria Azoup'
            : tipo === 'extra'
              ? 'Valor extra Azoup'
              : tipo === 'avulsa'
                ? 'Reunião avulsa Azoup'
                : 'Serviços Azoup';
      return {
        itens,
        valor,
        tipo,
        parcelar,
        nome,
        descricao: `${partes.join(' + ')}. Pagamento único, separado da assinatura.`,
        quantidade: itens.find((item) => item.tipo === 'avulsa')?.quantidade ?? 1,
        horas: itens.find((item) => item.tipo === 'consultoria')?.horas ?? 0,
      };
    }

    function itensDoLinkGravado(row: Record<string, unknown>) {
      const gravados = Array.isArray(row.itens) ? row.itens : [];
      const itens = gravados
        .map((item) => {
          const bruto = item as Record<string, unknown>;
          const tipo = `${bruto.tipo ?? ''}`.trim();
          if (!['implantacao', 'avulsa', 'consultoria', 'extra'].includes(tipo)) return null;
          return {
            tipo: tipo as 'implantacao' | 'avulsa' | 'consultoria' | 'extra',
            quantidade: Math.max(1, Math.floor(Number(bruto.quantidade) || 1)),
            horas: Math.max(0, Math.floor(Number(bruto.horas) || 0)),
          };
        })
        .filter((item): item is { tipo: 'implantacao' | 'avulsa' | 'consultoria' | 'extra'; quantidade: number; horas: number } => item != null);
      if (itens.length) return itens;
      const tipo = `${row.tipo ?? ''}`.trim();
      if (tipo === 'extra' || tipo === 'combo') return tipo === 'extra' ? [{ tipo: 'extra' as const, quantidade: 1, horas: 0 }] : [];
      const servico = tipo === 'avulsa' || tipo === 'consultoria' ? tipo : 'implantacao';
      return [{
        tipo: servico as 'implantacao' | 'avulsa' | 'consultoria',
        quantidade: Math.max(1, Math.floor(Number(row.quantidade) || 1)),
        horas: Math.max(0, Math.floor(Number(row.consultoria_horas_mes) || 0)),
      }];
    }

    async function garantirCustomerAsaas(clienteId: string): Promise<{ customerId: string; cliente: Record<string, unknown> }> {
      const { data: cliente, error } = await supabaseAdmin
        .from('clientes_azoup')
        .select('*')
        .eq('id', clienteId)
        .maybeSingle();
      if (error) throw error;
      if (!cliente) throw new Error('Cliente não encontrado.');
      const row = cliente as Record<string, unknown>;
      const existente = `${row.asaas_customer_id ?? ''}`.trim();
      if (existente) return { customerId: existente, cliente: row };

      const email = `${row.email ?? ''}`.trim();
      const nome = `${row.nome ?? row.nome_fantasia ?? row.razao_social ?? email ?? 'Cliente'}`.trim();
      const cpfCnpj = `${row.cpf ?? row.documento ?? ''}`.replace(/\D/g, '');
      if (!email) throw new Error('Cliente sem e-mail — necessário para criar customer no Asaas.');
      const created = await asaasRequest('POST', '/customers', {
        name: nome || 'Cliente',
        email,
        cpfCnpj: cpfCnpj || undefined,
        externalReference: clienteId,
      });
      const customerId = `${created.id ?? ''}`.trim();
      if (!customerId) throw new Error('Asaas não retornou id do customer.');
      const { data: upd, error: updErr } = await supabaseAdmin
        .from('clientes_azoup')
        .update({ asaas_customer_id: customerId, provedor_pagamento: 'asaas' } as never)
        .eq('id', clienteId)
        .select('*')
        .maybeSingle();
      if (updErr) throw updErr;
      return { customerId, cliente: (upd as Record<string, unknown>) ?? { ...row, asaas_customer_id: customerId } };
    }

    async function registrarCredito(params: {
      clienteId: string;
      delta: number;
      motivo: string;
      paymentId?: string | null;
      adminEmail?: string | null;
      observacao?: string | null;
    }) {
      await supabaseAdmin.from('admin_cliente_reuniao_creditos').insert({
        cliente_id: params.clienteId,
        delta: params.delta,
        motivo: params.motivo,
        asaas_payment_id: params.paymentId ?? null,
        admin_email: params.adminEmail ?? null,
        observacao: params.observacao ?? null,
      } as never);
    }

    async function pagamentoJaLiberado(paymentId: string) {
      const { data, error } = await supabaseAdmin
        .from('admin_cliente_reuniao_creditos')
        .select('id')
        .eq('asaas_payment_id', paymentId)
        .limit(1);
      if (error) {
        if (/admin_cliente_reuniao_creditos|schema cache|does not exist/i.test(error.message)) return false;
        throw error;
      }
      return (data?.length ?? 0) > 0;
    }

    async function liberarCreditoPagamento(params: {
      clienteId: string;
      tipo: 'implantacao' | 'avulsa' | 'consultoria';
      paymentId: string;
      quantidade?: number;
      horas?: number;
      adminEmail?: string | null;
      pularTravaPagamento?: boolean;
    }) {
      const precos = await obterPrecosReuniao();
      const { data: cur, error } = await supabaseAdmin
        .from('clientes_azoup')
        .select('*')
        .eq('id', params.clienteId)
        .maybeSingle();
      if (error) throw error;
      if (!cur) throw new Error('Cliente não encontrado.');
      const row = cur as Record<string, unknown>;
      if (!params.pularTravaPagamento && (await pagamentoJaLiberado(params.paymentId))) {
        return { cliente: row, liberado: false };
      }
      const saldoAtual = Math.max(0, Math.floor(Number(row.reunioes_saldo) || 0));
      const patch: Record<string, unknown> = {};
      let delta = 0;
      let motivo = 'liberacao_pagamento';
      let observacao = `Liberação ${params.tipo}`;
      if (params.tipo === 'consultoria') {
        const horas = Math.max(1, Math.floor(Number(params.horas) || 24));
        const horasAtuais = Math.max(0, Math.floor(Number(row.consultoria_horas_mes) || 0));
        const contratos = Math.max(0, Math.floor(Number(row.consultoria_contratos) || 0));
        motivo = 'consultoria';
        observacao = `Consultoria · ${horas}h/mês`;
        patch.consultoria_contratada = true;
        patch.consultoria_horas_mes = horasAtuais + horas;
        patch.consultoria_contratos = contratos + 1;
        patch.consultoria_asaas_payment_id = params.paymentId;
      } else {
        patch.tem_reuniao = true;
        if (params.tipo === 'implantacao') {
          if (row.implantacao_contratada === true) {
            throw new Error('Este cliente já tem implantação contratada.');
          }
          delta = precos.qtd;
          motivo = 'implantacao';
          observacao = `Implantação · ${delta} reuniões`;
          patch.implantacao_contratada = true;
          patch.implantacao_asaas_payment_id = params.paymentId;
        } else {
          delta = Math.max(1, Math.floor(Number(params.quantidade) || 1));
          motivo = 'avulsa';
          observacao = `${delta} ${delta === 1 ? 'reunião avulsa' : 'reuniões avulsas'}`;
          const compradas = Math.max(0, Math.floor(Number(row.reunioes_avulsas_contratadas) || 0));
          patch.reuniao_avulsa_asaas_payment_id = params.paymentId;
          patch.reunioes_avulsas_contratadas = compradas + delta;
        }
        if (row.reunioes_ilimitadas === true) {
          patch.reunioes_ilimitadas = true;
        } else {
          patch.reunioes_ilimitadas = false;
          patch.reunioes_saldo = saldoAtual + delta;
        }
      }
      const { data: upd, error: updErr } = await supabaseAdmin
        .from('clientes_azoup')
        .update(patch as never)
        .eq('id', params.clienteId)
        .select('*')
        .maybeSingle();
      if (updErr) {
        if (/consultoria_|reunioes_avulsas_contratadas/i.test(updErr.message)) {
          throw new Error('Colunas de consultoria ausentes. Rode supabase/sql/migration_cliente_consultoria.sql.');
        }
        throw updErr;
      }
      await registrarCredito({
        clienteId: params.clienteId,
        delta,
        motivo,
        paymentId: params.paymentId,
        adminEmail: params.adminEmail,
        observacao,
      });
      const clienteAtual = (upd as Record<string, unknown>) ?? row;
      if (params.tipo !== 'consultoria' && row.tem_reuniao !== true) {
        await dispararMensagemReuniao(params.clienteId);
      }
      return { cliente: clienteAtual, liberado: true };
    }

    async function motivosDoPagamento(paymentId: string): Promise<Set<string>> {
      const { data, error } = await supabaseAdmin
        .from('admin_cliente_reuniao_creditos')
        .select('motivo')
        .eq('asaas_payment_id', paymentId);
      if (error) {
        if (/admin_cliente_reuniao_creditos|schema cache|does not exist/i.test(error.message)) return new Set();
        throw error;
      }
      return new Set((data ?? []).map((item) => `${(item as { motivo?: string }).motivo ?? ''}`));
    }

    async function registrarPagamentoAdicional(params: {
      clienteId: string;
      tabela: 'admin_cliente_links_pagamento' | 'admin_links_pagamento';
      linkId: string;
      row: Record<string, unknown>;
      payment: Record<string, unknown>;
      paymentIdFallback: string;
      adminEmail: string | null;
    }): Promise<{ liberado: boolean; cliente: Record<string, unknown> }> {
      const pagoId = `${params.payment.id ?? ''}`.trim() || params.paymentIdFallback;
      const itens = itensDoLinkGravado(params.row).filter((item) => item.tipo !== 'extra');
      const motivos = await motivosDoPagamento(pagoId);
      let cliente: Record<string, unknown> = {};
      let liberado = false;
      for (const item of itens) {
        if (motivos.has(item.tipo)) {
          liberado = true;
          continue;
        }
        try {
          const lib = await liberarCreditoPagamento({
            clienteId: params.clienteId,
            tipo: item.tipo,
            paymentId: pagoId,
            quantidade: item.quantidade,
            horas: item.horas,
            adminEmail: params.adminEmail,
            pularTravaPagamento: motivos.size > 0 || itens.length > 1,
          });
          cliente = lib.cliente;
          liberado = liberado || lib.liberado;
          if (lib.liberado) motivos.add(item.tipo);
        } catch (e) {
          const msg = e instanceof Error ? e.message : '';
          if (!/já tem implantação contratada/i.test(msg)) throw e;
        }
      }
      if (!cliente.id) {
        const { data: atual } = await supabaseAdmin.from('clientes_azoup').select('*').eq('id', params.clienteId).maybeSingle();
        cliente = (atual as Record<string, unknown>) ?? {};
      }
      const { error } = await supabaseAdmin
        .from(params.tabela)
        .update({
          status: `${params.payment.status ?? ''}` || null,
          asaas_payment_id: pagoId,
          confirmado_em: instantePagamentoAsaas(params.payment),
        } as never)
        .eq('id', params.linkId);
      if (error) throw error;
      return { liberado, cliente };
    }

    async function aplicarPagamentoAdicionalAsaas(evento: Record<string, unknown>) {
      const nome = `${evento.event ?? ''}`.trim();
      const aceito = nome === 'PAYMENT_RECEIVED' || nome === 'PAYMENT_CONFIRMED' || nome === 'PAYMENT_RECEIVED_IN_CASH';
      const payment = (evento.payment ?? {}) as Record<string, unknown>;
      const ref = `${payment.externalReference ?? ''}`.trim();
      if (!aceito || !asaasPago(payment.status) || !ref.startsWith('painel_')) {
        return { ok: true, ignorado: true };
      }
      const partes = /^painel_(implantacao|avulsa|consultoria|extra|combo)_([0-9a-f-]{36})/i.exec(ref);
      const tipoRef = ['avulsa', 'consultoria', 'extra', 'combo', 'implantacao'].includes(`${partes?.[1] ?? ''}`.toLowerCase())
        ? `${partes?.[1] ?? ''}`.toLowerCase()
        : '';
      const idRef = `${partes?.[2] ?? ''}`.trim();
      const idsBusca = [`${payment.paymentLink ?? ''}`.trim(), `${payment.id ?? ''}`.trim()].filter(Boolean);

      async function acharLink(tabela: 'admin_cliente_links_pagamento' | 'admin_links_pagamento') {
        for (const idAsaas of idsBusca) {
          const { data, error } = await supabaseAdmin.from(tabela).select('*').eq('asaas_payment_id', idAsaas).limit(1);
          if (error) throw error;
          if (data?.[0]) return data[0] as Record<string, unknown>;
        }
        if (!idRef || !tipoRef) return null;
        const coluna = tabela === 'admin_cliente_links_pagamento' ? 'cliente_id' : 'pre_cadastro_id';
        const { data, error } = await supabaseAdmin
          .from(tabela)
          .select('*')
          .eq(coluna, idRef)
          .eq('tipo', tipoRef)
          .is('confirmado_em', null)
          .order('criado_em', { ascending: false })
          .limit(1);
        if (error) throw error;
        return (data?.[0] as Record<string, unknown> | undefined) ?? null;
      }

      let tabela: 'admin_cliente_links_pagamento' | 'admin_links_pagamento' = 'admin_cliente_links_pagamento';
      let row = await acharLink(tabela);
      if (!row) {
        tabela = 'admin_links_pagamento';
        row = await acharLink(tabela);
      }
      if (!row) return { ok: true, ignorado: true };
      if (`${row.confirmado_em ?? ''}`.trim()) return { ok: true, ja_confirmado: true };

      let clienteId = tabela === 'admin_cliente_links_pagamento' ? `${row.cliente_id ?? ''}`.trim() : '';
      if (!clienteId) {
        const preId = `${row.pre_cadastro_id ?? idRef}`.trim();
        const { data: convite, error } = await supabaseAdmin
          .from('admin_pre_cadastros')
          .select('cliente_id')
          .eq('id', preId)
          .maybeSingle();
        if (error) throw error;
        clienteId = `${(convite as { cliente_id?: string } | null)?.cliente_id ?? ''}`.trim();
      }
      if (!clienteId) return { ok: true, aguardando_cliente: true };

      const lib = await registrarPagamentoAdicional({
        clienteId,
        tabela,
        linkId: `${row.id ?? ''}`.trim(),
        row,
        payment,
        paymentIdFallback: `${payment.id ?? row.asaas_payment_id ?? ''}`.trim(),
        adminEmail: 'asaas-webhook',
      });
      return { ok: true, liberado: lib.liberado, tipo: `${row.tipo ?? tipoRef}`, cliente_id: clienteId };
    }

    async function dispararMensagemReuniao(clienteId: string) {
      try {
        const secret = Deno.env.get('DIGISAC_WEBHOOK_SECRET')?.trim() ?? '';
        const base = `${Deno.env.get('SUPABASE_URL') ?? ''}`.trim().replace(/\/$/, '');
        if (!secret || !base || !clienteId) return;
        await fetch(`${base}/functions/v1/digisac-boas-vindas`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-webhook-secret': secret,
          },
          body: JSON.stringify({
            type: 'REUNIAO',
            table: 'clientes_azoup',
            record: { id: clienteId },
          }),
        });
      } catch (erro) {
        console.error('[admin-stripe] mensagem reuniao', erro instanceof Error ? erro.message : erro);
      }
    }

    if (body.op === 'definir_tem_reuniao') {
      if (!['owner', 'manager'].includes(`${adminRow.role}`)) {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      if (!clienteId) throw new Error('Cliente inválido.');
      const tem = body.payload?.tem_reuniao === true;
      const { data: antes } = await supabaseAdmin
        .from('clientes_azoup')
        .select('tem_reuniao')
        .eq('id', clienteId)
        .maybeSingle();
      const jaTinha = (antes as { tem_reuniao?: boolean } | null)?.tem_reuniao === true;
      const { data, error } = await supabaseAdmin
        .from('clientes_azoup')
        .update({ tem_reuniao: tem } as never)
        .eq('id', clienteId)
        .select('*')
        .maybeSingle();
      if (error) {
        if (/tem_reuniao/i.test(error.message)) {
          throw new Error('Coluna tem_reuniao ausente. Rode migration_cliente_implantacao_reunioes.sql.');
        }
        throw error;
      }
      if (!data) throw new Error('Cliente não encontrado.');
      if (tem && !jaTinha) await dispararMensagemReuniao(clienteId);
      return new Response(JSON.stringify({ cliente: data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'baixar_credito_reuniao') {
      if (!['owner', 'manager'].includes(`${adminRow.role}`)) {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      if (!clienteId) throw new Error('Cliente inválido.');
      const { data: cur, error } = await supabaseAdmin.from('clientes_azoup').select('*').eq('id', clienteId).maybeSingle();
      if (error) throw error;
      if (!cur) throw new Error('Cliente não encontrado.');
      const row = cur as Record<string, unknown>;
      if (row.reunioes_ilimitadas === true) {
        throw new Error('Cliente com reuniões ilimitadas — não há crédito para baixar.');
      }
      const saldo = Math.max(0, Math.floor(Number(row.reunioes_saldo) || 0));
      if (saldo < 1) throw new Error('Saldo de reuniões insuficiente.');
      const adminEmail = `${body.payload?.updated_by_admin ?? adminRow.email ?? ''}`.trim() || null;
      const { data: upd, error: updErr } = await supabaseAdmin
        .from('clientes_azoup')
        .update({ reunioes_saldo: saldo - 1 } as never)
        .eq('id', clienteId)
        .select('*')
        .maybeSingle();
      if (updErr) throw updErr;
      await registrarCredito({
        clienteId,
        delta: -1,
        motivo: 'baixa_manual',
        adminEmail,
        observacao: `${body.payload?.observacao ?? ''}`.trim() || 'Baixa manual de 1 reunião',
      });
      return new Response(JSON.stringify({ cliente: upd }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'criar_cobranca_implantacao' || body.op === 'criar_cobranca_reuniao_avulsa') {
      if (!['owner', 'manager'].includes(`${adminRow.role}`)) {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      if (!clienteId) throw new Error('Cliente inválido.');
      const tipo = body.op === 'criar_cobranca_implantacao' ? 'implantacao' : 'avulsa';
      const precos = await obterPrecosReuniao();
      const valor = tipo === 'implantacao' ? precos.precoImplantacao : precos.precoAvulsa;
      const billingTypeRaw = `${body.payload?.billing_type ?? 'BOLETO'}`.trim().toUpperCase();
      const billingType =
        billingTypeRaw === 'PIX' || billingTypeRaw === 'CREDIT_CARD' ? billingTypeRaw : 'BOLETO';
      const { customerId, cliente } = await garantirCustomerAsaas(clienteId);
      if (tipo === 'implantacao' && cliente.implantacao_contratada === true) {
        throw new Error('Este cliente já tem implantação contratada.');
      }
      const due = new Date();
      due.setDate(due.getDate() + 3);
      const dueDate = due.toISOString().slice(0, 10);
      const payment = await asaasRequest('POST', '/payments', {
        customer: customerId,
        billingType,
        value: valor,
        dueDate,
        description:
          tipo === 'implantacao'
            ? `Implantação Azoup (${precos.qtd} reuniões)`
            : 'Reunião avulsa Azoup',
        externalReference: `painel_${tipo}_${clienteId}`,
      });
      const paymentId = `${payment.id ?? ''}`.trim();
      if (!paymentId) throw new Error('Asaas não retornou id do pagamento.');
      const patch: Record<string, unknown> =
        tipo === 'implantacao'
          ? { implantacao_asaas_payment_id: paymentId }
          : { reuniao_avulsa_asaas_payment_id: paymentId };
      const { data: upd } = await supabaseAdmin
        .from('clientes_azoup')
        .update(patch as never)
        .eq('id', clienteId)
        .select('*')
        .maybeSingle();

      if (asaasPago(payment.status)) {
        const lib = await liberarCreditoPagamento({
          clienteId,
          tipo,
          paymentId,
          adminEmail: `${body.payload?.updated_by_admin ?? adminRow.email ?? ''}`.trim() || null,
        });
        return new Response(
          JSON.stringify({
            payment_id: paymentId,
            status: payment.status,
            invoice_url: payment.invoiceUrl ?? null,
            bank_slip_url: payment.bankSlipUrl ?? null,
            value: valor,
            cliente: lib.cliente,
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      return new Response(
        JSON.stringify({
          payment_id: paymentId,
          status: payment.status,
          invoice_url: payment.invoiceUrl ?? null,
          bank_slip_url: payment.bankSlipUrl ?? null,
          value: valor,
          cliente: upd ?? cliente,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (body.op === 'criar_link_pagamento_extra') {
      if (!['owner', 'manager'].includes(`${adminRow.role}`)) {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const preId = `${body.payload?.pre_cadastro_id ?? ''}`.trim();
      if (!preId) throw new Error('Convite inválido.');
      const { data: convite, error: conviteErro } = await supabaseAdmin
        .from('admin_pre_cadastros')
        .select('id,email,nome_dono,razao_social,nome_fantasia,cnpj,cpf')
        .eq('id', preId)
        .maybeSingle();
      if (conviteErro) throw conviteErro;
      if (!convite) throw new Error('Convite não encontrado.');
      const precos = await obterPrecosReuniao();
      const cobrancaMontada = montarCobrancaServicos(body.payload ?? {}, precos);
      const { tipo, valor, descricao, nome, parcelar, quantidade, horas, itens } = cobrancaMontada;
      const email = `${convite.email ?? ''}`.trim();
      if (!email) throw new Error('Convite sem e-mail — necessário para o link de pagamento.');
      const refCliente = `precadastro_${preId}`;
      const busca = await asaasRequest(
        'GET',
        `/customers?externalReference=${encodeURIComponent(refCliente)}&limit=1`,
      );
      const lista = Array.isArray(busca.data) ? busca.data : [];
      let customerId = `${lista[0]?.id ?? ''}`.trim();
      if (!customerId) {
        const nome = `${convite.razao_social || convite.nome_fantasia || convite.nome_dono || email}`.trim();
        const documento = `${convite.cnpj || convite.cpf || ''}`.replace(/\D/g, '');
        try {
          const created = await asaasRequest('POST', '/customers', {
            name: nome || 'Cliente',
            email,
            cpfCnpj: documento || undefined,
            externalReference: refCliente,
          });
          customerId = `${created.id ?? ''}`.trim();
        } catch (erroCliente) {
          const porEmail = await asaasRequest(
            'GET',
            `/customers?email=${encodeURIComponent(email)}&limit=1`,
          );
          const achados = Array.isArray(porEmail.data) ? porEmail.data : [];
          customerId = `${achados[0]?.id ?? ''}`.trim();
          if (!customerId) throw erroCliente;
        }
      }
      if (!customerId && tipo !== 'implantacao') throw new Error('Asaas não retornou o cliente do link.');
      const cobranca = await criarCobrancaAvulsaAsaas({
        tipo,
        valor,
        descricao,
        nome,
        parcelar,
        externalReference: `painel_${tipo}_${preId}_${Date.now()}`,
        customerId,
      });
      const paymentId = cobranca.id;
      const invoiceUrl = cobranca.invoiceUrl;
      const bankSlipUrl = cobranca.bankSlipUrl;
      const { data: gravado, error: gravaErro } = await supabaseAdmin
        .from('admin_links_pagamento')
        .insert({
          pre_cadastro_id: preId,
          tipo,
          quantidade,
          valor,
          consultoria_horas_mes: horas,
          itens: itens.length > 1 ? itens : null,
          asaas_payment_id: paymentId,
          invoice_url: invoiceUrl,
          bank_slip_url: bankSlipUrl,
          status: cobranca.status,
          criado_por_admin: `${body.payload?.updated_by_admin ?? adminRow.email ?? ''}`.trim() || null,
        } as never)
        .select('*')
        .maybeSingle();
      if (gravaErro) throw gravaErro;
      return new Response(
        JSON.stringify({
          id: gravado?.id ?? null,
          payment_id: paymentId,
          invoice_url: invoiceUrl,
          bank_slip_url: bankSlipUrl,
          status: cobranca.status,
          tipo,
          quantidade,
          valor,
          consultoria_horas_mes: horas,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (body.op === 'criar_link_pagamento_cliente') {
      if (!['owner', 'manager'].includes(`${adminRow.role}`)) {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      if (!clienteId) throw new Error('Cliente inválido.');
      const precos = await obterPrecosReuniao();
      const cobrancaMontada = montarCobrancaServicos(body.payload ?? {}, precos);
      const { tipo, valor, descricao, nome, parcelar, quantidade, horas, itens } = cobrancaMontada;
      const { customerId, cliente } = await garantirCustomerAsaas(clienteId);
      if (itens.some((item) => item.tipo === 'implantacao') && cliente.implantacao_contratada === true) {
        throw new Error('Este cliente já tem implantação contratada.');
      }
      const cobranca = await criarCobrancaAvulsaAsaas({
        tipo,
        valor,
        descricao,
        nome,
        parcelar,
        externalReference: `painel_${tipo}_${clienteId}_${Date.now()}`,
        customerId,
      });
      const paymentId = cobranca.id;
      const invoiceUrl = cobranca.invoiceUrl;
      const bankSlipUrl = cobranca.bankSlipUrl;
      const pago = asaasPago(cobranca.status);
      const adminEmail = `${body.payload?.updated_by_admin ?? adminRow.email ?? ''}`.trim() || null;
      const { data: gravado, error: gravaErro } = await supabaseAdmin
        .from('admin_cliente_links_pagamento')
        .insert({
          cliente_id: clienteId,
          tipo,
          quantidade,
          valor,
          consultoria_horas_mes: horas,
          itens: itens.length > 1 ? itens : null,
          asaas_payment_id: paymentId,
          invoice_url: invoiceUrl,
          bank_slip_url: bankSlipUrl,
          status: cobranca.status,
          confirmado_em: null,
          criado_por_admin: adminEmail,
        } as never)
        .select('*')
        .maybeSingle();
      if (gravaErro) {
        if (/admin_cliente_links_pagamento|schema cache|does not exist/i.test(gravaErro.message)) {
          throw new Error('Tabela de links ausente. Rode supabase/sql/migration_cliente_consultoria.sql.');
        }
        throw gravaErro;
      }
      let clienteAtual = cliente;
      let liberado = false;
      if (pago) {
        const lib = await liberarCreditoPagamento({
          clienteId,
          tipo,
          paymentId,
          quantidade,
          horas,
          adminEmail,
        });
        clienteAtual = lib.cliente;
        liberado = lib.liberado;
        if (gravado?.id) {
          await supabaseAdmin
            .from('admin_cliente_links_pagamento')
            .update({ confirmado_em: new Date().toISOString() } as never)
            .eq('id', gravado.id);
        }
      }
      return new Response(
        JSON.stringify({
          id: gravado?.id ?? null,
          payment_id: paymentId,
          invoice_url: invoiceUrl,
          bank_slip_url: bankSlipUrl,
          status: cobranca.status,
          tipo,
          quantidade,
          valor,
          consultoria_horas_mes: horas,
          liberado,
          cliente: clienteAtual,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    async function localizarLinkAdicionalCliente(clienteId: string, linkId: string): Promise<{
      tabela: 'admin_cliente_links_pagamento' | 'admin_links_pagamento';
      row: Record<string, unknown>;
    } | null> {
      const { data: daFicha, error: erroFicha } = await supabaseAdmin
        .from('admin_cliente_links_pagamento')
        .select('*')
        .eq('id', linkId)
        .eq('cliente_id', clienteId)
        .maybeSingle();
      if (erroFicha) throw erroFicha;
      if (daFicha) return { tabela: 'admin_cliente_links_pagamento', row: daFicha as Record<string, unknown> };

      const { data: doConvite, error: erroConvite } = await supabaseAdmin
        .from('admin_links_pagamento')
        .select('*')
        .eq('id', linkId)
        .maybeSingle();
      if (erroConvite) throw erroConvite;
      if (!doConvite) return null;
      const preId = `${(doConvite as { pre_cadastro_id?: string }).pre_cadastro_id ?? ''}`.trim();
      if (!preId) return null;
      const { data: convite, error: erroPre } = await supabaseAdmin
        .from('admin_pre_cadastros')
        .select('id,cliente_id')
        .eq('id', preId)
        .maybeSingle();
      if (erroPre) throw erroPre;
      if (`${(convite as { cliente_id?: string } | null)?.cliente_id ?? ''}` !== clienteId) return null;
      return { tabela: 'admin_links_pagamento', row: doConvite as Record<string, unknown> };
    }

    if (body.op === 'sincronizar_adicionais_cliente') {
      if (!['owner', 'manager'].includes(`${adminRow.role}`)) {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      if (!clienteId) throw new Error('Cliente inválido.');
      const adminEmail = `${body.payload?.updated_by_admin ?? adminRow.email ?? ''}`.trim() || null;
      const pendentes: Array<{ tabela: 'admin_cliente_links_pagamento' | 'admin_links_pagamento'; row: Record<string, unknown> }> = [];
      const { data: linksFicha, error: erroFicha } = await supabaseAdmin
        .from('admin_cliente_links_pagamento')
        .select('*')
        .eq('cliente_id', clienteId)
        .is('confirmado_em', null);
      if (erroFicha && !/admin_cliente_links_pagamento|schema cache|does not exist/i.test(erroFicha.message)) throw erroFicha;
      for (const row of linksFicha ?? []) pendentes.push({ tabela: 'admin_cliente_links_pagamento', row: row as Record<string, unknown> });

      const { data: convites, error: erroConvites } = await supabaseAdmin
        .from('admin_pre_cadastros')
        .select('id')
        .eq('cliente_id', clienteId);
      if (erroConvites) throw erroConvites;
      const preIds = (convites ?? []).map((item) => `${(item as { id?: string }).id ?? ''}`.trim()).filter(Boolean);
      if (preIds.length) {
        const { data: linksConvite, error: erroLinks } = await supabaseAdmin
          .from('admin_links_pagamento')
          .select('*')
          .in('pre_cadastro_id', preIds)
          .is('confirmado_em', null);
        if (erroLinks && !/confirmado_em|schema cache|does not exist/i.test(erroLinks.message)) throw erroLinks;
        for (const row of linksConvite ?? []) pendentes.push({ tabela: 'admin_links_pagamento', row: row as Record<string, unknown> });
      }

      let atualizados = 0;
      for (const item of pendentes) {
        const paymentId = `${item.row.asaas_payment_id ?? ''}`.trim();
        if (!paymentId) continue;
        try {
          const payment = await localizarPagamentoAsaas(paymentId);
          if (!asaasPago(payment.status)) continue;
          await registrarPagamentoAdicional({
            clienteId,
            tabela: item.tabela,
            linkId: `${item.row.id ?? ''}`.trim(),
            row: item.row,
            payment,
            paymentIdFallback: paymentId,
            adminEmail,
          });
          atualizados += 1;
        } catch {
          // Link ainda sem cobrança paga no Asaas.
        }
      }
      const { data: cliente } = await supabaseAdmin.from('clientes_azoup').select('*').eq('id', clienteId).maybeSingle();
      return new Response(JSON.stringify({ atualizados, cliente: cliente ?? null }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'confirmar_link_pagamento_cliente') {
      if (!['owner', 'manager'].includes(`${adminRow.role}`)) {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      const linkId = `${body.payload?.link_id ?? ''}`.trim();
      if (!clienteId || !linkId) throw new Error('Cliente ou link inválido.');
      const encontrado = await localizarLinkAdicionalCliente(clienteId, linkId);
      if (!encontrado) throw new Error('Link de pagamento não encontrado.');
      const row = encontrado.row;
      const paymentId = `${row.asaas_payment_id ?? ''}`.trim();
      if (!paymentId) throw new Error('Link sem pagamento no Asaas.');
      if (`${row.confirmado_em ?? ''}`.trim()) {
        const { data: atual } = await supabaseAdmin.from('clientes_azoup').select('*').eq('id', clienteId).maybeSingle();
        return new Response(JSON.stringify({ cliente: atual, liberado: false, link: row }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const payment = await localizarPagamentoAsaas(paymentId);
      if (!asaasPago(payment.status)) {
        throw new Error(`Pagamento ainda não confirmado no Asaas (status: ${payment.status ?? '—'}).`);
      }
      const adminEmail = `${body.payload?.updated_by_admin ?? adminRow.email ?? ''}`.trim() || null;
      const lib = await registrarPagamentoAdicional({
        clienteId,
        tabela: encontrado.tabela,
        linkId,
        row,
        payment,
        paymentIdFallback: paymentId,
        adminEmail,
      });
      return new Response(JSON.stringify({ cliente: lib.cliente, liberado: lib.liberado }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.op === 'confirmar_pagamento_reuniao') {
      if (!['owner', 'manager'].includes(`${adminRow.role}`)) {
        return new Response(JSON.stringify({ error: 'Permissão negada' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const clienteId = `${body.payload?.cliente_id ?? ''}`.trim();
      const paymentId = `${body.payload?.payment_id ?? ''}`.trim();
      const tipoRaw = `${body.payload?.tipo ?? ''}`.trim();
      const tipo = tipoRaw === 'avulsa' || tipoRaw === 'consultoria' ? tipoRaw : 'implantacao';
      if (!clienteId || !paymentId) throw new Error('Cliente ou pagamento inválido.');
      const payment = await localizarPagamentoAsaas(paymentId);
      const pagoId = `${payment.id ?? ''}`.trim() || paymentId;
      if (!asaasPago(payment.status)) {
        throw new Error(`Pagamento ainda não confirmado no Asaas (status: ${payment.status ?? '—'}).`);
      }
      const lib = await liberarCreditoPagamento({
        clienteId,
        tipo,
        paymentId: pagoId,
        quantidade: Math.max(1, Math.floor(Number(body.payload?.quantidade) || 1)),
        horas: Math.max(0, Math.floor(Number(body.payload?.horas) || 0)) || undefined,
        adminEmail: `${body.payload?.updated_by_admin ?? adminRow.email ?? ''}`.trim() || null,
      });
      return new Response(JSON.stringify({ cliente: lib.cliente, liberado: lib.liberado }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Operação desconhecida' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Erro interno';
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
