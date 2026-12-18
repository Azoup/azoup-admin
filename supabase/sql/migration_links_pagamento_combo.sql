-- Link de pagamento pode somar implantação, reunião avulsa, consultoria e valor extra.
-- itens guarda cada serviço do link. Link de um serviço só continua com o tipo antigo.

alter table public.admin_links_pagamento
  add column if not exists itens jsonb;

alter table public.admin_cliente_links_pagamento
  add column if not exists itens jsonb;

alter table public.admin_links_pagamento
  drop constraint if exists admin_links_pagamento_tipo_check;

alter table public.admin_links_pagamento
  add constraint admin_links_pagamento_tipo_check
  check (tipo in ('implantacao', 'avulsa', 'consultoria', 'extra', 'combo'));

alter table public.admin_cliente_links_pagamento
  drop constraint if exists admin_cliente_links_pagamento_tipo_check;

alter table public.admin_cliente_links_pagamento
  add constraint admin_cliente_links_pagamento_tipo_check
  check (tipo in ('implantacao', 'avulsa', 'consultoria', 'extra', 'combo'));

comment on column public.admin_links_pagamento.itens is
  'Serviços somados neste link: tipo, quantidade, valor e horas. Vazio nos links de um serviço só.';

comment on column public.admin_cliente_links_pagamento.itens is
  'Serviços somados neste link: tipo, quantidade, valor e horas. Vazio nos links de um serviço só.';
