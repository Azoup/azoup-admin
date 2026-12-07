-- Links de pagamento separados do convite da assinatura.
-- Cada linha é uma cobrança única no Asaas: implantação, reunião avulsa ou consultoria.
-- Não parcela e não entra na mensalidade do sistema.

create table if not exists public.admin_links_pagamento (
  id uuid primary key default gen_random_uuid(),
  pre_cadastro_id uuid not null references public.admin_pre_cadastros(id) on delete cascade,
  tipo text not null,
  quantidade integer not null default 1,
  valor numeric(12,2) not null,
  consultoria_horas_mes integer not null default 0,
  asaas_payment_id text,
  invoice_url text,
  bank_slip_url text,
  status text,
  criado_por_admin text,
  criado_em timestamptz not null default now(),
  constraint admin_links_pagamento_tipo_check
    check (tipo in ('implantacao', 'avulsa', 'consultoria'))
);

create index if not exists admin_links_pagamento_pre_cadastro_idx
  on public.admin_links_pagamento (pre_cadastro_id, criado_em desc);

comment on table public.admin_links_pagamento is
  'Cobrança única fora do convite: implantação, reunião avulsa ou consultoria. Cada registro é um link de pagamento próprio.';

-- O convite da assinatura não carrega essas cobranças.
update public.admin_pre_cadastros
set cobranca_reuniao_tipo = null,
    reunioes_contratadas = 0,
    valor_reuniao = 0,
    consultoria_horas_mes = 0
where cobranca_reuniao_tipo is not null
   or coalesce(reunioes_contratadas, 0) <> 0
   or coalesce(valor_reuniao, 0) <> 0
   or coalesce(consultoria_horas_mes, 0) <> 0;

alter table public.admin_links_pagamento enable row level security;

drop policy if exists painel_admin_links_pagamento_select on public.admin_links_pagamento;

create policy painel_admin_links_pagamento_select
on public.admin_links_pagamento
for select
to authenticated
using (public.painel_admin_ativo());

grant select on public.admin_links_pagamento to authenticated;
