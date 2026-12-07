# Implantação e saldo de reuniões

## Regras

- Cobrança **única** no Asaas (não entra no mensal):
  - Implantação **R$ 1.200** → **5** créditos
  - Reunião avulsa **R$ 300** → **+1** crédito
- Clientes **já existentes** na migration: `tem_reuniao`, `reunioes_ilimitadas` e `implantacao_contratada` = true (não consomem saldo).
- **Novos** (só convite mensal): aparecem em **Clientes**; entram em Acompanhamento / Pendências / Agendamentos só com `tem_reuniao = true` (após pagar implantação/avulsa ou toggle admin).
- Consumo: admin **baixa 1** na ficha (manual).

## Migration

`supabase/sql/migration_cliente_implantacao_reunioes.sql`

## Painel

- Pré-cadastro → botão **Contratação** no convite (e a mesma escolha ao criar o link). Implantação, quantidade de avulsas ou consultoria (R$ 4.320 à vista, 24h/mês, sem parcela e sem mensalidade). A avulsa grava quantidade × preço unitário em `admin_pre_cadastros.valor_reuniao`. Não entra no mensal.
- Ficha do cliente → bloco **Implantação / reuniões** (toggle, gerar cobrança, confirmar pagamento, baixar crédito).
- Edge `admin-stripe`: ops `definir_tem_reuniao`, `baixar_credito_reuniao`, `criar_cobranca_implantacao`, `criar_cobranca_reuniao_avulsa`, `confirmar_pagamento_reuniao`.
- Requer secret `ASAAS_API_KEY` (e opcional `ASAAS_ENV`) na function.
