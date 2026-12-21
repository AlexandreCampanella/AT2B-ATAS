-- at2batas 004: papel "cliente" para convidados de um projeto.
-- O cliente consulta só o projeto dele, só atas emitidas ou aprovadas (nunca rascunhos), e não vê as
-- anotações internas de acompanhamento nem os e-mails da equipe.

alter table public.ata_projeto_membros drop constraint if exists ata_projeto_membros_papel_check;
alter table public.ata_projeto_membros add constraint ata_projeto_membros_papel_check
  check (papel in ('editor','leitor','cliente'));

alter table public.ata_convites drop constraint if exists ata_convites_papel_check;
alter table public.ata_convites add constraint ata_convites_papel_check
  check (papel in ('admin','editor','leitor','cliente'));
alter table public.ata_convites drop constraint if exists ata_convites_cliente_projeto_check;
alter table public.ata_convites add constraint ata_convites_cliente_projeto_check
  check (papel <> 'cliente' or projeto_id is not null);

-- atas: cliente não vê rascunho
drop policy if exists ata_atas_sel on public.ata_atas;
create policy ata_atas_sel on public.ata_atas for select to authenticated using (
  public.ata_papel_projeto(projeto_id) in ('admin','editor','leitor')
  or (status in ('emitida','aprovada') and public.ata_papel_projeto(projeto_id) = 'cliente')
);

-- acompanhamento: a tabela tem anotações internas; o cliente usa a função ata_situacoes
drop policy if exists ata_acomp_sel on public.ata_acompanhamento;
create policy ata_acomp_sel on public.ata_acompanhamento for select to authenticated
  using (public.ata_papel_projeto(public.ata_projeto_da_ata(ata_id)) in ('admin','editor','leitor'));

create or replace function public.ata_situacoes(p_projeto uuid)
returns table (ata_id uuid, enc_id text, situacao text)
language sql stable security definer set search_path = public as $$
  select s.ata_id, s.enc_id, s.situacao
  from public.ata_acompanhamento s join public.ata_atas a on a.id = s.ata_id
  where a.projeto_id = p_projeto
    and (public.ata_papel_projeto(p_projeto) in ('admin','editor','leitor')
         or (a.status in ('emitida','aprovada') and public.ata_papel_projeto(p_projeto) = 'cliente'))
$$;
revoke all on function public.ata_situacoes(uuid) from public, anon;
grant execute on function public.ata_situacoes(uuid) to authenticated;

-- pessoas: cliente só vê o próprio cadastro
drop policy if exists ata_pm_sel on public.ata_projeto_membros;
create policy ata_pm_sel on public.ata_projeto_membros for select to authenticated
  using (user_id = auth.uid() or public.ata_papel_projeto(projeto_id) in ('admin','editor','leitor'));

create or replace function public.ata_compartilha_com(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user = auth.uid()
    or exists(select 1 from public.ata_org_membros a join public.ata_org_membros b using (org_id)
              where a.user_id = auth.uid() and b.user_id = p_user)
    or exists(select 1 from public.ata_projeto_membros pm
              where pm.user_id = p_user and public.ata_papel_projeto(pm.projeto_id) in ('admin','editor','leitor'))
    or exists(select 1 from public.ata_projeto_membros pm join public.ata_projetos p on p.id = pm.projeto_id
              join public.ata_org_membros m on m.org_id = p.org_id
              where pm.user_id = auth.uid() and pm.papel <> 'cliente' and m.user_id = p_user)
$$;
