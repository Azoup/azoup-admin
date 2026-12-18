import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { EscolhaPagamentoExtra } from '@/components/billing/EscolhaPagamentoExtra';

import { FormCheckbox } from '@/components/ui/FormCheckbox';
import { FormField } from '@/components/ui/FormField';
import { FormInput } from '@/components/ui/FormInput';
import { BackLink } from '@/components/ui/BackLink';
import { EnviarMensagemProntaModal } from '@/components/ui/EnviarMensagemProntaModal';
import { PageHeader } from '@/components/ui/PageHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { Screen } from '@/components/ui/Screen';
import { ScreenCard } from '@/components/ui/ScreenCard';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/Themed';
import { HistoricoClienteTela } from '@/app/(tabs)/acompanhamento';
import { useAdminAuth } from '@/src/contexts/AdminAuthContext';
import { useTheme } from '@/src/contexts/ThemeContext';
import { registrarAuditoria } from '@/src/services/audit';
import {
  montarVisaoCliente,
  parseLimitesFormulario,
  resolverLimitesEfetivos,
  upsertLimitesOverride,
} from '@/src/services/repos/clientes-repo';
import {
  clientePrecisaChamar,
  congelarCliente,
  descongelarCliente,
} from '@/src/services/repos/congelamento-repo';
import { carregarAcompanhamentoClientes } from '@/src/services/repos/acompanhamento-repo';
import { buscarEnvioDigisac } from '@/src/services/repos/digisac-boas-vindas-repo';
import { obterBillingSettings } from '@/src/services/repos/billing-repo';
import {
  baixarUmaReuniao,
  atualizarTemReuniaoCliente,
  confirmarLinkPagamentoCliente,
  confirmarPagamentoReuniao,
  criarLinkPagamentoCliente,
  linkPagamentoClienteConfirmado,
  listarHistoricoCreditosReuniao,
  listarLinksPagamentoCliente,
  listarLinksPagamentoConviteDoCliente,
  precosImplantacaoDeSettings,
  resumoAdicionaisNaFicha,
  rotuloLinkPagamentoServicos,
  sincronizarAdicionaisCliente,
  rotuloSaldoReunioes,
  type LinkPagamentoCliente,
  type ServicoLinkPagamento,
} from '@/src/services/repos/implantacao-reunioes-repo';
import { HORAS_CONSULTORIA_MES, PRECO_CONSULTORIA } from '@/src/constants/implantacao-reunioes';
import {
  gerarCobrancaPdfViaFunction,
  obterAssinaturaStripe,
  obterCobrancaClienteViaFunction,
  listarServicosStripeContratados,
  nomesServicosContratados,
  type GerarCobrancaPdfResponse,
} from '@/src/services/stripe-admin-api';
import { enriquecerAcompanhamentoCliente, type AcompanhamentoCliente } from '@/src/utils/acompanhamento';
import type { ClienteAzoupAdminView } from '@/src/types/azoup';
import { dataCancelamentoAssinatura, dataVencimentoInadimplencia, rotuloStatusAssinatura } from '@/src/utils/assinatura-status';
import { copiarTexto } from '@/src/utils/copiar-texto';
import {
  isAssinaturaAvulso,
  isClienteAsaas,
  listarModulosContratados,
  rotuloBillingType,
  rotuloCicloCobranca,
  rotuloCupomAssinatura,
  rotuloModuloCobranca,
  rotuloPacoteAssinatura,
  rotuloPromocaoResumo,
  rotuloProvedor,
  temPromocaoAssinatura,
} from '@/src/utils/assinatura-asaas';
import {
  dataHojeBrasil,
  formatBRLFromCentavos,
  formatBRLFromReais,
  formatDataHoraBrasil,
  formatDateBR,
  formatDateTimeBR,
  formatYmdBR,
  parseReaisBR,
} from '@/src/utils/format';

function clienteParaAcompanhamento(data: ClienteAzoupAdminView): AcompanhamentoCliente {
  const nome = data.nome?.trim() || data.nome_fantasia?.trim() || data.email?.trim() || 'Cliente';
  return enriquecerAcompanhamentoCliente({
    id: data.id,
    nome,
    email: data.email,
    telefone: data.telefone,
    celular: data.celular,
    created_at: data.created_at,
    empresa_nome: data.empresa_matriz_nome,
    empresa_cnpj: data.empresa_matriz_cnpj,
    produtos: Number(data.metricas_uso?.produtos_cadastrados) || 0,
    vendas: Number(data.metricas_uso?.vendas) || 0,
    ordens_producao: Number(data.metricas_uso?.ordens_producao) || 0,
    clientes_cadastrados: 0,
    fornecedores_cadastrados: 0,
    plano_id: data.assinatura?.plano_id != null ? String(data.assinatura.plano_id) : null,
    plano_nome: data.plano?.nome ?? null,
    assinatura_status: data.assinatura?.status ?? null,
    trial_fim: data.assinatura?.trial_fim ?? null,
    data_inicio: data.assinatura?.data_inicio ?? null,
    data_renovacao: data.assinatura?.data_proxima_cobranca ?? null,
    valor_mensal_atual: data.assinatura?.valor_mensal_atual != null ? Number(data.assinatura.valor_mensal_atual) : null,
    coluna: 'fila_espera',
  });
}

