import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';

import { ClientsFiltersBar } from '@/components/ui/ClientsFiltersBar';
import { EnviarMensagemProntaModal } from '@/components/ui/EnviarMensagemProntaModal';
import { PageHeader } from '@/components/ui/PageHeader';
import { ScreenCard } from '@/components/ui/ScreenCard';
import { Text } from '@/components/Themed';
import { useAdminAuth } from '@/src/contexts/AdminAuthContext';
import { useTheme } from '@/src/contexts/ThemeContext';
import { listarClientesAzoup } from '@/src/services/repos/clientes-repo';
import { listarServicosStripeContratados, nomesServicosContratados } from '@/src/services/stripe-admin-api';
import {
  desmarcarMensagemEnviadaHoje,
  marcarMensagemEnviadaHoje,
} from '@/src/services/repos/mensagem-contato-repo';
import type { ClienteAzoupAdminView } from '@/src/types/azoup';
import {
  CLIENTES_FILTRO_INICIAL,
  filtrarClientes,
  temFiltroAtivo,
  type ClientesFiltroState,
} from '@/src/utils/clientes-filtro';
import { formatBRLFromCentavos, formatBRLFromReais, formatDateBR, formatYmdBR } from '@/src/utils/format';
import {
  dataCancelamentoAssinatura,
  dataVencimentoInadimplencia,
  isAssinaturaTrialExpirado,
  rotuloStatusAssinatura,
} from '@/src/utils/assinatura-status';
import {
  isAssinaturaAvulso,
  rotuloCicloCobranca,
  rotuloCupomAssinatura,
  rotuloPacoteAssinatura,
  rotuloPromocaoResumo,
  rotuloProvedor,
} from '@/src/utils/assinatura-asaas';
import { rotuloSaldoReunioes } from '@/src/services/repos/implantacao-reunioes-repo';
import { copiarTexto } from '@/src/utils/copiar-texto';
import { resolveClienteWhatsAppNumero, resolveClienteWhatsAppUrl } from '@/src/utils/whatsapp';
import { clientePrecisaChamar } from '@/src/services/repos/congelamento-repo';

const WHATSAPP_GREEN = '#25D366';
const MENSAGEM_OK = '#16a34a';

function nomeClienteLista(item: ClienteAzoupAdminView): string {
  return (
    item.nome_fantasia ??
    item.nome ??
    item.razao_social ??
    item.email ??
    `Cliente ${item.id.slice(0, 8)}`
  );
}

