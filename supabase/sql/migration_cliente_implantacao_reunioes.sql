-- Implantação e saldo de reuniões (acompanhamento só com tem_reuniao).
-- Clientes já existentes: tem_reuniao + ilimitadas + implantação contratada.
-- Novos: só após pagar implantação (R$1200 / 5) ou reunião avulsa (R$300 / +1), ou toggle admin.

alter table public.clientes_azoup
  add column if not exists tem_reuniao boolean not null default false,
  add column if not exists reunioes_ilimitadas boolean not null default false,
  add column if not exists reunioes_saldo integer not null default 0,
  add column if not exists implantacao_contratada boolean not null default false,
  add column if not exists implantacao_asaas_payment_id text,
  add column if not exists reuniao_avulsa_asaas_payment_id text;

comment on column public.clientes_azoup.tem_reuniao is
  'Elegível a Acompanhamento, Pendências e Agendamentos (picker/vínculo).';
comment on column public.clientes_azoup.reunioes_ilimitadas is
  'true = clientes legados; não consome reunioes_saldo.';
comment on column public.clientes_azoup.reunioes_saldo is
  'Créditos de reunião restantes (novos). Baixa manual no painel.';
comment on column public.clientes_azoup.implantacao_contratada is
  'Já comprou o pacote de implantação (R$1200 / 5 reuniões).';

-- Backfill: quem já existia na data desta migration entra ilimitado.
update public.clientes_azoup
set
  tem_reuniao = true,
  reunioes_ilimitadas = true,
  implantacao_contratada = true
where tem_reuniao = false
  and reunioes_ilimitadas = false
  and implantacao_contratada = false
  and reunioes_saldo = 0;

create table if not exists public.admin_cliente_reuniao_creditos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes_azoup(id) on delete cascade,
  delta integer not null,
  motivo text not null
    check (motivo in (
      'implantacao',
      'avulsa',
      'baixa_manual',
      'ajuste_admin',
      'liberacao_pagamento'
    )),
  asaas_payment_id text,
  admin_email text,
  observacao text,
  created_at timestamptz not null default now()
);

create index if not exists admin_cliente_reuniao_creditos_cliente_idx
  on public.admin_cliente_reuniao_creditos (cliente_id, created_at desc);

create index if not exists clientes_azoup_tem_reuniao_idx
  on public.clientes_azoup (tem_reuniao)
  where tem_reuniao = true;

comment on table public.admin_cliente_reuniao_creditos is
  'Histórico de créditos de reunião (implantação, avulsa, baixa manual, ajuste).';

alter table public.admin_billing_settings
  add column if not exists preco_implantacao numeric(10,2) not null default 1200,
  add column if not exists reunioes_por_implantacao integer not null default 5,
  add column if not exists preco_reuniao_avulsa numeric(10,2) not null default 300;

comment on column public.admin_billing_settings.preco_implantacao is
  'Cobrança única Asaas da implantação (não entra no mensal).';
comment on column public.admin_billing_settings.reunioes_por_implantacao is
  'Créditos concedidos ao pagar a implantação.';
comment on column public.admin_billing_settings.preco_reuniao_avulsa is
  'Cobrança única Asaas por reunião avulsa (+1 crédito).';

alter table public.admin_cliente_reuniao_creditos enable row level security;

drop policy if exists painel_admin_reuniao_creditos_select on public.admin_cliente_reuniao_creditos;
drop policy if exists painel_admin_reuniao_creditos_insert on public.admin_cliente_reuniao_creditos;

create policy painel_admin_reuniao_creditos_select
on public.admin_cliente_reuniao_creditos
for select
to authenticated
using (public.painel_admin_ativo());

create policy painel_admin_reuniao_creditos_insert
on public.admin_cliente_reuniao_creditos
for insert
to authenticated
with check (public.painel_admin_ativo(array['owner', 'manager']::text[]));

grant select, insert on public.admin_cliente_reuniao_creditos to authenticated;
