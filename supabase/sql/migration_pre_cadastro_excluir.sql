-- Quem cria o convite (owner e manager) pode excluir o que ainda não foi pago.
-- O app recusa status = pago.

drop policy if exists painel_admin_pre_cadastros_delete on public.admin_pre_cadastros;

create policy painel_admin_pre_cadastros_delete
on public.admin_pre_cadastros
for delete
to authenticated
using (public.painel_admin_ativo(array['owner', 'manager']::text[]));
