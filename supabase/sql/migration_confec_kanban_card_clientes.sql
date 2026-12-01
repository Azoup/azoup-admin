-- Vários clientes por ticket Confec (mantém cliente_id principal no card).
-- Idempotente. Requer confec_kanban_cards + painel_admin_ativo().

create table if not exists public.confec_kanban_card_clientes (
  card_id uuid not null references public.confec_kanban_cards(id) on delete cascade,
  cliente_id uuid not null references public.clientes_azoup(id) on delete cascade,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (card_id, cliente_id)
);

create index if not exists idx_confec_kanban_card_clientes_cliente
  on public.confec_kanban_card_clientes (cliente_id);

-- Backfill: cliente principal já gravado no card.
insert into public.confec_kanban_card_clientes (card_id, cliente_id, position)
select c.id, c.cliente_id, 0
from public.confec_kanban_cards c
where c.cliente_id is not null
on conflict (card_id, cliente_id) do nothing;

alter table public.confec_kanban_card_clientes enable row level security;

grant select, insert, update, delete on table public.confec_kanban_card_clientes to authenticated;

drop policy if exists painel_confec_kanban_card_clientes_select on public.confec_kanban_card_clientes;
drop policy if exists painel_confec_kanban_card_clientes_insert on public.confec_kanban_card_clientes;
drop policy if exists painel_confec_kanban_card_clientes_update on public.confec_kanban_card_clientes;
drop policy if exists painel_confec_kanban_card_clientes_delete on public.confec_kanban_card_clientes;

create policy painel_confec_kanban_card_clientes_select
on public.confec_kanban_card_clientes for select to authenticated
using (public.painel_admin_ativo());

create policy painel_confec_kanban_card_clientes_insert
on public.confec_kanban_card_clientes for insert to authenticated
with check (public.painel_admin_ativo());

create policy painel_confec_kanban_card_clientes_update
on public.confec_kanban_card_clientes for update to authenticated
using (public.painel_admin_ativo())
with check (public.painel_admin_ativo());

create policy painel_confec_kanban_card_clientes_delete
on public.confec_kanban_card_clientes for delete to authenticated
using (public.painel_admin_ativo());

do $$
begin
  begin
    execute 'alter publication supabase_realtime add table public.confec_kanban_card_clientes';
  exception
    when duplicate_object then null;
  end;
end $$;
