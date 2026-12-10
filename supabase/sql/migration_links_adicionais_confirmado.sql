-- Data em que o Asaas confirmou o adicional gerado no convite.
-- A ficha do cliente oficial lê essa data junto com os links da própria ficha.

alter table public.admin_links_pagamento
  add column if not exists confirmado_em timestamptz;

comment on column public.admin_links_pagamento.confirmado_em is
  'Quando o Asaas confirmou este adicional. Fica vazio enquanto o link ainda não foi pago.';

comment on column public.admin_cliente_links_pagamento.confirmado_em is
  'Quando o Asaas confirmou este adicional. Fica vazio enquanto o link ainda não foi pago.';
