-- Consultoria e registro do que o cliente contratou (implantação, reunião avulsa, consultoria).
-- Cada link é cobrança única no Asaas, fora da mensalidade.

alter table public.clientes_azoup
  add column if not exists consultoria_contratada boolean not null default false,
  add column if not exists consultoria_horas_mes integer not null default 0,
  add column if not exists consultoria_contratos integer not null default 0,
  add column if not exists consultoria_asaas_payment_id text,
  add column if not exists reunioes_avulsas_contratadas integer not null default 0;

comment on column public.clientes_azoup.consultoria_contratada is
  'Já pagou ao menos um pacote de consultoria (R$ 4320, 24h/mês, pagamento único).';
comment on column public.clientes_azoup.consultoria_horas_mes is
  'Horas de consultoria somadas dos pacotes pagos. Cada pacote soma 24.';
comment on column public.clientes_azoup.consultoria_contratos is
  'Quantidade de pacotes de consultoria pagos. Outro pacote = outro link.';
comment on column public.clientes_azoup.reunioes_avulsas_contratadas is
  'Total de reuniões avulsas pagas (não é o saldo restante).';

update public.clientes_azoup c
set reunioes_avulsas_contratadas = s.total
from (
  select cliente_id, sum(delta)::integer as total
  from public.admin_cliente_reuniao_creditos
  where motivo = 'avulsa' and delta > 0
  group by cliente_id
) s
where c.id = s.cliente_id
  and c.reunioes_avulsas_contratadas = 0;

do $$
declare r record;
begin
  for r in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'admin_cliente_reuniao_creditos'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%motivo%'
  loop
    execute format('alter table public.admin_cliente_reuniao_creditos drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.admin_cliente_reuniao_creditos
  drop constraint if exists admin_cliente_reuniao_creditos_motivo_check;

alter table public.admin_cliente_reuniao_creditos
  add constraint admin_cliente_reuniao_creditos_motivo_check
  check (motivo in (
    'implantacao',
    'avulsa',
    'consultoria',
    'baixa_manual',
    'ajuste_admin',
    'liberacao_pagamento'
  ));

create table if not exists public.admin_cliente_links_pagamento (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes_azoup(id) on delete cascade,
  tipo text not null,
  quantidade integer not null default 1,
  valor numeric(12,2) not null,
  consultoria_horas_mes integer not null default 0,
  asaas_payment_id text,
  invoice_url text,
  bank_slip_url text,
  status text,
  confirmado_em timestamptz,
  criado_por_admin text,
  criado_em timestamptz not null default now(),
  constraint admin_cliente_links_pagamento_tipo_check
    check (tipo in ('implantacao', 'avulsa', 'consultoria'))
);

create index if not exists admin_cliente_links_pagamento_cliente_idx
  on public.admin_cliente_links_pagamento (cliente_id, criado_em desc);

comment on table public.admin_cliente_links_pagamento is
  'Cobrança única do cliente já cadastrado: implantação, reunião avulsa ou consultoria. Fora da mensalidade.';

alter table public.admin_cliente_links_pagamento enable row level security;

drop policy if exists painel_admin_cliente_links_pagamento_select on public.admin_cliente_links_pagamento;

create policy painel_admin_cliente_links_pagamento_select
on public.admin_cliente_links_pagamento
for select
to authenticated
using (public.painel_admin_ativo());

grant select on public.admin_cliente_links_pagamento to authenticated;
