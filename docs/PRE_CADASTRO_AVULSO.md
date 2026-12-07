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
- `cobranca_reuniao_tipo` null, `implantacao`, `avulsa` ou `consultoria`. Cobrança única, fora do mensal e do anual.
- `reunioes_contratadas`: na implantação é o pacote (padrão 5); na avulsa é a quantidade escolhida; na consultoria fica 0.
- `valor_reuniao`: implantação = preço do pacote (padrão R$ 1.200). Avulsa = quantidade × preço unitário (padrão R$ 300). Consultoria = R$ 4.320, à vista, sem parcela.
- `consultoria_horas_mes`: 24 quando o tipo é consultoria. O direito é de 24 horas por mês, mas o pagamento não se repete. Para mais consultoria, outro link.

Migration: `supabase/sql/migration_pre_cadastro_reuniao.sql` e `supabase/sql/migration_pre_cadastro_consultoria.sql`

O Confec cobra `valor_reuniao` uma vez no Asaas, em um único pagamento, sem parcelar e sem criar assinatura. Depois do pagamento de implantação ou avulsa, credita `reunioes_contratadas` e marca `tem_reuniao`. Na implantação também marca `implantacao_contratada`. Na consultoria libera 24 horas por mês daquele pagamento, sem recorrência. Tipo null ou valor 0 não gera essa cobrança.
- `plano_id` pode ser null (Confec usa o plano interno **Avulso**)

Migration: `supabase/sql/migration_pre_cadastro_somente_anual.sql`

Preços em `admin_billing_settings`: `preco_usuario_avulso`, `preco_empresa_avulso`, `preco_modulo_ambos`, `preco_conciliacao_avulso`, `preco_integracao_avulso` (tela Cobrança → Preços da cobrança avulsa).

Quote: `src/utils/pre-cadastro-quote.ts` → `quoteAvulso` (espelho Confec). Exemplo @ 99: 3 users + ambos + 3 empresas + 1 banco + 1 loja = **R$ 891**/mês.

## Ficha do cliente

Se `assinaturas_clientes.modelo_cobranca = avulso`, a ficha mostra módulo, contratados e pisos — sem troca de plano. Overrides não podem reduzir abaixo do piso do convite.
