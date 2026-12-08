-- Mantém o convite e o cliente oficial (cadastro, empresa e assinatura) com os mesmos dados.
-- A assinatura manda no valor, no pacote e no status Pago.
-- Nome, contato, endereço e empresa seguem o último lado gravado.
-- Cidade do convite é texto; no cliente e na empresa é cidade_id. Os dois lados resolvem o mesmo cadastro.

alter table public.admin_pre_cadastros
  add column if not exists ciclo_cobranca text null;

comment on column public.admin_pre_cadastros.ciclo_cobranca is
  'Ciclo vigente da assinatura oficial ligada a este convite. Espelhado de assinaturas_clientes.';

create or replace function public.admin_assinatura_convite_paga(p_status text)
returns boolean
language sql
immutable
as $$
  select case
    when s ~ '(cancel|encerr|inativ)' then false
    when s ~ '(inadimpl|vencid|atrasad|past_due)' then true
    when s ~ '(trial|teste)' then false
    when s ~ '(ativo|ativa|active)' then true
    else false
  end
  from (select lower(btrim(coalesce(p_status, ''))) as s) t;
$$;

create or replace function public.admin_sync_convite_ocupado()
returns boolean
language sql
stable
as $$
  select coalesce(current_setting('azoup.sync_convite', true), '') = '1';
$$;

create or replace function public.admin_sem_acento(p_texto text)
returns text
language sql
immutable
as $$
  select translate(
    upper(btrim(coalesce(p_texto, ''))),
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'AAAAAEEEEIIIIOOOOOUUUUCN'
  );
$$;

create or replace function public.admin_cidade_nome(p_id bigint)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select c.nome from public.cidades c where c.id = p_id;
$$;

