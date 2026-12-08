import { Pressable, View } from 'react-native';

import { Text } from '@/components/Themed';
import {
  HORAS_CONSULTORIA_MES,
  PRECO_CONSULTORIA,
} from '@/src/constants/implantacao-reunioes';
import { useTheme } from '@/src/contexts/ThemeContext';
import {
  montarCobrancaReuniaoConvite,
  type TipoCobrancaReuniaoConvite,
} from '@/src/services/repos/implantacao-reunioes-repo';
import { formatBRLFromReais } from '@/src/utils/format';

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
  tipo,
  onTipo,
  quantidade,
  onQuantidade,
  precoImplantacao,
  reunioesPacote,
  precoAvulsa,
}: {
  tipo: TipoCobrancaReuniaoConvite;
  onTipo: (next: TipoCobrancaReuniaoConvite) => void;
  quantidade: number;
  onQuantidade: (next: number) => void;
  precoImplantacao: number;
  reunioesPacote: number;
  precoAvulsa: number;
}) {
  const { theme } = useTheme();
  const cobranca = montarCobrancaReuniaoConvite({
    tipo,
    quantidadeAvulsa: quantidade,
    precoImplantacao,
    reunioesPorImplantacao: reunioesPacote,
    precoAvulsa,
  });
  const opcoes: Array<{ id: TipoCobrancaReuniaoConvite; titulo: string; detalhe: string }> = [
    {
      id: 'implantacao',
      titulo: `Implantação · ${formatBRLFromReais(precoImplantacao)}`,
      detalhe: `${reunioesPacote} reuniões. Cobrança única, fora do mensal. PIX e boleto à vista. No cartão, até 3x sem juros.`,
    },
    {
      id: 'avulsa',
      titulo: `Reuniões avulsas · ${formatBRLFromReais(precoAvulsa)} cada`,
      detalhe: 'A quantidade multiplica o valor de uma reunião. PIX, boleto ou cartão à vista.',
    },
    {
      id: 'consultoria',
      titulo: `Consultoria · ${formatBRLFromReais(PRECO_CONSULTORIA)}`,
      detalhe: `${HORAS_CONSULTORIA_MES} horas por mês. PIX, boleto ou cartão à vista, sem parcela e sem mensalidade. Para mais horas, outro link.`,
    },
  ];

  return (
    <View style={{ gap: 10 }}>
      {opcoes.map((opcao) => {
        const ativa = tipo === opcao.id;
        return (
          <Pressable
            key={opcao.id}
            accessibilityRole="button"
            onPress={() => onTipo(opcao.id)}
            style={{
              gap: 4,
              padding: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: ativa ? theme.cadastroAction : theme.border,
              backgroundColor: ativa ? `${theme.cadastroAction}14` : theme.surface,
            }}>
            <Text style={{ fontWeight: '800', color: theme.headerText }}>{opcao.titulo}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, lineHeight: 18 }}>{opcao.detalhe}</Text>
          </Pressable>
        );
      })}
      {tipo === 'avulsa' ? (
        <View style={{ gap: 8, paddingTop: 4 }}>
          <Text style={{ fontWeight: '700', color: theme.headerText }}>Quantidade</Text>
          <QtyStepper value={Math.max(1, quantidade)} onChange={onQuantidade} min={1} />
          <Text style={{ color: theme.textMuted, fontSize: 13 }}>
            {cobranca.reunioes_contratadas} × {formatBRLFromReais(precoAvulsa)} = {formatBRLFromReais(cobranca.valor_reuniao)}
          </Text>
        </View>
      ) : null}
      <Text style={{ fontWeight: '800', color: theme.headerText }}>
        Cobrança única: {formatBRLFromReais(cobranca.valor_reuniao)}
      </Text>
    </View>
  );
}
