import { Pressable, View } from 'react-native';

import { Text } from '@/components/Themed';
import { FormField } from '@/components/ui/FormField';
import { FormInput } from '@/components/ui/FormInput';
import {
  HORAS_CONSULTORIA_MES,
  PRECO_CONSULTORIA,
} from '@/src/constants/implantacao-reunioes';
import { useTheme } from '@/src/contexts/ThemeContext';
import {
  montarCobrancaReuniaoConvite,
  type ServicoLinkPagamento,
} from '@/src/services/repos/implantacao-reunioes-repo';
import { formatBRLFromReais, mascaraReaisBR, parseReaisBR } from '@/src/utils/format';

function clampQty(value: number, min: number): number {
  if (!Number.isFinite(value) || value < min) return min;
  return Math.floor(value);
}

function QtyStepper({
  value,
  onChange,
  min = 1,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
}) {
  const { theme } = useTheme();
  const atual = clampQty(value, min);
  const podeMenos = atual > min;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Diminuir"
        disabled={!podeMenos}
        onPress={() => onChange(clampQty(atual - 1, min))}
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.surfaceMuted,
          borderWidth: 1,
          borderColor: theme.borderInput,
          opacity: podeMenos ? 1 : 0.4,
        }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: theme.headerText, lineHeight: 22 }}>−</Text>
      </Pressable>
      <Text style={{ minWidth: 28, textAlign: 'center', fontSize: 17, fontWeight: '800', color: theme.headerText }}>
        {atual}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Aumentar"
        onPress={() => onChange(clampQty(atual + 1, min))}
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.cadastroAction,
        }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: theme.cadastroActionText, lineHeight: 22 }}>+</Text>
      </Pressable>
    </View>
  );
}

export function EscolhaPagamentoExtra({
  servicos,
  onServicos,
  quantidade,
  onQuantidade,
  valorExtra,
  onValorExtra,
  precoImplantacao,
  reunioesPacote,
  precoAvulsa,
}: {
  servicos: ServicoLinkPagamento[];
  onServicos: (next: ServicoLinkPagamento[]) => void;
  quantidade: number;
  onQuantidade: (next: number) => void;
  valorExtra: string;
  onValorExtra: (next: string) => void;
  precoImplantacao: number;
  reunioesPacote: number;
  precoAvulsa: number;
}) {
  const { theme } = useTheme();
  const marcado = (id: ServicoLinkPagamento) => servicos.includes(id);
  const qtd = clampQty(quantidade, 1);
  const valorAvulsa = montarCobrancaReuniaoConvite({
    tipo: 'avulsa',
    quantidadeAvulsa: qtd,
    precoImplantacao,
    reunioesPorImplantacao: reunioesPacote,
    precoAvulsa,
  }).valor_reuniao;
  const extraNum = marcado('extra') ? parseReaisBR(valorExtra) : null;
  const total =
    (marcado('implantacao') ? precoImplantacao : 0) +
    (marcado('avulsa') ? valorAvulsa : 0) +
    (marcado('consultoria') ? PRECO_CONSULTORIA : 0) +
    (extraNum ?? 0);
  const parcelavel = marcado('implantacao') && !marcado('avulsa') && !marcado('consultoria');

  const opcoes: Array<{ id: ServicoLinkPagamento; titulo: string; detalhe: string }> = [
    {
      id: 'implantacao',
      titulo: `Implantação · ${formatBRLFromReais(precoImplantacao)}`,
      detalhe: `${reunioesPacote} reuniões. Cobrança única, fora do mensal.`,
    },
    {
      id: 'avulsa',
      titulo: `Reuniões avulsas · ${formatBRLFromReais(precoAvulsa)} cada`,
      detalhe: 'A quantidade multiplica o valor de uma reunião.',
    },
    {
      id: 'consultoria',
      titulo: `Consultoria · ${formatBRLFromReais(PRECO_CONSULTORIA)}`,
      detalhe: `${HORAS_CONSULTORIA_MES} horas por mês, sem mensalidade.`,
    },
    {
      id: 'extra',
      titulo: 'Valor extra',
      detalhe: 'Digite o valor desta cobrança. Ele entra na soma do link.',
    },
  ];

  function alternar(id: ServicoLinkPagamento) {
    onServicos(marcado(id) ? servicos.filter((item) => item !== id) : [...servicos, id]);
  }

  return (
    <View style={{ gap: 10 }}>
      {opcoes.map((opcao) => {
        const ativa = marcado(opcao.id);
        return (
          <Pressable
            key={opcao.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: ativa }}
            onPress={() => alternar(opcao.id)}
            style={{
              gap: 4,
              padding: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: ativa ? theme.cadastroAction : theme.border,
              backgroundColor: ativa ? `${theme.cadastroAction}14` : theme.surface,
            }}>
            <Text style={{ fontWeight: '800', color: theme.headerText }}>
              {ativa ? '✓ ' : ''}
              {opcao.titulo}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, lineHeight: 18 }}>{opcao.detalhe}</Text>
          </Pressable>
        );
      })}
      {marcado('avulsa') ? (
        <View style={{ gap: 8, paddingTop: 4 }}>
          <Text style={{ fontWeight: '700', color: theme.headerText }}>Quantidade de reuniões avulsas</Text>
          <QtyStepper value={qtd} onChange={onQuantidade} min={1} />
          <Text style={{ color: theme.textMuted, fontSize: 13 }}>
            {qtd} × {formatBRLFromReais(precoAvulsa)} = {formatBRLFromReais(valorAvulsa)}
          </Text>
        </View>
      ) : null}
      {marcado('extra') ? (
        <FormField label="Valor extra">
          <FormInput
            value={valorExtra}
            onChangeText={(v) => onValorExtra(mascaraReaisBR(v))}
            placeholder="0,00"
            keyboardType="decimal-pad"
          />
        </FormField>
      ) : null}
      <Text style={{ fontWeight: '800', color: theme.headerText }}>
        Cobrança única: {formatBRLFromReais(total)}
      </Text>
      <Text style={{ color: theme.textMuted, fontSize: 13, lineHeight: 18 }}>
        {parcelavel
          ? 'PIX e boleto à vista. No cartão, até 3x sem juros.'
          : 'PIX, boleto ou cartão à vista.'}
      </Text>
    </View>
  );
}