-- Reusa a cidade já ligada quando o texto só muda de acento. Senão acha pelo nome e UF, e cria se não existir.
create or replace function public.admin_cidade_id_por_nome(
  p_nome text,
  p_estado text,
  p_preferir bigint default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  nome_busca text := nullif(btrim(p_nome), '');
  uf_busca text := nullif(upper(btrim(p_estado)), '');
  cid bigint;
begin
  if nome_busca is null then
    return null;
  end if;

  if p_preferir is not null and exists (
    select 1
    from public.cidades c
    where c.id = p_preferir
      and public.admin_sem_acento(c.nome) = public.admin_sem_acento(nome_busca)
      and (uf_busca is null or upper(btrim(c.estado)) = uf_busca)
  ) then
    return p_preferir;
  end if;

  select c.id
  into cid
  from public.cidades c
  where public.admin_sem_acento(c.nome) = public.admin_sem_acento(nome_busca)
    and (uf_busca is null or upper(btrim(c.estado)) = uf_busca)
  order by (upper(btrim(c.nome)) = upper(nome_busca)) desc, c.id
  limit 1;
  if cid is not null then
    return cid;
  end if;

  if uf_busca is null then
    return null;
  end if;

  insert into public.cidades (nome, estado)
  values (nome_busca, uf_busca);

  select c.id
  into cid
  from public.cidades c
  where upper(btrim(c.nome)) = upper(nome_busca)
    and upper(btrim(c.estado)) = uf_busca
  order by c.id desc
  limit 1;
  return cid;
end;
$$;

create or replace function public.admin_regime_id_por_nome(p_nome text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select r.id
  from public.regimes_tributarios r
  where nullif(btrim(p_nome), '') is not null
    and (
      r.id::text = split_part(btrim(p_nome), ' ', 1)
      or public.admin_sem_acento(r.nome) = public.admin_sem_acento(p_nome)
    )
  order by (public.admin_sem_acento(r.nome) = public.admin_sem_acento(p_nome)) desc, r.id
  limit 1;
$$;

create or replace function public.admin_espelhar_cliente_no_convite(p_cliente_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_cliente_id is null or public.admin_sync_convite_ocupado() then
    return;
  end if;
  perform set_config('azoup.sync_convite', '1', true);
  update public.admin_pre_cadastros p
  set
    nome_dono = coalesce(nullif(btrim(c.nome), ''), p.nome_dono),
    email = coalesce(nullif(btrim(c.email), ''), p.email),
    telefone = coalesce(nullif(btrim(c.telefone), ''), p.telefone),
    cpf = coalesce(nullif(btrim(c.cpf), ''), p.cpf),
    cep = coalesce(nullif(btrim(c.cep), ''), p.cep),
    rua = coalesce(nullif(btrim(c.rua), ''), p.rua),
    numero = coalesce(nullif(btrim(c.numero), ''), p.numero),
    bairro = coalesce(nullif(btrim(c.bairro), ''), p.bairro),
    cidade = coalesce(public.admin_cidade_nome(c.cidade_id), p.cidade),
    estado = coalesce(nullif(btrim(c.estado), ''), p.estado),
    pais_codigo = coalesce(nullif(btrim(c.pais_codigo), ''), p.pais_codigo)
  from public.clientes_azoup c
  where c.id = p_cliente_id
    and p.cliente_id = p_cliente_id
    and p.status not in ('cancelado', 'expirado');
  perform set_config('azoup.sync_convite', '0', true);
end;
$$;

create or replace function public.admin_espelhar_empresa_no_convite(p_cliente_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  emp public.empresas%rowtype;
begin
  if p_cliente_id is null or public.admin_sync_convite_ocupado() then
    return;
  end if;
  select e.*
  into emp
  from public.empresas e
  where e.cliente_id = p_cliente_id
  order by e.empresa_matriz desc nulls last, e.created_at asc
  limit 1;
  if emp.id is null then
    return;
  end if;
  perform set_config('azoup.sync_convite', '1', true);
  update public.admin_pre_cadastros p
  set
    empresa_id = coalesce(p.empresa_id, emp.id),
    razao_social = coalesce(nullif(btrim(emp.razao_social), ''), p.razao_social),
    nome_fantasia = coalesce(nullif(btrim(emp.nome_fantasia), ''), p.nome_fantasia),
    cnpj = coalesce(nullif(btrim(emp.cnpj), ''), p.cnpj),
    ie = coalesce(nullif(btrim(emp.ie), ''), p.ie),
    cep_empresa = coalesce(nullif(btrim(emp.cep), ''), p.cep_empresa),
    rua_empresa = coalesce(nullif(btrim(emp.rua), ''), p.rua_empresa),
    numero_empresa = coalesce(nullif(btrim(emp.numero), ''), p.numero_empresa),
    bairro_empresa = coalesce(nullif(btrim(emp.bairro), ''), p.bairro_empresa),
    cidade_empresa = coalesce(public.admin_cidade_nome(emp.cidade_id), p.cidade_empresa),
    estado_empresa = coalesce(nullif(btrim(emp.estado), ''), p.estado_empresa),
    regime_tributario = coalesce(
      (select r.nome from public.regimes_tributarios r where r.id = emp.regime_id),
      p.regime_tributario
    ),
    apuracao_pis_cofins = coalesce(nullif(btrim(emp.apuracao_pis_cofins), ''), p.apuracao_pis_cofins)
  where p.cliente_id = p_cliente_id
    and p.status not in ('cancelado', 'expirado');
  perform set_config('azoup.sync_convite', '0', true);
end;
$$;

create or replace function public.admin_espelhar_assinatura_no_convite(p_cliente_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.assinaturas_clientes%rowtype;
  oficial boolean;
begin
  if p_cliente_id is null or public.admin_sync_convite_ocupado() then
    return;
  end if;
  select s.*
  into a
  from public.assinaturas_clientes s
  where s.cliente_id = p_cliente_id
  order by s.id desc
  limit 1;
  if a.id is null then
    return;
  end if;
  oficial := public.admin_assinatura_convite_paga(a.status);
  perform set_config('azoup.sync_convite', '1', true);
  update public.admin_pre_cadastros p
  set
    assinatura_id = a.id,
    plano_id = coalesce(a.plano_id, p.plano_id),
    status = case
      when p.status in ('cancelado', 'expirado') then p.status
      when oficial then 'pago'
      else p.status
    end,
    ciclo_cobranca = case when oficial then a.ciclo_cobranca else p.ciclo_cobranca end,
    valor_mensal_calculado = case when oficial and a.valor_mensal_atual is not null then a.valor_mensal_atual else p.valor_mensal_calculado end,
    valor_mensal_override = case when oficial then null else p.valor_mensal_override end,
    modelo_cobranca = case when oficial then coalesce(a.modelo_cobranca, p.modelo_cobranca) else p.modelo_cobranca end,
    modulo_cobranca = case when oficial then coalesce(a.modulo_cobranca, p.modulo_cobranca) else p.modulo_cobranca end,
    usuarios_contratados = case when oficial then coalesce(a.usuarios_contratados, p.usuarios_contratados) else p.usuarios_contratados end,
    usuarios_adicionais = case when oficial then coalesce(a.usuarios_adicionais, p.usuarios_adicionais) else p.usuarios_adicionais end,
    empresas_adicionais = case when oficial then coalesce(a.empresas_adicionais, p.empresas_adicionais) else p.empresas_adicionais end,
    ecommerce_lojas = case when oficial then coalesce(a.ecommerce_lojas_contratadas, p.ecommerce_lojas) else p.ecommerce_lojas end,
    conciliacao_contas = case when oficial then coalesce(a.conciliacao_contas_contratadas, p.conciliacao_contas) else p.conciliacao_contas end,
    pdv_assentos = case when oficial then coalesce(a.pdv_assentos_contratados, p.pdv_assentos) else p.pdv_assentos end,
    tef_maquininhas = case when oficial then coalesce(a.pdv_tef_dispositivos_contratados, p.tef_maquininhas) else p.tef_maquininhas end
  where p.cliente_id = p_cliente_id
    and p.status not in ('cancelado', 'expirado');
  perform set_config('azoup.sync_convite', '0', true);
end;
$$;

create or replace function public.admin_espelhar_convite_no_cliente()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  empresa_alvo uuid;
begin
  if public.admin_sync_convite_ocupado() or new.cliente_id is null then
    return new;
  end if;
  if new.status in ('cancelado', 'expirado') then
    return new;
  end if;

  if new.cliente_id is distinct from old.cliente_id
    or new.nome_dono is distinct from old.nome_dono
    or new.email is distinct from old.email
    or new.telefone is distinct from old.telefone
    or new.cpf is distinct from old.cpf
    or new.cep is distinct from old.cep
    or new.rua is distinct from old.rua
    or new.numero is distinct from old.numero
    or new.bairro is distinct from old.bairro
    or new.cidade is distinct from old.cidade
    or new.estado is distinct from old.estado
    or new.pais_codigo is distinct from old.pais_codigo
  then
    perform set_config('azoup.sync_convite', '1', true);
    update public.clientes_azoup c
    set
      nome = coalesce(nullif(btrim(new.nome_dono), ''), c.nome),
      email = coalesce(nullif(btrim(new.email), ''), c.email),
      telefone = coalesce(nullif(btrim(new.telefone), ''), c.telefone),
      cpf = coalesce(nullif(btrim(new.cpf), ''), c.cpf),
      cep = coalesce(nullif(btrim(new.cep), ''), c.cep),
      rua = coalesce(nullif(btrim(new.rua), ''), c.rua),
      numero = coalesce(nullif(btrim(new.numero), ''), c.numero),
      bairro = coalesce(nullif(btrim(new.bairro), ''), c.bairro),
      cidade_id = coalesce(
        public.admin_cidade_id_por_nome(
          new.cidade,
          new.estado,
          coalesce(
            c.cidade_id,
            (
              select e.cidade_id
              from public.empresas e
              where e.cliente_id = c.id
                and e.cidade_id is not null
              order by e.empresa_matriz desc nulls last, e.created_at asc
              limit 1
            )
          )
        ),
        c.cidade_id
      ),
      estado = coalesce(nullif(btrim(new.estado), ''), c.estado),
      pais_codigo = coalesce(nullif(btrim(new.pais_codigo), ''), c.pais_codigo)
    where c.id = new.cliente_id;
    perform set_config('azoup.sync_convite', '0', true);
  end if;

  if new.cliente_id is distinct from old.cliente_id
    or new.razao_social is distinct from old.razao_social
    or new.nome_fantasia is distinct from old.nome_fantasia
    or new.cnpj is distinct from old.cnpj
    or new.ie is distinct from old.ie
    or new.cep_empresa is distinct from old.cep_empresa
    or new.rua_empresa is distinct from old.rua_empresa
    or new.numero_empresa is distinct from old.numero_empresa
    or new.bairro_empresa is distinct from old.bairro_empresa
    or new.cidade_empresa is distinct from old.cidade_empresa
    or new.estado_empresa is distinct from old.estado_empresa
    or new.regime_tributario is distinct from old.regime_tributario
    or new.apuracao_pis_cofins is distinct from old.apuracao_pis_cofins
  then
    select e.id
    into empresa_alvo
    from public.empresas e
    where e.id = new.empresa_id
       or (new.empresa_id is null and e.cliente_id = new.cliente_id)
    order by (e.id = new.empresa_id) desc, e.empresa_matriz desc nulls last, e.created_at asc
    limit 1;
    if empresa_alvo is not null then
      perform set_config('azoup.sync_convite', '1', true);
      update public.empresas e
      set
        razao_social = coalesce(nullif(btrim(new.razao_social), ''), e.razao_social),
        nome_fantasia = coalesce(nullif(btrim(new.nome_fantasia), ''), e.nome_fantasia),
        cnpj = coalesce(nullif(btrim(new.cnpj), ''), e.cnpj),
        ie = coalesce(nullif(btrim(new.ie), ''), e.ie),
        cep = coalesce(nullif(btrim(new.cep_empresa), ''), e.cep),
        rua = coalesce(nullif(btrim(new.rua_empresa), ''), e.rua),
        numero = coalesce(nullif(btrim(new.numero_empresa), ''), e.numero),
        bairro = coalesce(nullif(btrim(new.bairro_empresa), ''), e.bairro),
        cidade_id = coalesce(public.admin_cidade_id_por_nome(new.cidade_empresa, new.estado_empresa, e.cidade_id), e.cidade_id),
        estado = coalesce(nullif(btrim(new.estado_empresa), ''), e.estado),
        regime_id = coalesce(public.admin_regime_id_por_nome(new.regime_tributario), e.regime_id),
        apuracao_pis_cofins = coalesce(nullif(btrim(new.apuracao_pis_cofins), ''), e.apuracao_pis_cofins)
      where e.id = empresa_alvo;
      if new.empresa_id is null then
        update public.admin_pre_cadastros
        set empresa_id = empresa_alvo
        where id = new.id
          and empresa_id is null;
      end if;
      perform set_config('azoup.sync_convite', '0', true);
    end if;
  end if;

  if not public.admin_sync_convite_ocupado() then
    perform public.admin_espelhar_cliente_no_convite(new.cliente_id);
    perform public.admin_espelhar_empresa_no_convite(new.cliente_id);
    perform public.admin_espelhar_assinatura_no_convite(new.cliente_id);
  end if;

  return new;
end;
$$;

create or replace function public.admin_convite_status_pela_assinatura()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.cliente_id is not null
    and new.status = 'aguardando_pagamento'
    and exists (
      select 1
      from public.assinaturas_clientes a
      where a.cliente_id = new.cliente_id
        and public.admin_assinatura_convite_paga(a.status)
    )
  then
    new.status := 'pago';
  end if;
  return new;
end;
$$;

create or replace function public.trg_cliente_espelha_convite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_espelhar_cliente_no_convite(new.id);
  return new;
end;
$$;

create or replace function public.trg_empresa_espelha_convite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_espelhar_empresa_no_convite(new.cliente_id);
  return new;
end;
$$;

create or replace function public.trg_assinatura_espelha_convite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_espelhar_assinatura_no_convite(new.cliente_id);
  return new;
end;
$$;

drop trigger if exists trg_admin_pre_cadastros_status_assinatura on public.admin_pre_cadastros;
create trigger trg_admin_pre_cadastros_status_assinatura
before update on public.admin_pre_cadastros
for each row
execute function public.admin_convite_status_pela_assinatura();

drop trigger if exists trg_admin_pre_cadastros_espelha_cliente on public.admin_pre_cadastros;
create trigger trg_admin_pre_cadastros_espelha_cliente
after update on public.admin_pre_cadastros
for each row
execute function public.admin_espelhar_convite_no_cliente();

drop trigger if exists trg_clientes_azoup_espelha_convite on public.clientes_azoup;
create trigger trg_clientes_azoup_espelha_convite
after insert or update on public.clientes_azoup
for each row
execute function public.trg_cliente_espelha_convite();

drop trigger if exists trg_empresas_espelha_convite on public.empresas;
create trigger trg_empresas_espelha_convite
after insert or update on public.empresas
for each row
execute function public.trg_empresa_espelha_convite();

drop trigger if exists trg_assinaturas_espelha_convite on public.assinaturas_clientes;
create trigger trg_assinaturas_espelha_convite
after insert or update on public.assinaturas_clientes
for each row
execute function public.trg_assinatura_espelha_convite();

-- Completa o cliente com o que só existia no convite e, em seguida, traz o convite para o dado oficial.
do $$
declare
  cid uuid;
begin
  for cid in
    select distinct cliente_id
    from public.admin_pre_cadastros
    where cliente_id is not null
  loop
    perform set_config('azoup.sync_convite', '1', true);
    update public.clientes_azoup c
    set
      nome = coalesce(nullif(btrim(c.nome), ''), nullif(btrim(p.nome_dono), '')),
      telefone = coalesce(nullif(btrim(c.telefone), ''), nullif(btrim(p.telefone), '')),
      cpf = coalesce(nullif(btrim(c.cpf), ''), nullif(btrim(p.cpf), '')),
      cep = coalesce(nullif(btrim(c.cep), ''), nullif(btrim(p.cep), '')),
      rua = coalesce(nullif(btrim(c.rua), ''), nullif(btrim(p.rua), '')),
      numero = coalesce(nullif(btrim(c.numero), ''), nullif(btrim(p.numero), '')),
      bairro = coalesce(nullif(btrim(c.bairro), ''), nullif(btrim(p.bairro), '')),
      cidade_id = coalesce(
        c.cidade_id,
        public.admin_cidade_id_por_nome(
          p.cidade,
          p.estado,
          (
            select e.cidade_id
            from public.empresas e
            where e.cliente_id = c.id
              and e.cidade_id is not null
            order by e.empresa_matriz desc nulls last, e.created_at asc
            limit 1
          )
        )
      ),
      estado = coalesce(nullif(btrim(c.estado), ''), nullif(btrim(p.estado), '')),
      pais_codigo = coalesce(nullif(btrim(c.pais_codigo), ''), nullif(btrim(p.pais_codigo), ''))
    from public.admin_pre_cadastros p
    where p.cliente_id = cid
      and c.id = cid
      and p.status not in ('cancelado', 'expirado');

    update public.empresas e
    set
      razao_social = coalesce(nullif(btrim(e.razao_social), ''), nullif(btrim(p.razao_social), '')),
      nome_fantasia = coalesce(nullif(btrim(e.nome_fantasia), ''), nullif(btrim(p.nome_fantasia), '')),
      cnpj = coalesce(nullif(btrim(e.cnpj), ''), nullif(btrim(p.cnpj), '')),
      ie = coalesce(nullif(btrim(e.ie), ''), nullif(btrim(p.ie), '')),
      cep = coalesce(nullif(btrim(e.cep), ''), nullif(btrim(p.cep_empresa), '')),
      rua = coalesce(nullif(btrim(e.rua), ''), nullif(btrim(p.rua_empresa), '')),
      numero = coalesce(nullif(btrim(e.numero), ''), nullif(btrim(p.numero_empresa), '')),
      bairro = coalesce(nullif(btrim(e.bairro), ''), nullif(btrim(p.bairro_empresa), '')),
      cidade_id = coalesce(e.cidade_id, public.admin_cidade_id_por_nome(p.cidade_empresa, p.estado_empresa, e.cidade_id)),
      estado = coalesce(nullif(btrim(e.estado), ''), nullif(btrim(p.estado_empresa), '')),
      regime_id = coalesce(e.regime_id, public.admin_regime_id_por_nome(p.regime_tributario)),
      apuracao_pis_cofins = coalesce(nullif(btrim(e.apuracao_pis_cofins), ''), nullif(btrim(p.apuracao_pis_cofins), ''))
    from public.admin_pre_cadastros p
    where p.cliente_id = cid
      and e.cliente_id = cid
      and e.empresa_matriz is true
      and p.status not in ('cancelado', 'expirado');
    perform set_config('azoup.sync_convite', '0', true);

    perform public.admin_espelhar_cliente_no_convite(cid);
    perform public.admin_espelhar_empresa_no_convite(cid);
    perform public.admin_espelhar_assinatura_no_convite(cid);
  end loop;
end;
$$;
