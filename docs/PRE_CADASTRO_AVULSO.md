# Pré-cadastro ASAAS — cobrança avulsa

Contrato do painel alinhado a `RNWebSupabase/docs/PAINEL_ADMIN_CONVITE_AVULSO.md`.

## Migration

Rode no Supabase compartilhado **antes** do primeiro convite novo:

`supabase/sql/migration_asaas_cobranca_avulsa.sql`

## Convite novo (único modelo no painel)

O formulário de pré-cadastro só gera convite avulso (sem toggle legado).

- `modelo_cobranca = avulso`
- `modulo_cobranca` = `confec` | `pdv` | `ambos`
- `usuarios_contratados` ≥ 1 (não use `usuarios_adicionais`)
- `empresas_adicionais`, `conciliacao_contas`, `ecommerce_lojas`
- `tef_maquininhas` ≥ 0 (só com módulo `pdv` ou `ambos`). R$ 99 por maquininha/mês, na mesma fatura. Não cria loja Smart TEF e não grava `pdv_assentos`.

Migration: `supabase/sql/migration_pre_cadastro_tef.sql`

O seletor só cobra. Não liga a maquininha, não cria loja Smart TEF e não chama a API. O pareamento é depois, no PDV (Configurações → TEF). Não usar o botão “Assinar dispositivo” do PDV em quem já veio com quantidade no convite. O Confec não cobra TEF no Trial; enquanto o boleto estiver aberto, `pdv_tef_dispositivos_contratados` fica 0.
- `somente_anual` (padrão `false`). `true` = o checkout deste convite não mostra a mensalidade; só o plano anual.
O link do convite cobra só a assinatura do sistema. Implantação, reunião avulsa e consultoria não entram nesse link.

No card do convite, **Novo pagamento** gera outro link no Asaas, um por vez:

- Implantação: R$ 1.200, 5 reuniões, pagamento único. No cartão, até 3x sem juros. PIX e boleto seguem à vista.
- Reunião avulsa: quantidade × R$ 300, pagamento único.
- Consultoria: R$ 4.320 à vista, sem parcela e sem mensalidade, com direito a 24 horas por mês. Para mais consultoria, outro link.

Esses links ficam em `admin_links_pagamento`. O Confec não deve somar isso na cobrança do convite.

Migration: `supabase/sql/migration_links_pagamento_extra.sql`
- `plano_id` pode ser null (Confec usa o plano interno **Avulso**)

Migration: `supabase/sql/migration_pre_cadastro_somente_anual.sql`

Preços em `admin_billing_settings`: `preco_usuario_avulso`, `preco_empresa_avulso`, `preco_modulo_ambos`, `preco_conciliacao_avulso`, `preco_integracao_avulso` (tela Cobrança → Preços da cobrança avulsa).

Quote: `src/utils/pre-cadastro-quote.ts` → `quoteAvulso` (espelho Confec). Exemplo @ 99: 3 users + ambos + 3 empresas + 1 banco + 1 loja = **R$ 891**/mês.

## Ficha do cliente

Se `assinaturas_clientes.modelo_cobranca = avulso`, a ficha mostra módulo, contratados e pisos — sem troca de plano. Overrides não podem reduzir abaixo do piso do convite.
