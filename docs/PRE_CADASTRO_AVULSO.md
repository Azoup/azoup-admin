# Pré-cadastro ASAAS — cobrança avulsa

Contrato do painel alinhado a `RNWebSupabase/docs/PAINEL_ADMIN_CONVITE_AVULSO.md`.

## Migration

Rode no Supabase compartilhado **antes** do primeiro convite novo:

`supabase/sql/migration_asaas_cobranca_avulsa.sql`

## Convite novo (padrão no painel)

- `modelo_cobranca = avulso`
- `modulo_cobranca` = `confec` | `pdv` | `ambos`
- `usuarios_contratados` ≥ 1 (não use `usuarios_adicionais`)
- `empresas_adicionais`, `conciliacao_contas`, `ecommerce_lojas`
- `plano_id` pode ser null (Confec usa o plano interno **Avulso**)

Preços em `admin_billing_settings`: `preco_usuario_avulso`, `preco_empresa_avulso`, `preco_modulo_ambos`, `preco_conciliacao_avulso`, `preco_integracao_avulso` (tela Cobrança → Preços da cobrança avulsa).

Quote: `src/utils/pre-cadastro-quote.ts` → `quoteAvulso` (espelho Confec). Exemplo @ 99: 3 users + ambos + 3 empresas + 1 banco + 1 loja = **R$ 891**/mês.

## Convite legado

Toggle “Convite legado” no pré-cadastro: plano nomeado + `usuarios_adicionais` + PDV assento + preços antigos. Ver `docs/PRE_CADASTRO_ASAAS_CONFEC.md`.

## Ficha do cliente

Se `assinaturas_clientes.modelo_cobranca = avulso`, a ficha mostra módulo, contratados e pisos — sem troca de plano. Overrides não podem reduzir abaixo do piso do convite.