export default function ClientsListScreen() {
  const { theme } = useTheme();
  const { session } = useAdminAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [filtro, setFiltro] = useState<ClientesFiltroState>(CLIENTES_FILTRO_INICIAL);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [clienteMensagem, setClienteMensagem] = useState<ClienteAzoupAdminView | null>(null);
  const [whatsappCopiadoId, setWhatsappCopiadoId] = useState<string | null>(null);
  const [whatsappCopiaErroId, setWhatsappCopiaErroId] = useState<string | null>(null);

  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ['clientes_azoup_admin'],
    queryFn: listarClientesAzoup,
  });

  const servicosQ = useQuery({
    queryKey: ['stripe_servicos_contratados'],
    queryFn: listarServicosStripeContratados,
    staleTime: 5 * 60_000,
  });

  const clientes = data ?? [];
  const clientesFiltrados = useMemo(() => filtrarClientes(clientes, filtro), [clientes, filtro]);
  const filtroAtivo = temFiltroAtivo(filtro);

  async function copiarWhatsApp(cliente: ClienteAzoupAdminView) {
    const numero = resolveClienteWhatsAppNumero(cliente.celular, cliente.telefone);
    if (!numero) return;
    const ok = await copiarTexto(numero);
    setWhatsappCopiaErroId(ok ? null : cliente.id);
    if (!ok) return;
    setWhatsappCopiadoId(cliente.id);
    setTimeout(() => {
      setWhatsappCopiadoId((atual) => (atual === cliente.id ? null : atual));
    }, 2000);
  }

  async function alternarMensagemEnviada(cliente: ClienteAzoupAdminView) {
    if (togglingId) return;
    setTogglingId(cliente.id);
    const marcar = !cliente.mensagem_enviada_hoje;
    const adminEmail = session?.user?.email ?? null;

    qc.setQueryData<ClienteAzoupAdminView[]>(['clientes_azoup_admin'], (prev) =>
      (prev ?? []).map((c) => (c.id === cliente.id ? { ...c, mensagem_enviada_hoje: marcar } : c)),
    );

    try {
      if (marcar) {
        await marcarMensagemEnviadaHoje({ clienteId: cliente.id, adminEmail });
        router.push({
          pathname: '/(tabs)/conversas',
          params: { cliente_id: cliente.id },
        });
      } else {
        await desmarcarMensagemEnviadaHoje(cliente.id);
      }
    } catch (e) {
      qc.setQueryData<ClienteAzoupAdminView[]>(['clientes_azoup_admin'], (prev) =>
        (prev ?? []).map((c) =>
          c.id === cliente.id ? { ...c, mensagem_enviada_hoje: !marcar } : c,
        ),
      );
      throw e;
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <FlatList
        refreshing={isRefetching}
        onRefresh={() => refetch()}
        data={clientesFiltrados}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 8 }}>
            <PageHeader
              title="Clientes"
              subtitle="Lista com dados de assinatura, plano e histórico financeiro."
            />
            <ClientsFiltersBar
              value={filtro}
              onChange={setFiltro}
              total={clientes.length}
              filtrados={clientesFiltrados.length}
            />
          </View>
        }
        ListEmptyComponent={
          <View style={{ paddingHorizontal: 16 }}>
            {isLoading ? (
              <Text style={{ color: theme.textMuted }}>Carregando…</Text>
            ) : error ? (
              <Text style={{ color: theme.error }}>{(error as Error).message}</Text>
            ) : filtroAtivo ? (
              <Text style={{ color: theme.textMuted }}>Nenhum cliente encontrado com os filtros aplicados.</Text>
            ) : (
              <Text style={{ color: theme.textMuted }}>Nenhum cliente encontrado.</Text>
            )}
          </View>
        }
        renderItem={({ item }) => {
          const nome = nomeClienteLista(item);
          const whatsappUrl = resolveClienteWhatsAppUrl(item.celular, item.telefone);
          const whatsappNumero = resolveClienteWhatsAppNumero(item.celular, item.telefone);
          const whatsappCopiado = whatsappCopiadoId === item.id;
          const whatsappCopiaErro = whatsappCopiaErroId === item.id;
          const inicioSistema = item.created_at ?? item.assinatura?.data_inicio ?? item.assinatura?.criado_em ?? null;
          const mensagemOk = Boolean(item.mensagem_enviada_hoje);
          const alternando = togglingId === item.id;
          const statusAssinatura = rotuloStatusAssinatura(item.assinatura);
          const trialExpirado = isAssinaturaTrialExpirado(item.assinatura);
          const dataCancelamento = dataCancelamentoAssinatura(item.assinatura);
          const dataVencimento = dataVencimentoInadimplencia(item.assinatura);
          const servicos = nomesServicosContratados(item, servicosQ.data);
          const provedor = rotuloProvedor(item);
          const ciclo = rotuloCicloCobranca(item.assinatura?.ciclo_cobranca);
          const asaasStatus = `${item.assinatura?.asaas_status ?? ''}`.trim();

          return (
            <View style={{ marginHorizontal: 12, marginVertical: 6 }}>
              <ScreenCard style={{ gap: 10 }}>
                <View style={styles.row}>
                <Link href={`/clients/${item.id}`} asChild>
                  <Pressable style={styles.rowMain}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <Text style={[styles.rowTitle, { color: theme.headerText }]}>{nome}</Text>
                        {provedor !== '—' ? (
                          <Text
                            style={{
                              color: provedor === 'ASAAS' ? theme.cadastroAction : theme.textMuted,
                              fontWeight: '800',
                              fontSize: 11,
                              borderWidth: 1,
                              borderColor: provedor === 'ASAAS' ? theme.cadastroAction : theme.border,
                              borderRadius: 6,
                              paddingHorizontal: 6,
                              paddingVertical: 2,
                              overflow: 'hidden',
                            }}
                          >
                            {provedor}
                          </Text>
                        ) : null}
                        {item.tem_reuniao === true ? (
                          <Text
                            style={{
                              color: theme.success,
                              fontWeight: '800',
                              fontSize: 11,
                              borderWidth: 1,
                              borderColor: theme.success,
                              borderRadius: 6,
                              paddingHorizontal: 6,
                              paddingVertical: 2,
                              overflow: 'hidden',
                            }}
                          >
                            Reunião
                          </Text>
                        ) : null}
                      </View>
                      <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                        Matriz: {item.empresa_matriz_nome ?? '—'}
                        {item.empresa_matriz_cnpj ? ` · ${item.empresa_matriz_cnpj}` : ''}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                        {item.email ?? '—'} · {item.telefone ?? item.celular ?? '—'}
                      </Text>
                      {whatsappCopiado ? (
                        <Text style={{ color: theme.success, fontSize: 12, fontWeight: '700' }}>
                          WhatsApp copiado: {whatsappNumero}
                        </Text>
                      ) : null}
                      {whatsappCopiaErro ? (
                        <Text style={{ color: theme.error, fontSize: 12, fontWeight: '700' }}>
                          Não foi possível copiar. Número: {whatsappNumero}
                        </Text>
                      ) : null}
                      <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                        Cliente desde: {formatDateBR(inicioSistema)}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                        Plano: {item.plano?.nome ?? '—'}
                        {ciclo !== '—' ? ` · Ciclo: ${ciclo}` : ''} · Valor atual:{' '}
                        {item.assinatura?.valor_mensal_atual != null
                          ? formatBRLFromReais(item.assinatura.valor_mensal_atual)
                          : item.assinatura?.valor_atual_centavos != null
                            ? formatBRLFromCentavos(item.assinatura.valor_atual_centavos)
                            : formatBRLFromCentavos(item.plano?.valor_mensal_centavos)}
                        {`${item.assinatura?.ciclo_cobranca ?? ''}` === 'anual_parcelado' ? ' / mês equiv.' : ' / mês'}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                        Cupom: {rotuloCupomAssinatura(item.cupom)} · Promoção: {rotuloPromocaoResumo(item.assinatura)}
                      </Text>
                      {isAssinaturaAvulso(item.assinatura) ? (
                        <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700' }}>
                          Contratado: {rotuloPacoteAssinatura(item.assinatura)}
                        </Text>
                      ) : null}
                      <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                        Reuniões: {rotuloSaldoReunioes(item)}
                        {item.implantacao_contratada === true ? ' · Implantação contratada' : ''}
                        {(Number(item.reunioes_avulsas_contratadas) || 0) > 0
                          ? ` · ${Math.floor(Number(item.reunioes_avulsas_contratadas))} avulsas`
                          : ''}
                        {item.consultoria_contratada === true
                          ? ` · Consultoria ${Math.max(0, Math.floor(Number(item.consultoria_horas_mes) || 0))}h`
                          : ''}
                      </Text>
                      {servicos.length ? (
                        <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700' }}>
                          Serviços: {servicos.join(' · ')}
                        </Text>
                      ) : null}
                      <Text
                        style={{
                          color: trialExpirado ? theme.warning : theme.textMuted,
                          fontSize: 13,
                          fontWeight: trialExpirado ? '800' : '400',
                        }}
                      >
                        Assinatura: {statusAssinatura}
                        {asaasStatus ? ` · ASAAS ${asaasStatus}` : ''} · Falhas: {item.cobrancas_falhas ?? 0}
                      </Text>
                      {dataVencimento ? (
                        <Text style={{ color: theme.warning, fontWeight: '700', fontSize: 13 }}>
                          Venceu em: {formatYmdBR(dataVencimento)}
                        </Text>
                      ) : null}
                      {dataCancelamento ? (
                        <Text style={{ color: theme.error, fontWeight: '700', fontSize: 13 }}>
                          Cancelado em: {formatYmdBR(dataCancelamento)}
                        </Text>
                      ) : null}
                      {item.meses_em_aberto?.length ? (
                        <Text style={{ color: theme.warning, fontWeight: '700', fontSize: 13 }}>
                          Meses com pendência: {item.meses_em_aberto.join(', ')}
                        </Text>
                      ) : null}
                      {item.congelamento?.congelado ? (
                        <Text
                          style={{
                            color: clientePrecisaChamar(item.congelamento) ? theme.error : theme.cadastroAction,
                            fontWeight: '800',
                            fontSize: 13,
                          }}
                        >
                          {clientePrecisaChamar(item.congelamento)
                            ? `Chamar agora · retorno ${formatYmdBR(item.congelamento.data_retorno)}`
                            : `Congelado · chamar em ${formatYmdBR(item.congelamento.data_retorno)}`}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={{ fontSize: 24, color: theme.cadastroAction, opacity: 0.75 }}>›</Text>
                  </Pressable>
                </Link>

                <View style={styles.actions}>
                  <Pressable
                    accessibilityLabel={
                      mensagemOk
                        ? 'Mensagem enviada hoje — toque para desmarcar'
                        : 'Marcar mensagem enviada hoje e registrar conversa'
                    }
                    disabled={alternando}
                    onPress={() => {
                      void alternarMensagemEnviada(item).catch((e) => {
                        console.warn('[mensagem_diaria]', e);
                      });
                    }}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: mensagemOk ? `${MENSAGEM_OK}18` : theme.surfaceMuted,
                        borderColor: mensagemOk ? MENSAGEM_OK : theme.border,
                        opacity: alternando ? 0.6 : pressed ? 0.85 : 1,
                      },
                    ]}>
                    {alternando ? (
                      <ActivityIndicator size="small" color={mensagemOk ? MENSAGEM_OK : theme.textMuted} />
                    ) : (
                      <FontAwesome
                        name={mensagemOk ? 'check-circle' : 'circle-o'}
                        size={22}
                        color={mensagemOk ? MENSAGEM_OK : theme.textMuted}
                      />
                    )}
                  </Pressable>

                  <Pressable
                    accessibilityLabel={whatsappUrl ? 'Abrir WhatsApp do cliente' : 'Cliente sem telefone para WhatsApp'}
                    disabled={!whatsappUrl}
                    onPress={() => {
                      if (whatsappUrl) void Linking.openURL(whatsappUrl);
                    }}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: theme.surfaceMuted,
                        borderColor: theme.border,
                        opacity: !whatsappUrl ? 0.35 : pressed ? 0.85 : 1,
                      },
                    ]}>
                    <FontAwesome name="whatsapp" size={22} color={WHATSAPP_GREEN} />
                  </Pressable>

                  <Pressable
                    accessibilityLabel={
                      whatsappNumero
                        ? whatsappCopiado
                          ? 'WhatsApp copiado'
                          : 'Copiar WhatsApp do cliente'
                        : 'Cliente sem telefone para copiar WhatsApp'
                    }
                    disabled={!whatsappNumero}
                    onPress={() => {
                      void copiarWhatsApp(item);
                    }}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: whatsappCopiado ? `${WHATSAPP_GREEN}18` : theme.surfaceMuted,
                        borderColor: whatsappCopiado ? WHATSAPP_GREEN : theme.border,
                        opacity: !whatsappNumero ? 0.35 : pressed ? 0.85 : 1,
                      },
                    ]}>
                    <FontAwesome
                      name={whatsappCopiado ? 'check' : 'copy'}
                      size={18}
                      color={whatsappCopiado ? WHATSAPP_GREEN : theme.textMuted}
                    />
                  </Pressable>
                </View>
                </View>
                <Pressable
                  accessibilityLabel={`Enviar mensagem pronta para ${nome}`}
                  onPress={() => setClienteMensagem(item)}
                  style={({ pressed }) => [
                    styles.enviarBtn,
                    {
                      borderWidth: 1,
                      borderColor: theme.cadastroAction,
                      opacity: pressed ? 0.88 : 1,
                    },
                  ]}
                >
                  <Text style={{ color: theme.cadastroAction, fontWeight: '800', fontSize: 12 }}>
                    Enviar mensagem
                  </Text>
                </Pressable>
              </ScreenCard>
            </View>
          );
        }}
      />
      <EnviarMensagemProntaModal
        clienteId={clienteMensagem?.id ?? ''}
        clienteNome={clienteMensagem ? nomeClienteLista(clienteMensagem) : ''}
        telefoneCadastro={clienteMensagem?.telefone || clienteMensagem?.celular}
        visible={clienteMensagem != null}
        onClose={() => setClienteMensagem(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowTitle: { fontSize: 17, fontWeight: '800' },
  actions: { gap: 8 },
  actionBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  enviarBtn: {
    minHeight: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