export default function ClientDetailScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => getStyles(theme), [theme]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { adminProfile, canEditLimits, canAccessScreen, session } = useAdminAuth();
  const [aba, setAba] = useState<'cliente' | 'acompanhamento'>('cliente');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['cliente_azoup_admin', id],
    queryFn: () => montarVisaoCliente(id),
    enabled: Boolean(id),
  });

  const acompQ = useQuery({
    queryKey: ['acompanhamento_clientes'],
    queryFn: carregarAcompanhamentoClientes,
    enabled: aba === 'acompanhamento' && canAccessScreen('acompanhamento') && Boolean(id),
  });

  const digisacQ = useQuery({
    queryKey: ['admin_digisac_envio', id],
    queryFn: () => buscarEnvioDigisac(id),
    enabled: Boolean(id),
  });

  const creditosReuniaoQ = useQuery({
    queryKey: ['admin_cliente_reuniao_creditos', id],
    queryFn: () => listarHistoricoCreditosReuniao(id),
    enabled: Boolean(id),
  });

  const syncAdicionaisQ = useQuery({
    queryKey: ['sincronizar_adicionais_cliente', id],
    queryFn: () =>
      sincronizarAdicionaisCliente({
        clienteId: `${id}`,
        adminEmail: adminProfile?.email ?? session?.user?.email ?? null,
      }),
    enabled: Boolean(id) && canEditLimits,
    staleTime: 20_000,
    retry: false,
    refetchOnWindowFocus: true,
  });
  const adicionaisConsultados = !canEditLimits || syncAdicionaisQ.isFetched || syncAdicionaisQ.isError;

  const linksClienteQ = useQuery({
    queryKey: ['admin_cliente_links_pagamento', id],
    queryFn: () => listarLinksPagamentoCliente(id),
    enabled: Boolean(id) && adicionaisConsultados,
  });

  const linksConviteQ = useQuery({
    queryKey: ['admin_cliente_links_convite', id],
    queryFn: () => listarLinksPagamentoConviteDoCliente(id),
    enabled: Boolean(id) && adicionaisConsultados,
  });

  const settingsBillingQ = useQuery({
    queryKey: ['admin_billing_settings'],
    queryFn: obterBillingSettings,
    staleTime: 5 * 60_000,
  });
  const precosReuniao = useMemo(() => precosImplantacaoDeSettings(settingsBillingQ.data), [settingsBillingQ.data]);

  const clienteAsaas = isClienteAsaas(data);
  const assinaturaAvulso = isAssinaturaAvulso(data?.assinatura);

  const servicosQ = useQuery({
    queryKey: ['stripe_servicos_contratados'],
    queryFn: listarServicosStripeContratados,
    staleTime: 5 * 60_000,
    enabled: Boolean(id) && !clienteAsaas,
  });

  const cobrancaQ = useQuery({
    queryKey: ['admin_cliente_cobranca', id],
    queryFn: () => obterCobrancaClienteViaFunction({ cliente_id: id }),
    enabled: Boolean(id) && !clienteAsaas,
  });

  const efetivos = useMemo(() => (data ? resolverLimitesEfetivos(data) : null), [data]);

  const clienteAcomp = useMemo(() => {
    if (!data) return null;
    const doQuadro = (acompQ.data?.clientes ?? []).find((item) => item.id === id);
    if (doQuadro) return doQuadro;
    if (acompQ.isLoading || !acompQ.data) return null;
    return clienteParaAcompanhamento(data);
  }, [acompQ.data, acompQ.isLoading, data, id]);

  const [limU, setLimU] = useState('');
  const [limS, setLimS] = useState('');
  const [limT, setLimT] = useState('');
  const [motivo, setMotivo] = useState('');
  const [stripeJson, setStripeJson] = useState<string | null>(null);
  const [saveHint, setSaveHint] = useState<string | null>(null);
  const [dataRetorno, setDataRetorno] = useState('');
  const [obsCongelar, setObsCongelar] = useState('');
  const [congelarErro, setCongelarErro] = useState<string | null>(null);
  const [cobrancaPdf, setCobrancaPdf] = useState<GerarCobrancaPdfResponse['cobranca'] | null>(null);
  const [cobrancaPdfErro, setCobrancaPdfErro] = useState<string | null>(null);
  const [copiaHint, setCopiaHint] = useState<string | null>(null);
  const [reuniaoMsg, setReuniaoMsg] = useState<string | null>(null);
  const [reuniaoErro, setReuniaoErro] = useState<string | null>(null);
  const [cobrancaReuniaoUrl, setCobrancaReuniaoUrl] = useState<string | null>(null);
  const [mensagemAberta, setMensagemAberta] = useState(false);
  const [pagamentoAberto, setPagamentoAberto] = useState(false);
  const [servicosPagamento, setServicosPagamento] = useState<ServicoLinkPagamento[]>(['implantacao']);
  const [qtdAvulsaPagamento, setQtdAvulsaPagamento] = useState(1);
  const [valorExtraPagamento, setValorExtraPagamento] = useState('');
  const [linkPagamentoGerado, setLinkPagamentoGerado] = useState<string | null>(null);
  const [avisoPagamento, setAvisoPagamento] = useState<string | null>(null);
  const [avisoPagamentoErro, setAvisoPagamentoErro] = useState(false);
  const pagamentoScrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    setLimU('');
    setLimS('');
    setLimT('');
    setMotivo('');
    setSaveHint(null);
    setCongelarErro(null);
    setCobrancaPdf(null);
    setCobrancaPdfErro(null);
    setCopiaHint(null);
    setMensagemAberta(false);
    setPagamentoAberto(false);
    setLinkPagamentoGerado(null);
    setAba('cliente');
  }, [id]);

  useEffect(() => {
    if (data?.congelamento?.congelado) {
      setDataRetorno(`${data.congelamento.data_retorno ?? ''}`.slice(0, 10));
      setObsCongelar(data.congelamento.observacao ?? '');
    } else {
      setDataRetorno('');
      setObsCongelar('');
    }
  }, [data?.congelamento?.congelado, data?.congelamento?.data_retorno, data?.congelamento?.observacao]);

  const adicionaisAtualizados = syncAdicionaisQ.data?.atualizados ?? 0;
  useEffect(() => {
    if (!id || adicionaisAtualizados < 1) return;
    void qc.invalidateQueries({ queryKey: ['cliente_azoup_admin', id] });
    void qc.invalidateQueries({ queryKey: ['clientes_azoup_admin'] });
    void qc.invalidateQueries({ queryKey: ['admin_cliente_links_pagamento', id] });
    void qc.invalidateQueries({ queryKey: ['admin_cliente_links_convite', id] });
    void qc.invalidateQueries({ queryKey: ['admin_cliente_reuniao_creditos', id] });
    void qc.invalidateQueries({ queryKey: ['acompanhamento_clientes'] });
  }, [adicionaisAtualizados, id, qc, syncAdicionaisQ.dataUpdatedAt]);

  const congelarMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error('Cliente inválido');
      return congelarCliente({
        clienteId: id,
        dataRetorno,
        observacao: obsCongelar,
        adminEmail: session?.user?.email ?? adminProfile?.email ?? null,
      });
    },
    onSuccess: async (row) => {
      setCongelarErro(null);
      await registrarAuditoria({ id: adminProfile?.id, email: adminProfile?.email }, {
        acao: 'CLIENTE_CONGELAR',
        entidade: 'admin_cliente_congelamento',
        entidade_id: id,
        valores_anteriores: {},
        valores_novos: row as unknown as Record<string, unknown>,
      });
      await qc.invalidateQueries({ queryKey: ['cliente_azoup_admin', id] });
      await qc.invalidateQueries({ queryKey: ['clientes_azoup_admin'] });
    },
    onError: (e) => setCongelarErro(e instanceof Error ? e.message : 'Erro ao congelar'),
  });

  const descongelarMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error('Cliente inválido');
      return descongelarCliente({
        clienteId: id,
        adminEmail: session?.user?.email ?? adminProfile?.email ?? null,
      });
    },
    onSuccess: async (row) => {
      setCongelarErro(null);
      await registrarAuditoria({ id: adminProfile?.id, email: adminProfile?.email }, {
        acao: 'CLIENTE_DESCONGELAR',
        entidade: 'admin_cliente_congelamento',
        entidade_id: id,
        valores_anteriores: {},
        valores_novos: row as unknown as Record<string, unknown>,
      });
      await qc.invalidateQueries({ queryKey: ['cliente_azoup_admin', id] });
      await qc.invalidateQueries({ queryKey: ['clientes_azoup_admin'] });
    },
    onError: (e) => setCongelarErro(e instanceof Error ? e.message : 'Erro ao descongelar'),
  });

  const temReuniaoMutation = useMutation({
    mutationFn: async (tem: boolean) => {
      if (!id) throw new Error('Cliente inválido');
      return atualizarTemReuniaoCliente({
        clienteId: id,
        temReuniao: tem,
        adminEmail: adminProfile?.email ?? null,
      });
    },
    onSuccess: async (cliente, tem) => {
      setReuniaoErro(null);
      setReuniaoMsg(tem ? 'Cliente liberado para Acompanhamento / Pendências / Agendamentos.' : 'Cliente removido dessas telas.');
      await registrarAuditoria(
        { id: adminProfile?.id, email: adminProfile?.email },
        {
          acao: 'CLIENTE_TEM_REUNIAO_UPDATE',
          entidade: 'clientes_azoup',
          entidade_id: id,
          valores_anteriores: { tem_reuniao: data?.tem_reuniao ?? null },
          valores_novos: { tem_reuniao: cliente.tem_reuniao },
        },
      );
      await qc.invalidateQueries({ queryKey: ['cliente_azoup_admin', id] });
      await qc.invalidateQueries({ queryKey: ['clientes_azoup_admin'] });
      await qc.invalidateQueries({ queryKey: ['acompanhamento_clientes'] });
    },
    onError: (e) => setReuniaoErro(e instanceof Error ? e.message : 'Erro ao atualizar'),
  });

  const baixarReuniaoMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error('Cliente inválido');
      return baixarUmaReuniao({ clienteId: id, adminEmail: adminProfile?.email ?? null });
    },
    onSuccess: async () => {
      setReuniaoErro(null);
      setReuniaoMsg('1 reunião baixada do saldo.');
      await qc.invalidateQueries({ queryKey: ['cliente_azoup_admin', id] });
      await qc.invalidateQueries({ queryKey: ['admin_cliente_reuniao_creditos', id] });
    },
    onError: (e) => setReuniaoErro(e instanceof Error ? e.message : 'Erro ao baixar crédito'),
  });

  const novoPagamentoMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error('Cliente inválido');
      const extra = servicosPagamento.includes('extra') ? parseReaisBR(valorExtraPagamento) : null;
      if (!servicosPagamento.length) throw new Error('Selecione ao menos um serviço.');
      if (servicosPagamento.includes('extra') && extra == null) {
        throw new Error('Informe o valor extra. Use formato 1.234,56.');
      }
      if (data?.implantacao_contratada === true && servicosPagamento.includes('implantacao')) {
        throw new Error('Este cliente já tem implantação contratada. Desmarque a implantação.');
      }
      return criarLinkPagamentoCliente({
        clienteId: id,
        servicos: servicosPagamento,
        quantidade: qtdAvulsaPagamento,
        valorExtra: extra,
        adminEmail: adminProfile?.email ?? null,
      });
    },
    onSuccess: async (res) => {
      setReuniaoErro(null);
      const url = `${res.invoice_url ?? res.bank_slip_url ?? ''}`.trim() || null;
      setLinkPagamentoGerado(url);
      setCobrancaReuniaoUrl(url);
      setAvisoPagamentoErro(!url);
      setAvisoPagamento(
        url
          ? 'Link gerado. Use Copiar link abaixo.'
          : 'O pagamento foi criado, mas o Asaas não devolveu a URL para copiar.',
      );
      if (!url) setReuniaoErro('O pagamento foi criado, mas o Asaas não devolveu a URL para copiar.');
      pagamentoScrollRef.current?.scrollTo({ y: 0, animated: true });
        setReuniaoMsg(
        res.liberado
          ? 'Pagamento já confirmado. A ficha foi atualizada.'
          : 'Link gerado, separado da mensalidade. Quando o cliente pagar, a ficha mostra o adicional e a data.',
      );
      await registrarAuditoria(
        { id: adminProfile?.id, email: adminProfile?.email },
        {
          acao: 'CLIENTE_LINK_PAGAMENTO',
          entidade: 'admin_cliente_links_pagamento',
          entidade_id: res.id ?? id,
          valores_anteriores: {},
          valores_novos: {
            tipo: res.tipo,
            quantidade: res.quantidade,
            valor: res.valor,
            payment_id: res.payment_id,
          },
        },
      );
      await qc.invalidateQueries({ queryKey: ['cliente_azoup_admin', id] });
      await qc.invalidateQueries({ queryKey: ['clientes_azoup_admin'] });
      await qc.invalidateQueries({ queryKey: ['admin_cliente_links_pagamento', id] });
      await qc.invalidateQueries({ queryKey: ['admin_cliente_reuniao_creditos', id] });
    },
    onError: (e) => {
      const msg = e instanceof Error ? e.message : 'Erro ao gerar link';
      setReuniaoErro(msg);
      setAvisoPagamentoErro(true);
      setAvisoPagamento(msg);
      pagamentoScrollRef.current?.scrollTo({ y: 0, animated: true });
    },
  });

  const confirmarLinkMutation = useMutation({
    mutationFn: async (linkId: string) => {
      if (!id) throw new Error('Cliente inválido');
      return confirmarLinkPagamentoCliente({
        clienteId: id,
        linkId,
        adminEmail: adminProfile?.email ?? null,
      });
    },
    onSuccess: async () => {
      setReuniaoErro(null);
      setReuniaoMsg('Pagamento confirmado. A contratação foi marcada na ficha.');
      await qc.invalidateQueries({ queryKey: ['cliente_azoup_admin', id] });
      await qc.invalidateQueries({ queryKey: ['clientes_azoup_admin'] });
      await qc.invalidateQueries({ queryKey: ['admin_cliente_links_pagamento', id] });
      await qc.invalidateQueries({ queryKey: ['admin_cliente_links_convite', id] });
      await qc.invalidateQueries({ queryKey: ['admin_cliente_reuniao_creditos', id] });
      await qc.invalidateQueries({ queryKey: ['acompanhamento_clientes'] });
    },
    onError: (e) => setReuniaoErro(e instanceof Error ? e.message : 'Erro ao confirmar pagamento'),
  });

  const confirmarPagamentoMutation = useMutation({
    mutationFn: async (tipo: 'implantacao' | 'avulsa') => {
      if (!id || !data) throw new Error('Cliente inválido');
      const paymentId =
        tipo === 'implantacao'
          ? `${data.implantacao_asaas_payment_id ?? ''}`.trim()
          : `${data.reuniao_avulsa_asaas_payment_id ?? ''}`.trim();
      if (!paymentId) throw new Error('Não há payment_id Asaas pendente neste cliente.');
      return confirmarPagamentoReuniao({
        clienteId: id,
        paymentId,
        tipo,
        adminEmail: adminProfile?.email ?? null,
      });
    },
    onSuccess: async () => {
      setReuniaoErro(null);
      setReuniaoMsg('Pagamento confirmado e crédito liberado.');
      await qc.invalidateQueries({ queryKey: ['cliente_azoup_admin', id] });
      await qc.invalidateQueries({ queryKey: ['admin_cliente_reuniao_creditos', id] });
      await qc.invalidateQueries({ queryKey: ['acompanhamento_clientes'] });
    },
    onError: (e) => setReuniaoErro(e instanceof Error ? e.message : 'Erro ao confirmar pagamento'),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      setSaveHint(null);
      const valores = parseLimitesFormulario(limU, '', limS, limT);
      const anteriorAssinatura = data?.assinatura as unknown as Record<string, unknown> | null;
      const anteriorOverride = data?.limites_override as unknown as Record<string, unknown> | null;

      const { novo, persistidoEmAssinaturaCliente, assinaturaAtualizada } = await upsertLimitesOverride({
        clienteId: id,
        adminUserId: adminProfile?.id,
        valores,
        motivo: motivo || undefined,
      });

      const auditAntes: Record<string, unknown> = {};
      const auditDepois: Record<string, unknown> = {};
      if (valores.usuarios !== null) {
        auditAntes.usuarios_adicionais = anteriorAssinatura?.usuarios_adicionais ?? anteriorAssinatura?.usuarios_extras ?? null;
        auditDepois.usuarios_adicionais = assinaturaAtualizada?.usuarios_adicionais ?? valores.usuarios;
      }
      if (valores.empresas !== null) {
        auditAntes.empresas_adicionais = anteriorAssinatura?.empresas_adicionais ?? anteriorAssinatura?.empresas_extras ?? null;
        auditDepois.empresas_adicionais = assinaturaAtualizada?.empresas_adicionais ?? valores.empresas;
      }
      if (valores.tokens_ia_mes !== null) {
        auditAntes.credito_ia_extra = anteriorAssinatura?.credito_ia_extra ?? null;
        auditDepois.credito_ia_extra = assinaturaAtualizada?.credito_ia_extra ?? null;
        auditDepois.credito_ia_extra_incremento = valores.tokens_ia_mes;
      }
      if (valores.armazenamento_gb !== null) {
        auditAntes.armazenamento_gb_override =
          anteriorOverride?.armazenamento_gb_override ?? anteriorOverride?.limite_armazenamento_gb ?? null;
        auditDepois.armazenamento_gb_override =
          novo?.armazenamento_gb_override ?? novo?.limite_armazenamento_gb ?? valores.armazenamento_gb;
      }

      const audit = await registrarAuditoria(
        { id: adminProfile?.id, email: adminProfile?.email },
        {
          acao: 'LIMITES_OVERRIDE_UPSERT',
          entidade:
            persistidoEmAssinaturaCliente && valores.armazenamento_gb !== null
              ? 'assinaturas_clientes+override'
              : persistidoEmAssinaturaCliente
                ? 'assinaturas_clientes'
                : 'assinatura_limites_override',
          entidade_id: String(assinaturaAtualizada?.id ?? novo?.id ?? id),
          valores_anteriores: auditAntes,
          valores_novos: auditDepois,
        },
      );

      return { novo, persistidoEmAssinaturaCliente, audit };
    },
    onSuccess: async (result) => {
      setLimU('');
      setLimE('');
      setLimS('');
      setLimT('');
      setMotivo('');
      if (result?.audit && !result.audit.ok && result.audit.reason === 'rls') {
        setSaveHint(
          'Créditos/limites salvos. O log de auditoria não foi gravado (RLS) — execute supabase/sql/admin_audit_logs_rls.sql no Supabase e faça deploy de admin-stripe.',
        );
      } else if (result?.audit && !result.audit.ok) {
        setSaveHint(
          `Alteração salva. O log de auditoria não foi gravado (${result.audit.reason}). Execute supabase/sql/admin_audit_logs_rls.sql no Supabase.`,
        );
      } else {
        setSaveHint('Alteração salva com sucesso.');
      }
      await qc.invalidateQueries({ queryKey: ['cliente_azoup_admin', id] });
      await qc.invalidateQueries({ queryKey: ['clientes_azoup_admin'] });
    },
  });

  async function loadStripe() {
    setStripeJson(null);
    const sid = data?.assinatura?.stripe_subscription_id;
    if (!sid) {
      setStripeJson('Sem stripe_subscription_id na assinatura.');
      return;
    }
    try {
      const res = await obterAssinaturaStripe({ stripe_subscription_id: sid });
      setStripeJson(JSON.stringify(res.subscription, null, 2));
    } catch (e) {
      setStripeJson((e as Error).message);
    }
  }

  const gerarCobrancaPdfMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error('Cliente inválido');
      return gerarCobrancaPdfViaFunction({ cliente_id: id });
    },
    onMutate: () => {
      setCobrancaPdfErro(null);
      setCopiaHint(null);
    },
    onSuccess: (res) => {
      setCobrancaPdf(res.cobranca);
    },
    onError: (e) => {
      setCobrancaPdf(null);
      setCobrancaPdfErro(e instanceof Error ? e.message : 'Falha ao gerar cobrança');
    },
  });

  async function abrirPdf() {
    const url = cobrancaPdf?.pdf_url;
    if (!url) return;
    await Linking.openURL(url);
  }

  async function copiarCampo(label: string, valor: string | null | undefined) {
    if (!valor) return;
    const ok = await copiarTexto(valor);
    setCopiaHint(ok ? `${label} copiado.` : `Selecione e copie: ${valor}`);
  }

  if (!id) return <Text>Cliente inválido.</Text>;
  if (isLoading) return <Text style={styles.pad}>Carregando cliente…</Text>;
  if (error || !data) return <Text style={[styles.pad, { color: theme.error }]}>{(error as Error)?.message ?? 'Erro'}</Text>;

  const nome =
    data.nome_fantasia ?? data.nome ?? data.razao_social ?? data.email ?? `Cliente ${data.id.slice(0, 8)}`;
  const metricas = data.metricas_uso;
  const congelado = Boolean(data.congelamento?.congelado);
  const precisaChamar = clientePrecisaChamar(data.congelamento);
  const dataCancelamento = dataCancelamentoAssinatura(data.assinatura);
  const dataVencimento = dataVencimentoInadimplencia(data.assinatura);
  const cobranca = cobrancaQ.data?.cobranca;

  const rotuloDescontoCupom = (() => {
    if (!cobranca?.tem_cupom) return null;
    if (cobranca.desconto_tipo === 'percent' && cobranca.desconto_percentual != null) {
      return `${cobranca.desconto_percentual}%`;
    }
    if (cobranca.desconto_tipo === 'amount' && cobranca.desconto_valor_centavos != null) {
      return formatBRLFromCentavos(cobranca.desconto_valor_centavos);
    }
    if (cobranca.desconto_centavos > 0) {
      return formatBRLFromCentavos(cobranca.desconto_centavos);
    }
    return null;
  })();

  const rotuloDuracaoCupom = (() => {
    if (!cobranca?.tem_cupom || !cobranca.duracao) return null;
    if (cobranca.duracao === 'once') return 'uma vez';
    if (cobranca.duracao === 'forever') return 'para sempre';
    if (cobranca.duracao === 'repeating' && cobranca.duracao_meses != null) {
      return `${cobranca.duracao_meses} ${cobranca.duracao_meses === 1 ? 'mês' : 'meses'}`;
    }
    return cobranca.duracao;
  })();

  const ultimoAcessoLabel =
    metricas?.ultimo_acesso_fonte === 'auth'
      ? 'login no sistema'
      : metricas?.ultimo_acesso_fonte === 'atividade'
        ? 'atividade no ERP'
        : null;
  const linksPagamento = [...(linksClienteQ.data ?? []), ...(linksConviteQ.data ?? [])].sort((a, b) =>
    `${b.criado_em ?? ''}`.localeCompare(`${a.criado_em ?? ''}`),
  );
  const contratacoes = resumoAdicionaisNaFicha({
    cliente: data,
    links: linksPagamento,
    creditos: creditosReuniaoQ.data ?? [],
    formatarData: (iso) => formatDataHoraBrasil(iso),
  });
  const paymentTemLink = (paymentId: string) =>
    linksPagamento.some((link) => `${link.asaas_payment_id ?? ''}`.trim() === paymentId);
  const implantacaoPendente =
    `${data.implantacao_asaas_payment_id ?? ''}`.trim() &&
    data.implantacao_contratada !== true &&
    !paymentTemLink(`${data.implantacao_asaas_payment_id ?? ''}`.trim());
  const avulsaPendente =
    `${data.reuniao_avulsa_asaas_payment_id ?? ''}`.trim() &&
    !paymentTemLink(`${data.reuniao_avulsa_asaas_payment_id ?? ''}`.trim()) &&
    !(creditosReuniaoQ.data ?? []).some(
      (item) => `${item.asaas_payment_id ?? ''}`.trim() === `${data.reuniao_avulsa_asaas_payment_id ?? ''}`.trim(),
    );

  return (
    <Screen scroll>
      <BackLink href="/clients" label="Voltar para clientes" />
      <PageHeader title={nome} subtitle={`E-mail: ${data.email ?? '—'} · ${data.telefone ?? data.celular ?? '—'}`} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['cliente', 'acompanhamento'] as const).map((chave) => {
          const ativa = aba === chave;
          const rotulo = chave === 'cliente' ? 'Cliente' : 'Acompanhamento';
          return (
            <Pressable
              key={chave}
              onPress={() => setAba(chave)}
              style={({ pressed }) => ({
                minHeight: 36,
                paddingHorizontal: 14,
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: theme.cadastroAction,
                backgroundColor: ativa ? theme.cadastroAction : theme.surface,
                opacity: pressed ? 0.88 : 1,
              })}
            >
              <Text style={{ color: ativa ? theme.cadastroActionText : theme.cadastroAction, fontWeight: '800', fontSize: 13 }}>
                {rotulo}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {aba === 'acompanhamento' ? (
        !canAccessScreen('acompanhamento') ? (
          <Text style={{ color: theme.warning, fontWeight: '800' }}>Seu perfil não tem acesso a Acompanhamento.</Text>
        ) : acompQ.isError ? (
          <Text style={{ color: theme.error }}>{(acompQ.error as Error).message}</Text>
        ) : acompQ.isLoading || !clienteAcomp ? (
          <ActivityIndicator color={theme.cadastroAction} />
        ) : (
          <HistoricoClienteTela cliente={clienteAcomp} embutido />
        )
      ) : (
      <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <PrimaryButton label="Enviar mensagem" onPress={() => setMensagemAberta(true)} />
      </View>
      {digisacQ.data ? (
        <ScreenCard>
          <SectionTitle>Digisac</SectionTitle>
          <Meta label="Protocolo" value={digisacQ.data.protocolo ?? '—'} />
          {digisacQ.data.status === 'aguardando_empresa' ? (
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>Aguardando a empresa do cadastro para enviar a mensagem.</Text>
          ) : null}
          {digisacQ.data.status === 'sem_telefone' ? (
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>Cadastro sem telefone válido para a Digisac.</Text>
          ) : null}
          {digisacQ.data.status === 'erro' && digisacQ.data.erro ? (
            <Text style={{ color: theme.error, fontSize: 12 }}>{digisacQ.data.erro}</Text>
          ) : null}
          {digisacQ.data.status === 'enviado' && digisacQ.data.erro ? (
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>{digisacQ.data.erro}</Text>
          ) : null}
        </ScreenCard>
      ) : null}

      <ScreenCard style={{ gap: 10 }}>
        <SectionTitle>Congelar / chamar de novo</SectionTitle>
        {congelado ? (
          <Text
            style={{
              color: precisaChamar ? theme.error : theme.cadastroAction,
              fontWeight: '800',
            }}
          >
            {precisaChamar
              ? `Hora de chamar · retorno ${formatYmdBR(data.congelamento?.data_retorno)}`
              : `Congelado até ${formatYmdBR(data.congelamento?.data_retorno)}`}
          </Text>
        ) : (
          <Text style={{ color: theme.textMuted, fontSize: 13 }}>
            Congela o acompanhamento e agenda a data para ligar novamente.
          </Text>
        )}

        <FormField label="Data para chamar" required helper="Formato AAAA-MM-DD">
          <FormInput
            value={dataRetorno}
            onChangeText={setDataRetorno}
            placeholder={dataHojeBrasil()}
            autoCapitalize="none"
          />
        </FormField>
        <FormField label="Observação">
          <FormInput
            value={obsCongelar}
            onChangeText={setObsCongelar}
            placeholder="Motivo do congelamento / o que falar na ligação"
          />
        </FormField>

        {congelarErro ? <Text style={{ color: theme.error }}>{congelarErro}</Text> : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <PrimaryButton
            label={congelarMutation.isPending ? 'Salvando…' : congelado ? 'Atualizar retorno' : 'Congelar cliente'}
            loading={congelarMutation.isPending}
            onPress={() => congelarMutation.mutate()}
          />
          {congelado ? (
            <SecondaryButton
              label={descongelarMutation.isPending ? 'Descongelando…' : 'Descongelar'}
              disabled={descongelarMutation.isPending}
              onPress={() => descongelarMutation.mutate()}
            />
          ) : null}
        </View>

        {congelado && data.congelamento?.congelado_em ? (
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            Congelado desde {formatDateTimeBR(data.congelamento.congelado_em)}
          </Text>
        ) : null}

        {(data.congelamento_historico ?? []).length > 0 ? (
          <View style={{ gap: 6, marginTop: 4 }}>
            <Text style={{ color: theme.headerText, fontWeight: '800', fontSize: 13 }}>Histórico de congelamento</Text>
            {(data.congelamento_historico ?? []).map((periodo) => (
              <View key={periodo.id} style={{ gap: 2 }}>
                <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700' }}>
                  {formatDateTimeBR(periodo.congelado_em)} → {formatDateTimeBR(periodo.descongelado_em)}
                </Text>
                {periodo.observacao?.trim() ? (
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{periodo.observacao.trim()}</Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </ScreenCard>

      <ScreenCard>
        <SectionTitle>Uso do sistema</SectionTitle>
        <Meta label="Último acesso" value={formatDateTimeBR(metricas?.ultimo_acesso)} />
        {ultimoAcessoLabel ? (
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>Fonte: {ultimoAcessoLabel}</Text>
        ) : null}
        <Meta
          label="Empresas cadastradas"
          value={metricas?.empresas_cadastradas != null ? String(metricas.empresas_cadastradas) : '—'}
        />
        <Meta
          label="Produtos cadastrados"
          value={metricas?.produtos_cadastrados != null ? String(metricas.produtos_cadastrados) : '—'}
        />
        <Meta label="Vendas" value={metricas?.vendas != null ? String(metricas.vendas) : '—'} />
        <Meta
          label="Ordens de produção (OPs)"
          value={metricas?.ordens_producao != null ? String(metricas.ordens_producao) : '—'}
        />
        <Meta
          label="Notas fiscais geradas"
          value={metricas?.notas_fiscais_emitidas != null ? String(metricas.notas_fiscais_emitidas) : '—'}
        />
      </ScreenCard>

      <ScreenCard>
        <SectionTitle>Implantação, reuniões e consultoria</SectionTitle>
        <Text style={{ color: theme.textMuted, fontSize: 13, marginBottom: 8 }}>
          Cobrança única, fora da mensalidade: implantação {formatBRLFromReais(precosReuniao.precoImplantacao)} (
          {precosReuniao.reunioesPorImplantacao} reuniões, PIX e boleto à vista, cartão em até 3x sem juros) · avulsa {formatBRLFromReais(precosReuniao.precoAvulsa)} cada ·
          consultoria {formatBRLFromReais(PRECO_CONSULTORIA)} ({HORAS_CONSULTORIA_MES}h/mês, PIX, boleto ou cartão à vista). Quem tem reunião
          aparece em Acompanhamento, Pendências e Agendamentos.
        </Text>
        {canEditLimits ? (
          <FormCheckbox
            label="Tem reunião (aparece nas outras telas)"
            checked={data.tem_reuniao === true}
            onCheckedChange={(checked) => temReuniaoMutation.mutate(checked)}
            disabled={temReuniaoMutation.isPending}
          />
        ) : (
          <Meta label="Tem reunião" value={data.tem_reuniao === true ? 'Sim' : 'Não'} />
        )}
        <Meta label="Adicionais pagos" value={contratacoes.quais} />
        <Meta label="Implantação" value={contratacoes.implantacao} />
        <Meta label="Reunião avulsa" value={contratacoes.avulsa} />
        <Meta label="Consultoria" value={contratacoes.consultoria} />
        {syncAdicionaisQ.isFetching && linksPagamento.some((link) => !linkPagamentoClienteConfirmado(link)) ? (
          <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 4 }}>Consultando pagamentos no Asaas…</Text>
        ) : null}
        {syncAdicionaisQ.isError ? (
          <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 4 }}>
            Não consegui consultar o Asaas agora. O que já estava pago continua nesta ficha.
          </Text>
        ) : null}
        <Meta label="Saldo de reuniões" value={rotuloSaldoReunioes(data)} />
        {linksPagamento.length > 0 ? (
          <View style={{ gap: 8, marginTop: 8 }}>
            <Text style={{ color: theme.headerText, fontWeight: '800', fontSize: 13 }}>Links de pagamento</Text>
            {linksPagamento.map((link) => {
              const pago = linkPagamentoClienteConfirmado(link);
              const url = `${link.invoice_url ?? link.bank_slip_url ?? ''}`.trim();
              return (
                <View key={link.id} style={{ gap: 4 }}>
                  <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700' }}>
                    {rotuloLinkCliente(link)} ·{' '}
                    {pago
                      ? `Pago em ${formatDataHoraBrasil(link.confirmado_em)}`
                      : 'Aguardando pagamento'}
                    {link.origem === 'convite' ? ' · gerado no convite' : ''}
                  </Text>
                  {url ? (
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      <Pressable onPress={() => void copiarTexto(url).then((ok) => setReuniaoMsg(ok ? 'Link copiado.' : 'Selecione o link e copie.'))}>
                        <Text style={{ color: theme.cadastroAction, fontWeight: '700', fontSize: 13 }}>Copiar link</Text>
                      </Pressable>
                      <Pressable onPress={() => void Linking.openURL(url)}>
                        <Text style={{ color: theme.cadastroAction, fontWeight: '700', fontSize: 13 }}>Abrir link</Text>
                      </Pressable>
                    </View>
                  ) : null}
                  {canEditLimits && !pago ? (
                    <SecondaryButton
                      label={confirmarLinkMutation.isPending ? 'Confirmando…' : 'Confirmar pagamento'}
                      disabled={confirmarLinkMutation.isPending}
                      onPress={() => confirmarLinkMutation.mutate(link.id)}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}
        {canEditLimits ? (
          <View style={{ gap: 8, marginTop: 8 }}>
            <PrimaryButton
              label="Novo pagamento"
              onPress={() => {
                setServicosPagamento(data.implantacao_contratada ? ['avulsa'] : ['implantacao']);
                setQtdAvulsaPagamento(1);
                setValorExtraPagamento('');
                setLinkPagamentoGerado(null);
                setAvisoPagamento(null);
                setAvisoPagamentoErro(false);
                setPagamentoAberto(true);
              }}
            />
            {!data.reunioes_ilimitadas ? (
              <SecondaryButton
                label={baixarReuniaoMutation.isPending ? 'Baixando…' : 'Baixar 1 reunião do saldo'}
                disabled={baixarReuniaoMutation.isPending}
                onPress={() => baixarReuniaoMutation.mutate()}
              />
            ) : null}
            {implantacaoPendente ? (
              <SecondaryButton
                label={confirmarPagamentoMutation.isPending ? 'Confirmando…' : 'Confirmar pagamento implantação'}
                disabled={confirmarPagamentoMutation.isPending}
                onPress={() => confirmarPagamentoMutation.mutate('implantacao')}
              />
            ) : null}
            {avulsaPendente ? (
              <SecondaryButton
                label={confirmarPagamentoMutation.isPending ? 'Confirmando…' : 'Confirmar pagamento avulsa'}
                disabled={confirmarPagamentoMutation.isPending}
                onPress={() => confirmarPagamentoMutation.mutate('avulsa')}
              />
            ) : null}
          </View>
        ) : null}
        {cobrancaReuniaoUrl ? (
          <Pressable onPress={() => void Linking.openURL(cobrancaReuniaoUrl)} style={{ marginTop: 8 }}>
            <Text style={{ color: theme.cadastroAction, fontWeight: '700' }}>Abrir boleto / link Asaas</Text>
          </Pressable>
        ) : null}
        {reuniaoMsg ? <Text style={{ color: theme.cadastroAction, marginTop: 6 }}>{reuniaoMsg}</Text> : null}
        {reuniaoErro ? <Text style={{ color: theme.error, marginTop: 6 }}>{reuniaoErro}</Text> : null}
        {(creditosReuniaoQ.data?.length ?? 0) > 0 ? (
          <View style={{ gap: 4, marginTop: 10 }}>
            <Text style={{ color: theme.headerText, fontWeight: '800', fontSize: 13 }}>Histórico de créditos</Text>
            {(creditosReuniaoQ.data ?? []).slice(0, 8).map((item) => (
              <Text key={item.id} style={{ color: theme.textMuted, fontSize: 12 }}>
                {formatDateTimeBR(item.created_at)} · {rotuloMovimentoCredito(item)}
                {item.admin_email ? ` · ${item.admin_email}` : ''}
              </Text>
            ))}
          </View>
        ) : null}
      </ScreenCard>

      <ScreenCard>
        <SectionTitle>Assinatura</SectionTitle>
        <Meta label="Provedor" value={rotuloProvedor(data)} />
        {clienteAsaas ? (
          <Meta label="Customer ASAAS" value={`${data.asaas_customer_id ?? ''}`.trim() || '—'} />
        ) : null}
        {assinaturaAvulso ? (
          <>
            <Meta label="Modelo" value="Cobrança avulsa" />
            <Meta label="Módulo" value={rotuloModuloCobranca(data.assinatura?.modulo_cobranca)} />
            <Meta
              label="Usuários"
              value={`${Number(data.assinatura?.usuarios_contratados) || 0} (piso ${Number(data.assinatura?.usuarios_piso_anual) || Number(data.assinatura?.usuarios_contratados) || 0})`}
            />
            <Meta
              label="Empresas extras"
              value={`${Number(data.assinatura?.empresas_adicionais) || 0} (1 inclusa · piso extras ${Number(data.assinatura?.empresas_piso_anual) || 0})`}
            />
            <Meta
              label="Bancos"
              value={`${Number(data.assinatura?.conciliacao_contas_contratadas) || 0} (piso ${Number(data.assinatura?.conciliacao_piso_anual) || 0})`}
            />
            <Meta
              label="Lojas / integrações"
              value={`${Number(data.assinatura?.ecommerce_lojas_contratadas) || 0} (piso ${Number(data.assinatura?.ecommerce_piso_anual) || 0})`}
            />
            <Meta label="Piso do módulo" value={rotuloModuloCobranca(data.assinatura?.modulo_piso_anual ?? data.assinatura?.modulo_cobranca)} />
          </>
        ) : (
          <Meta label="Plano" value={data.plano?.nome ?? '—'} />
        )}
        <Meta label="Ciclo" value={rotuloCicloCobranca(data.assinatura?.ciclo_cobranca)} />
        {!clienteAsaas && !assinaturaAvulso ? (
          <Meta
            label="Serviços contratados"
            value={
              servicosQ.isLoading
                ? 'Consultando Stripe…'
                : servicosQ.isError
                  ? 'Não foi possível consultar'
                  : nomesServicosContratados(data, servicosQ.data).join(' · ') || 'Nenhum além do plano'
            }
          />
        ) : null}
        <Meta
          label="Status"
          value={
            clienteAsaas && `${data.assinatura?.asaas_status ?? ''}`.trim()
              ? `${rotuloStatusAssinatura(data.assinatura)} · ASAAS ${data.assinatura?.asaas_status}`
              : rotuloStatusAssinatura(data.assinatura)
          }
        />
        {clienteAsaas ? <Meta label="Pagamento" value={rotuloBillingType(data.assinatura?.billing_type)} /> : null}
        {dataVencimento ? <Meta label="Venceu em" value={formatYmdBR(dataVencimento)} /> : null}
        <Meta label="Início" value={formatDateBR(data.assinatura?.data_inicio)} />
        {dataCancelamento ? <Meta label="Cancelado em" value={formatYmdBR(dataCancelamento)} /> : null}
        <Meta
          label="Próxima cobrança"
          value={formatDateBR(data.assinatura?.data_proxima_cobranca ?? data.assinatura?.periodo_fim)}
        />
        <Meta label="Dias como assinante" value={String(data.dias_como_assinante ?? 0)} />
        <Meta
          label={
            !clienteAsaas && cobranca?.tem_cupom
              ? 'Valor sem desconto'
              : `${data.assinatura?.ciclo_cobranca ?? ''}` === 'anual_parcelado'
                ? 'Valor atual (equiv. mensal)'
                : 'Valor atual'
          }
          value={
            !clienteAsaas && cobranca?.tem_cupom && cobranca.valor_bruto_centavos != null
              ? formatBRLFromCentavos(cobranca.valor_bruto_centavos)
              : !clienteAsaas && cobranca?.valor_liquido_centavos != null
                ? formatBRLFromCentavos(cobranca.valor_liquido_centavos)
                : data.assinatura?.valor_mensal_atual != null
                  ? `${formatBRLFromReais(data.assinatura.valor_mensal_atual)} / mês`
                  : data.assinatura?.valor_atual_centavos != null
                    ? formatBRLFromCentavos(data.assinatura.valor_atual_centavos)
                    : formatBRLFromCentavos(data.plano?.valor_mensal_centavos)
          }
        />
        {!assinaturaAvulso ? (
          <View style={{ gap: 4, marginTop: 4, marginBottom: 4 }}>
            <Text style={{ color: theme.headerText, fontWeight: '800', fontSize: 13 }}>Módulos contratados</Text>
            {listarModulosContratados(data.assinatura).map((modulo) => (
              <Meta key={modulo.chave} label={modulo.label} value={modulo.resumo} />
            ))}
          </View>
        ) : null}
        <Meta label={assinaturaAvulso ? 'Pacote' : 'Pacote / adicionais'} value={rotuloPacoteAssinatura(data.assinatura)} />
        {clienteAsaas ? (
          <>
            <Meta label="Promoção" value={rotuloPromocaoResumo(data.assinatura)} />
            {temPromocaoAssinatura(data.assinatura) ? (
              <>
                {`${data.assinatura?.promocao_descricao ?? ''}`.trim() ? (
                  <Meta label="Descrição da promoção" value={`${data.assinatura?.promocao_descricao}`} />
                ) : null}
                {data.assinatura?.promocao_cobranca_em ? (
                  <Meta label="Cobrança da promoção em" value={formatYmdBR(data.assinatura.promocao_cobranca_em)} />
                ) : null}
                {data.assinatura?.promocao_total_ano != null ? (
                  <Meta label="Total do ano" value={formatBRLFromReais(Number(data.assinatura.promocao_total_ano))} />
                ) : null}
                {data.assinatura?.promocao_parcelas != null ? (
                  <Meta label="Parcelas" value={String(data.assinatura.promocao_parcelas)} />
                ) : null}
                {`${data.assinatura?.promocao_cobranca_status ?? ''}`.trim() ? (
                  <Meta label="Status da promoção" value={`${data.assinatura?.promocao_cobranca_status}`} />
                ) : null}
              </>
            ) : null}
            <Meta label="Cupom" value={rotuloCupomAssinatura(data.cupom)} />
            {data.cupom ? (
              <>
                <Meta
                  label="Duração do cupom"
                  value={
                    data.cupom.duration === 'repeating'
                      ? `repeating · ${data.cupom.duration_in_months ?? '—'} meses`
                      : `${data.cupom.duration ?? '—'}`
                  }
                />
                <Meta label="Ciclos aplicados" value={String(data.cupom.ciclos_aplicados ?? 0)} />
                <Meta label="Cupom ativo" value={data.cupom.ativo === false ? 'Não' : 'Sim'} />
              </>
            ) : null}
            <Meta label="Assinatura ASAAS" value={`${data.assinatura?.asaas_subscription_id ?? ''}`.trim() || '—'} />
            <Meta label="Parcelamento ASAAS" value={`${data.assinatura?.asaas_installment_id ?? ''}`.trim() || '—'} />
          </>
        ) : cobrancaQ.isLoading ? (
          <Meta label="Cupom de desconto" value="Consultando Stripe…" />
        ) : cobrancaQ.error ? (
          <Meta label="Cupom de desconto" value="Não foi possível consultar" />
        ) : cobranca?.tem_cupom ? (
          <>
            <Meta label="Cupom de desconto" value={cobranca.cupom_codigo ?? cobranca.cupom_nome ?? 'Sim'} />
            {rotuloDescontoCupom ? <Meta label="Desconto do cupom" value={rotuloDescontoCupom} /> : null}
            {cobranca.desconto_centavos > 0 ? (
              <Meta label="Desconto mensal" value={formatBRLFromCentavos(cobranca.desconto_centavos)} />
            ) : null}
            {rotuloDuracaoCupom ? <Meta label="Duração do cupom" value={rotuloDuracaoCupom} /> : null}
            {cobranca.valor_liquido_centavos != null ? (
              <Meta label="Valor pago (mensal)" value={formatBRLFromCentavos(cobranca.valor_liquido_centavos)} />
            ) : null}
          </>
        ) : (
          <Meta label="Cupom de desconto" value="Não" />
        )}
        {!assinaturaAvulso ? (
          <Meta
            label="Adicionais"
            value={`usuários ${data.assinatura?.usuarios_adicionais ?? data.assinatura?.usuarios_extras ?? 0} · empresas ${data.assinatura?.empresas_adicionais ?? data.assinatura?.empresas_extras ?? 0}`}
          />
        ) : null}
        {!clienteAsaas ? (
          <>
            <Meta label="Stripe subscription" value={data.assinatura?.stripe_subscription_id ?? '—'} />
            {data.assinatura?.stripe_subscription_id ? (
              <View style={{ gap: 8, marginTop: 8 }}>
                <PrimaryButton
                  label={gerarCobrancaPdfMutation.isPending ? 'Gerando PDF…' : 'Gerar boleto / PDF'}
                  loading={gerarCobrancaPdfMutation.isPending}
                  disabled={gerarCobrancaPdfMutation.isPending}
                  onPress={() => gerarCobrancaPdfMutation.mutate()}
                />
                {cobrancaPdfErro ? <Text style={{ color: theme.error, fontSize: 13 }}>{cobrancaPdfErro}</Text> : null}
                {cobrancaPdf ? (
                  <View
                    style={{
                      gap: 6,
                      padding: 12,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: theme.borderInput,
                      backgroundColor: theme.surfaceMuted,
                    }}
                  >
                    <Text style={{ color: theme.text, fontWeight: '700' }}>Cobrança gerada</Text>
                    <Meta label="Fatura Stripe" value={cobrancaPdf.invoice_id} />
                    <Meta label="Status" value={cobrancaPdf.status} />
                    <Meta label="Valor" value={formatBRLFromCentavos(cobrancaPdf.valor_centavos)} />
                    <Meta
                      label="Vencimento"
                      value={cobrancaPdf.vencimento ? formatDateBR(cobrancaPdf.vencimento) : '—'}
                    />
                    {cobrancaPdf.boleto_linha_digitavel ? (
                      <Meta label="Linha digitável" value={cobrancaPdf.boleto_linha_digitavel} />
                    ) : null}
                    {cobrancaPdf.aviso ? (
                      <Text style={{ color: theme.warning, fontSize: 12 }}>{cobrancaPdf.aviso}</Text>
                    ) : null}
                    <SecondaryButton label="Baixar PDF" onPress={() => void abrirPdf()} />
                    <SecondaryButton
                      label="Copiar link do PDF"
                      onPress={() => void copiarCampo('Link do PDF', cobrancaPdf.pdf_url)}
                    />
                    {cobrancaPdf.boleto_linha_digitavel ? (
                      <SecondaryButton
                        label="Copiar linha digitável"
                        onPress={() => void copiarCampo('Linha digitável', cobrancaPdf.boleto_linha_digitavel)}
                      />
                    ) : null}
                    {cobrancaPdf.hosted_invoice_url ? (
                      <SecondaryButton
                        label="Abrir link de pagamento"
                        onPress={() => void Linking.openURL(cobrancaPdf.hosted_invoice_url!)}
                      />
                    ) : null}
                    {copiaHint ? (
                      <Text selectable style={{ color: theme.textMuted, fontSize: 12 }}>
                        {copiaHint}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : (
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 8 }}>
                Sem assinatura Stripe — não é possível gerar boleto/PDF.
              </Text>
            )}
            <SecondaryButton label="Carregar status detalhado (Stripe)" onPress={loadStripe} style={{ marginTop: 8 }} />
            {stripeJson ? (
              <Text selectable style={styles.mono}>
                {stripeJson}
              </Text>
            ) : null}
          </>
        ) : (
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 8 }}>
            Cliente ASAAS — cobrança e boleto ficam no Confec/Asaas, não no Stripe.
          </Text>
        )}
      </ScreenCard>

      <ScreenCard>
        <SectionTitle>Financeiro recente</SectionTitle>
        <Meta label="Cobranças falhas" value={String(data.cobrancas_falhas ?? 0)} />
        {data.meses_em_aberto?.length ? (
          <Text style={{ color: theme.warning, fontWeight: '600' }}>
            Meses com fatura aberta/falha: {data.meses_em_aberto.join(', ')}
          </Text>
        ) : (
          <Text style={{ color: theme.textMuted }}>Sem meses em aberto detectados no histórico local.</Text>
        )}
        {(data.historico_faturas ?? []).slice(0, 12).map((f) => (
          <View key={f.id} style={{ gap: 2, marginTop: 6 }}>
            <Text style={{ color: theme.textMuted, fontSize: 13 }}>
              {formatDateBR(f.periodo_inicio ?? f.created_at)} · {f.status} · {formatBRLFromCentavos(f.valor_centavos)}
              {f.provedor ? ` · ${f.provedor}` : ''}
            </Text>
            {f.asaas_payment_id ? (
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>ASAAS payment: {f.asaas_payment_id}</Text>
            ) : null}
            {f.pdf_url ? (
              <Pressable onPress={() => void Linking.openURL(`${f.pdf_url}`)}>
                <Text style={{ color: theme.cadastroAction, fontWeight: '700', fontSize: 12 }}>Abrir PDF</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </ScreenCard>

      <ScreenCard>
        <SectionTitle>{assinaturaAvulso ? 'Limites efetivos (avulso + override)' : 'Limites efetivos (plano + override)'}</SectionTitle>
        <Meta label="Usuários (total)" value={String(efetivos?.usuarios ?? '—')} />
        {assinaturaAvulso ? (
          <Meta
            label="Composição usuários"
            value={`contratados ${Number(data.assinatura?.usuarios_contratados) || 0} · piso ${Number(data.assinatura?.usuarios_piso_anual) || Number(data.assinatura?.usuarios_contratados) || 0}`}
          />
        ) : efetivos?.override_usuarios == null && (efetivos?.plano_usuarios != null || efetivos?.usuarios_adicionais) ? (
          <Meta
            label="Composição usuários"
            value={`plano ${efetivos?.plano_usuarios ?? 0} + adicionais ${efetivos?.usuarios_adicionais ?? 0}`}
          />
        ) : efetivos?.override_usuarios != null ? (
          <Meta label="Override usuários" value={String(efetivos.override_usuarios)} />
        ) : null}
        <Meta label="Limite empresas (contratado)" value={String(efetivos?.empresas ?? '—')} />
        {assinaturaAvulso ? (
          <Meta
            label="Composição limite"
            value={`1 inclusa + ${efetivos?.empresas_adicionais ?? 0} extras · piso extras ${Number(data.assinatura?.empresas_piso_anual) || 0}`}
          />
        ) : efetivos?.override_empresas == null && efetivos?.plano_empresas != null ? (
          <Meta
            label="Composição limite"
            value={`inclusas ${efetivos.plano_empresas} + adicionais ${efetivos.empresas_adicionais ?? 0}`}
          />
        ) : efetivos?.override_empresas != null ? (
          <Meta label="Override empresas" value={String(efetivos.override_empresas)} />
        ) : null}
        {efetivos?.limite_empresas_enterprise != null ? (
          <Meta label="Teto Enterprise" value={String(efetivos.limite_empresas_enterprise)} />
        ) : null}
        <Meta label="Armazenamento (GB)" value={String(efetivos?.armazenamento_gb ?? '—')} />
        <Meta label="Limite IA mensal" value={String(efetivos?.tokens_ia_mes ?? '—')} />
        <Meta label="Saldo plano IA" value={String(data.assinatura?.credito_ia_saldo_plano ?? '—')} />
        <Meta label="Créditos IA extra" value={String(data.assinatura?.credito_ia_extra ?? 0)} />
        <Meta label="Ref. mês IA" value={String(data.assinatura?.credito_ia_mes_ref ?? '—')} />
        {!data.plano?.nome && data.assinatura?.plano_id ? (
          <Text style={{ color: theme.warning, fontSize: 12 }}>
            Plano #{data.assinatura.plano_id} não carregou — confira RLS em planos_assinatura ou nomes de colunas de limite.
          </Text>
        ) : null}
      </ScreenCard>

      <ScreenCard>
        <SectionTitle>Personalização de limites</SectionTitle>
        <Text style={{ color: theme.textMuted, fontSize: 13, marginBottom: 8 }}>
          {assinaturaAvulso
            ? 'Avulso: não reduza abaixo do piso do convite. Usuários = total contratado; empresas = total (1 inclusa + extras).'
            : 'Campos começam vazios. Preencha só o que deseja alterar — o restante permanece igual no banco.'}
        </Text>
        {!canEditLimits ? (
          <Text style={{ color: theme.warning, fontWeight: '600' }}>Seu papel não permite edição.</Text>
        ) : (
          <>
            <FormField
              label={assinaturaAvulso ? 'Usuários contratados (total)' : 'Usuários adicionais'}
              helper={
                assinaturaAvulso
                  ? `Vazio = não alterar · mínimo do piso: ${Number(data.assinatura?.usuarios_piso_anual) || Number(data.assinatura?.usuarios_contratados) || 1}`
                  : 'Vazio = não alterar · preenchido = novo total na assinatura'
              }
            >
              <FormInput keyboardType="number-pad" value={limU} onChangeText={setLimU} placeholder="—" />
            </FormField>
            <FormField label="Armazenamento (GB)" helper="Vazio = não alterar · preenchido = novo limite administrativo">
              <FormInput keyboardType="decimal-pad" value={limS} onChangeText={setLimS} placeholder="—" />
            </FormField>
            <FormField label="Créditos IA extra" helper="Vazio = não alterar · preenchido = soma ao saldo extra atual">
              <FormInput keyboardType="number-pad" value={limT} onChangeText={setLimT} placeholder="—" />
            </FormField>
            <FormField label="Motivo (auditoria)">
              <FormInput value={motivo} onChangeText={setMotivo} />
            </FormField>

            <PrimaryButton
              label={saveMutation.isPending ? 'Salvando…' : 'Salvar override'}
              loading={saveMutation.isPending}
              onPress={() => saveMutation.mutate()}
            />

            {saveMutation.isError ? (
              <Text selectable style={{ color: theme.error }}>
                {(saveMutation.error as Error).message}
              </Text>
            ) : null}

            {saveHint ? (
              <Text
                selectable
                style={{
                  color: saveHint.includes('auditoria') && saveHint.includes('salvos') ? theme.warning : theme.success,
                  fontWeight: '600',
                }}>
                {saveHint}
              </Text>
            ) : null}

            <SecondaryButton label="Recarregar" onPress={() => refetch()} />
          </>
        )}
      </ScreenCard>
      </>
      )}
      <Modal visible={pagamentoAberto} animationType="fade" transparent onRequestClose={() => setPagamentoAberto(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(7, 21, 38, 0.55)', justifyContent: 'center', padding: 16 }}>
          <View
            style={{
              width: '100%',
              maxWidth: 520,
              alignSelf: 'center',
              borderRadius: 18,
              borderWidth: 1,
              borderColor: theme.border,
              backgroundColor: theme.surface,
              padding: 18,
              gap: 14,
              maxHeight: '92%',
              overflow: 'hidden',
            }}>
            <Text style={{ color: theme.headerText, fontWeight: '800', fontSize: 18 }}>Novo link de pagamento</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, lineHeight: 18 }}>
              Este link não entra na mensalidade. Marque um ou mais serviços. O valor extra entra na soma. Cada geração
              cria um link novo. A ficha marca a contratação quando o pagamento for confirmado.
            </Text>
            <ScrollView
              ref={pagamentoScrollRef}
              style={{ maxHeight: 340, flexShrink: 1 }}
              contentContainerStyle={{ gap: 12 }}
              keyboardShouldPersistTaps="handled">
              {linkPagamentoGerado ? (
                <View
                  style={{
                    gap: 6,
                    padding: 12,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: theme.success,
                    backgroundColor: `${theme.success}14`,
                  }}>
                  <Text style={{ fontWeight: '800', color: theme.headerText }}>Link para copiar</Text>
                  <Text
                    selectable
                    style={{
                      color: theme.cadastroAction,
                      fontWeight: '700',
                      ...(Platform.OS === 'web' ? { wordBreak: 'break-all' as const } : null),
                    }}>
                    {linkPagamentoGerado}
                  </Text>
                </View>
              ) : null}
              {avisoPagamento ? (
                <Text
                  style={{
                    color: avisoPagamentoErro ? theme.error : theme.cadastroAction,
                    fontWeight: '700',
                  }}>
                  {avisoPagamento}
                </Text>
              ) : null}
              <EscolhaPagamentoExtra
                servicos={servicosPagamento}
                onServicos={setServicosPagamento}
                quantidade={qtdAvulsaPagamento}
                onQuantidade={setQtdAvulsaPagamento}
                valorExtra={valorExtraPagamento}
                onValorExtra={setValorExtraPagamento}
                precoImplantacao={precosReuniao.precoImplantacao}
                reunioesPacote={precosReuniao.reunioesPorImplantacao}
                precoAvulsa={precosReuniao.precoAvulsa}
              />
              {data.implantacao_contratada && servicosPagamento.includes('implantacao') ? (
                <Text style={{ color: theme.warning, fontWeight: '700' }}>Este cliente já contratou implantação.</Text>
              ) : null}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 10, flexShrink: 0 }}>
              <SecondaryButton label="Fechar" onPress={() => setPagamentoAberto(false)} style={{ flex: 1 }} />
              {linkPagamentoGerado ? (
                <PrimaryButton
                  label="Copiar link"
                  onPress={() => void copiarTexto(linkPagamentoGerado).then((ok) => {
                    const msg = ok ? 'Link copiado.' : 'Selecione o link e copie.';
                    setAvisoPagamentoErro(!ok);
                    setAvisoPagamento(msg);
                    setReuniaoMsg(msg);
                  })}
                  style={{ flex: 1 }}
                />
              ) : (
                <PrimaryButton
                  label={novoPagamentoMutation.isPending ? 'Gerando…' : 'Gerar link'}
                  loading={novoPagamentoMutation.isPending}
                  disabled={data.implantacao_contratada === true && servicosPagamento.includes('implantacao')}
                  onPress={() => novoPagamentoMutation.mutate()}
                  style={{ flex: 1 }}
                />
              )}
            </View>
          </View>
        </View>
      </Modal>
      <EnviarMensagemProntaModal
        clienteId={data.id}
        clienteNome={nome}
        telefoneCadastro={data.telefone || data.celular}
        visible={mensagemAberta}
        onClose={() => setMensagemAberta(false)}
      />
    </Screen>
  );
}

function rotuloLinkCliente(link: LinkPagamentoCliente): string {
  return rotuloLinkPagamentoServicos(link);
}

function rotuloMovimentoCredito(item: {
  delta: number;
  motivo: string;
  observacao?: string | null;
}): string {
  if (item.motivo === 'consultoria') return item.observacao?.trim() || 'Consultoria';
  if (item.motivo === 'implantacao') return `Implantação +${item.delta}`;
  if (item.motivo === 'avulsa') return `Reunião avulsa +${item.delta}`;
  if (item.motivo === 'baixa_manual') return 'Baixa manual −1';
  return `${item.delta > 0 ? `+${item.delta}` : item.delta} · ${item.motivo}`;
}

function Meta({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  return (
    <Text style={{ color: theme.textMuted, fontSize: 13, marginBottom: 4 }}>
      {label}: <Text style={{ color: theme.text, fontWeight: '600' }}>{value}</Text>
    </Text>
  );
}

function getStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    pad: { padding: 16 },
    mono: { fontFamily: 'SpaceMono', fontSize: 11, color: theme.text, opacity: 0.85, marginTop: 8 },
  });
}
