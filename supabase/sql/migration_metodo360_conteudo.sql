-- Conteúdo editável do Método 360 (5 missões).
-- O progresso do cliente continua em metodo360_progresso_tarefa, pela chave tarefa.id.
-- A tabela antiga metodo360_checklist_itens permanece só como histórico das 7 missões.

create table if not exists public.metodo360_trilha (
  id integer primary key default 1 check (id = 1),
  titulo text not null,
  texto_home text not null,
  frase_conclusao text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.metodo360_missao (
  numero integer primary key,
  codigo text not null,
  titulo text not null,
  icone text not null default 'flag',
  objetivo text not null default '',
  resultado text not null default '',
  frase_conquista text not null default '',
  ordem integer not null default 0,
  ativa boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.metodo360_topico (
  id text primary key,
  missao_numero integer not null references public.metodo360_missao(numero),
  titulo text not null,
  icone text not null default 'list-outline',
  ordem integer not null default 0,
  ativo boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.metodo360_tarefa (
  id text primary key,
  topico_id text not null references public.metodo360_topico(id),
  missao_numero integer not null references public.metodo360_missao(numero),
  codigo text not null unique,
  nome text not null,
  tela_referencia text,
  criterio_verificacao text,
  youtube_url text,
  opcional boolean not null default false,
  ordem integer not null default 0,
  ativa boolean not null default true,
  guia_intro text,
  guia_passos jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists metodo360_topico_missao_idx
  on public.metodo360_topico (missao_numero, ordem);

create index if not exists metodo360_tarefa_missao_idx
  on public.metodo360_tarefa (missao_numero, ordem);

alter table public.metodo360_trilha enable row level security;
alter table public.metodo360_missao enable row level security;
alter table public.metodo360_topico enable row level security;
alter table public.metodo360_tarefa enable row level security;

drop policy if exists metodo360_trilha_leitura on public.metodo360_trilha;
drop policy if exists metodo360_missao_leitura on public.metodo360_missao;
drop policy if exists metodo360_topico_leitura on public.metodo360_topico;
drop policy if exists metodo360_tarefa_leitura on public.metodo360_tarefa;
drop policy if exists painel_metodo360_trilha_select on public.metodo360_trilha;
drop policy if exists painel_metodo360_missao_select on public.metodo360_missao;
drop policy if exists painel_metodo360_topico_select on public.metodo360_topico;
drop policy if exists painel_metodo360_tarefa_select on public.metodo360_tarefa;
drop policy if exists painel_metodo360_trilha_write on public.metodo360_trilha;
drop policy if exists painel_metodo360_missao_insert on public.metodo360_missao;
drop policy if exists painel_metodo360_missao_update on public.metodo360_missao;
drop policy if exists painel_metodo360_topico_insert on public.metodo360_topico;
drop policy if exists painel_metodo360_topico_update on public.metodo360_topico;
drop policy if exists painel_metodo360_tarefa_insert on public.metodo360_tarefa;
drop policy if exists painel_metodo360_tarefa_update on public.metodo360_tarefa;

create policy metodo360_trilha_leitura
on public.metodo360_trilha for select to authenticated
using (true);

create policy metodo360_missao_leitura
on public.metodo360_missao for select to authenticated
using (ativa = true or public.painel_admin_ativo());

create policy metodo360_topico_leitura
on public.metodo360_topico for select to authenticated
using (ativo = true or public.painel_admin_ativo());

create policy metodo360_tarefa_leitura
on public.metodo360_tarefa for select to authenticated
using (ativa = true or public.painel_admin_ativo());

create policy painel_metodo360_trilha_write
on public.metodo360_trilha for update to authenticated
using (public.painel_admin_ativo(array['owner', 'manager']::text[]))
with check (public.painel_admin_ativo(array['owner', 'manager']::text[]));

create policy painel_metodo360_missao_insert
on public.metodo360_missao for insert to authenticated
with check (public.painel_admin_ativo(array['owner', 'manager']::text[]));

create policy painel_metodo360_missao_update
on public.metodo360_missao for update to authenticated
using (public.painel_admin_ativo(array['owner', 'manager']::text[]))
with check (public.painel_admin_ativo(array['owner', 'manager']::text[]));

create policy painel_metodo360_topico_insert
on public.metodo360_topico for insert to authenticated
with check (public.painel_admin_ativo(array['owner', 'manager']::text[]));

create policy painel_metodo360_topico_update
on public.metodo360_topico for update to authenticated
using (public.painel_admin_ativo(array['owner', 'manager']::text[]))
with check (public.painel_admin_ativo(array['owner', 'manager']::text[]));

create policy painel_metodo360_tarefa_insert
on public.metodo360_tarefa for insert to authenticated
with check (public.painel_admin_ativo(array['owner', 'manager']::text[]));

create policy painel_metodo360_tarefa_update
on public.metodo360_tarefa for update to authenticated
using (public.painel_admin_ativo(array['owner', 'manager']::text[]))
with check (public.painel_admin_ativo(array['owner', 'manager']::text[]));

grant select on public.metodo360_trilha, public.metodo360_missao, public.metodo360_topico, public.metodo360_tarefa to authenticated;
grant insert, update on public.metodo360_missao, public.metodo360_topico, public.metodo360_tarefa to authenticated;
grant update on public.metodo360_trilha to authenticated;
