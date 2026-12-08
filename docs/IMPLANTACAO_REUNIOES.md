# Implantação e saldo de reuniões

## Regras

- Cobrança **única** no Asaas (não entra no mensal):
  - Implantação **R$ 1.200** → **5** créditos. No cartão, o cliente escolhe até **3x sem juros** (PIX e boleto seguem à vista). Reunião avulsa e consultoria não parcelam.
  - Reunião avulsa **R$ 300** cada → quantidade × crédito
  - Consultoria **R$ 4.320** → **24h/mês**, sem parcela e sem mensalidade. Outro pacote = outro link.
- Clientes **já existentes** na migration: `tem_reuniao`, `reunioes_ilimitadas` e `implantacao_contratada` = true (não consomem saldo).
- **Novos** (só convite mensal): aparecem em **Clientes**; entram em Acompanhamento / Pendências / Agendamentos só com `tem_reuniao = true` (após pagar implantação/avulsa ou toggle admin).
- Consumo: admin **baixa 1** na ficha (manual).

## Migration

`supabase/sql/migration_cliente_implantacao_reunioes.sql`

`supabase/sql/migration_cliente_consultoria.sql`

## Painel

- Pré-cadastro → botão **Novo pagamento** no card. Gera um link Asaas separado do convite da assinatura: implantação, reunião avulsa (quantidade × preço) ou consultoria (R$ 4.320 à vista, 24h/mês, sem parcela e sem mensalidade). Cada clique cria um link novo.
- Ficha do cliente → bloco **Implantação, reuniões e consultoria**. Mostra se contratou implantação, reunião avulsa e consultoria. O botão **Novo pagamento** gera um link Asaas separado da mensalidade (implantação, avulsa com quantidade ou consultoria). A contratação só fica marcada depois que o pagamento é confirmado.
- Edge `admin-stripe`: ops `definir_tem_reuniao`, `baixar_credito_reuniao`, `criar_cobranca_implantacao`, `criar_cobranca_reuniao_avulsa`, `criar_link_pagamento_cliente`, `confirmar_link_pagamento_cliente`, `confirmar_pagamento_reuniao`.
- Requer secret `ASAAS_API_KEY` (e opcional `ASAAS_ENV`) na function.
