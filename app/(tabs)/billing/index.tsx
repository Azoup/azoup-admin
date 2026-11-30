import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Link } from 'expo-router';
import { Pressable } from 'react-native';

import { PageHeader } from '@/components/ui/PageHeader';
import { Screen } from '@/components/ui/Screen';
import { ScreenCard } from '@/components/ui/ScreenCard';
import { Text } from '@/components/Themed';
import { useTheme } from '@/src/contexts/ThemeContext';

const LINKS = [
  {
    href: '/billing/pre-cadastro' as const,
    title: 'Pré-cadastro ASAAS',
    body: 'Convite avulso (padrão) ou legado: define módulo/quantidades e gera o link do Confec para pagar.',
    icon: 'user-plus' as const,
  },
  {
    href: '/billing/precos-avulso' as const,
    title: 'Preços da cobrança avulsa',
    body: 'Usuário, empresa, Confec+PDV, conciliação e integração (admin_billing_settings).',
    icon: 'money' as const,
  },
  {
    href: '/billing/trial' as const,
    title: 'Período de teste padrão',
    body: 'Define admin_billing_settings.trial_dias_padrao sem precisar de deploy.',
    icon: 'clock-o' as const,
  },
  {
    href: '/billing/anual' as const,
    title: 'Desconto do plano anual',
    body: 'Percentual único no Anual do Asaas (admin_billing_settings.desconto_plano_anual_percent).',
    icon: 'tag' as const,
  },
  {
    href: '/billing/promocao' as const,
    title: 'Promoção de planos anuais',
    body: 'Campanha única da página /planos/asaas/promocao (evento com datas, desconto e meses grátis).',
    icon: 'bullhorn' as const,
  },
  {
    href: '/billing/coupons' as const,
    title: 'Cupons Stripe / Asaas',
    body: 'Cria cupom no Stripe ou só para o Confec Asaas (admin_coupons).',
    icon: 'ticket' as const,
  },
  {
    href: '/billing/plans' as const,
    title: 'Planos de assinatura',
    body: 'Visualização dos planos sincronizados com o núcleo do Azoup.',
    icon: 'list-alt' as const,
  },
];

export default function BillingHubScreen() {
  const { theme } = useTheme();

  return (
    <Screen scroll>
      <PageHeader title="Cobrança" subtitle="Pré-cadastro ASAAS, período de teste, desconto anual, promoção, cupons Stripe/Asaas e planos." />

      {LINKS.map((item) => (
        <Link key={item.href} href={item.href} asChild>
          <Pressable>
            <ScreenCard style={{ gap: 8 }}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: theme.headerText }}>
                <FontAwesome name={item.icon} size={16} color={theme.cadastroAction} /> {item.title}
              </Text>
              <Text style={{ color: theme.textMuted, lineHeight: 20 }}>{item.body}</Text>
            </ScreenCard>
          </Pressable>
        </Link>
      ))}
    </Screen>
  );
}
