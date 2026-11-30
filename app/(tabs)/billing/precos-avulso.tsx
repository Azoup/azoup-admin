import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { BackLink } from '@/components/ui/BackLink';
import { FormField } from '@/components/ui/FormField';
import { FormInput } from '@/components/ui/FormInput';
import { PageHeader } from '@/components/ui/PageHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { Screen } from '@/components/ui/Screen';
import { ScreenCard } from '@/components/ui/ScreenCard';
import { Text } from '@/components/Themed';
import { useAdminAuth } from '@/src/contexts/AdminAuthContext';
import { useTheme } from '@/src/contexts/ThemeContext';
import { registrarAuditoria } from '@/src/services/audit';
import {
  atualizarPrecosAvulso,
  obterBillingSettings,
  parsePrecoAvulsoReais,
} from '@/src/services/repos/billing-repo';
import { formatBRLFromReais, formatDateTimeBR, mascaraReaisBR } from '@/src/utils/format';
import { quoteAvulso } from '@/src/utils/pre-cadastro-quote';

function formatarReaisCampo(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '99';
  return mascaraReaisBR(String(value).replace('.', ','));
}

export default function PrecosAvulsoScreen() {
  const { theme } = useTheme();
  const qc = useQueryClient();
  const { adminProfile, canManageBilling } = useAdminAuth();
  const [usuario, setUsuario] = useState('99');
  const [empresa, setEmpresa] = useState('99');
  const [moduloAmbos, setModuloAmbos] = useState('99');
  const [conciliacao, setConciliacao] = useState('99');
  const [integracao, setIntegracao] = useState('99');

  const { data, isLoading } = useQuery({
    queryKey: ['admin_billing_settings'],
    queryFn: obterBillingSettings,
  });

  useEffect(() => {
    if (!data) return;
    setUsuario(formatarReaisCampo(data.preco_usuario_avulso));
    setEmpresa(formatarReaisCampo(data.preco_empresa_avulso));
    setModuloAmbos(formatarReaisCampo(data.preco_modulo_ambos));
    setConciliacao(formatarReaisCampo(data.preco_conciliacao_avulso));
    setIntegracao(formatarReaisCampo(data.preco_integracao_avulso));
  }, [data]);

  const exemplo = (() => {
    try {
      const precos = {
        precoUsuario: parsePrecoAvulsoReais(usuario, 'usuário'),
        precoEmpresa: parsePrecoAvulsoReais(empresa, 'empresa'),
        precoModuloAmbos: parsePrecoAvulsoReais(moduloAmbos, 'Confec e PDV'),
        precoConciliacao: parsePrecoAvulsoReais(conciliacao, 'conciliação'),
        precoIntegracao: parsePrecoAvulsoReais(integracao, 'integração'),
      };
      const q = quoteAvulso({
        modulo: 'ambos',
        usuariosContratados: 3,
        empresasAdicionais: 3,
        conciliacaoContas: 1,
        integracoes: 1,
        ...precos,
        descontoAnualPercent: 0,
      });
      return { total: q.totalMensal, erro: null as string | null };
    } catch (e) {
      return { total: 0, erro: e instanceof Error ? e.message : 'Valor inválido' };
    }
  })();

  const mutation = useMutation({
    mutationFn: async () => {
      const precos = {
        preco_usuario_avulso: parsePrecoAvulsoReais(usuario, 'usuário'),
        preco_empresa_avulso: parsePrecoAvulsoReais(empresa, 'empresa'),
        preco_modulo_ambos: parsePrecoAvulsoReais(moduloAmbos, 'Confec e PDV'),
        preco_conciliacao_avulso: parsePrecoAvulsoReais(conciliacao, 'conciliação'),
        preco_integracao_avulso: parsePrecoAvulsoReais(integracao, 'integração'),
      };
      await atualizarPrecosAvulso(precos, adminProfile?.email ?? null);
      await registrarAuditoria(
        { id: adminProfile?.id, email: adminProfile?.email },
        {
          acao: 'BILLING_PRECOS_AVULSO_UPDATE',
          entidade: 'admin_billing_settings',
          entidade_id: '1',
          valores_anteriores: {
            preco_usuario_avulso: data?.preco_usuario_avulso ?? null,
            preco_empresa_avulso: data?.preco_empresa_avulso ?? null,
            preco_modulo_ambos: data?.preco_modulo_ambos ?? null,
            preco_conciliacao_avulso: data?.preco_conciliacao_avulso ?? null,
            preco_integracao_avulso: data?.preco_integracao_avulso ?? null,
          },
          valores_novos: precos,
        },
      );
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin_billing_settings'] });
    },
  });

  if (!canManageBilling) {
    return (
      <Screen>
        <Text style={{ color: theme.warning, fontWeight: '700' }}>Seu papel não pode alterar billing.</Text>
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackLink href="/billing" />
      <PageHeader
        title="Preços da cobrança avulsa"
        subtitle="Valores unitários do convite novo (modelo avulso). Não altera PDV assento, loja ou conciliação do fluxo legado."
      />

      {isLoading ? <Text style={{ color: theme.textMuted }}>Carregando…</Text> : null}

      <FormField label="Usuário (R$/mês)" required helper="Cada usuário, inclusive o primeiro.">
        <FormInput
          keyboardType="decimal-pad"
          value={usuario}
          onChangeText={(v) => setUsuario(mascaraReaisBR(v))}
          placeholder="99,00"
        />
      </FormField>
      <FormField label="Empresa adicional (R$/mês)" required helper="Além da 1 empresa inclusa.">
        <FormInput
          keyboardType="decimal-pad"
          value={empresa}
          onChangeText={(v) => setEmpresa(mascaraReaisBR(v))}
          placeholder="99,00"
        />
      </FormField>
      <FormField label="Confec e PDV juntos (R$/mês)" required helper="Acréscimo único na conta quando o módulo for ambos.">
        <FormInput
          keyboardType="decimal-pad"
          value={moduloAmbos}
          onChangeText={(v) => setModuloAmbos(mascaraReaisBR(v))}
          placeholder="99,00"
        />
      </FormField>
      <FormField label="Conciliação / banco (R$/mês)" required>
        <FormInput
          keyboardType="decimal-pad"
          value={conciliacao}
          onChangeText={(v) => setConciliacao(mascaraReaisBR(v))}
          placeholder="99,00"
        />
      </FormField>
      <FormField label="Integração / loja (R$/mês)" required>
        <FormInput
          keyboardType="decimal-pad"
          value={integracao}
          onChangeText={(v) => setIntegracao(mascaraReaisBR(v))}
          placeholder="99,00"
        />
      </FormField>

      <ScreenCard style={{ gap: 8 }}>
        <Text style={{ color: theme.headerText, fontWeight: '800' }}>Exemplo (3 usuários · ambos · 3 empresas · 1 banco · 1 loja)</Text>
        {exemplo.erro ? (
          <Text style={{ color: theme.error }}>{exemplo.erro}</Text>
        ) : (
          <Text style={{ color: theme.text, lineHeight: 22 }}>
            Mensal calculado: {formatBRLFromReais(exemplo.total)}
            {exemplo.total === 891 ? ' (bate com o contrato @ R$ 99).' : '.'}
          </Text>
        )}
      </ScreenCard>

      <Text style={{ color: theme.textMuted, fontSize: 13 }}>
        Último salvamento:{' '}
        {data?.updated_at ? formatDateTimeBR(data.updated_at) : '—'}
        {data?.updated_by_admin ? ` · ${data.updated_by_admin}` : ''}
      </Text>

      <PrimaryButton
        label={mutation.isPending ? 'Salvando…' : 'Salvar'}
        loading={mutation.isPending}
        onPress={() => mutation.mutate()}
      />

      {mutation.isSuccess ? (
        <Text style={{ color: theme.cadastroAction, fontWeight: '700' }}>Preços salvos. Valem no próximo convite avulso.</Text>
      ) : null}
      {mutation.error ? <Text style={{ color: theme.error }}>{(mutation.error as Error).message}</Text> : null}
    </Screen>
  );
}
