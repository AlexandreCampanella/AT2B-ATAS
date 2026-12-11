-- at2batas: sistema de atas de reunião multiempresa
-- Todas as tabelas usam o prefixo ata_ para conviver com outros sistemas no mesmo projeto Supabase.

create extension if not exists pgcrypto;

-- ============ TABELAS ============
create table if not exists public.ata_perfis (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email   text not null,
  nome    text,
  created_at timestamptz not null default now()
);

create table if not exists public.ata_orgs (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  sigla text,
  timbrado_path text,              -- caminho no bucket ata-timbrados
  criado_por uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.ata_org_membros (
  org_id  uuid not null references public.ata_orgs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  papel   text not null default 'editor' check (papel in ('admin','editor','leitor')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table if not exists public.ata_projetos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.ata_orgs(id) on delete cascade,
  codigo text not null,            -- ex.: PTG-CAT-EAP1
  nome text not null,
  contrato text,
  arquivado boolean not null default false,
  created_at timestamptz not null default now()
);

-- convidados externos (outra empresa) com acesso só a um projeto
create table if not exists public.ata_projeto_membros (
  projeto_id uuid not null references public.ata_projetos(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  papel      text not null default 'leitor' check (papel in ('editor','leitor')),
  created_at timestamptz not null default now(),
  primary key (projeto_id, user_id)
);

create table if not exists public.ata_atas (
  id uuid primary key default gen_random_uuid(),
  projeto_id uuid not null references public.ata_projetos(id) on delete cascade,
  numero text not null,
  titulo text,
  data date,
  status text not null default 'rascunho' check (status in ('rascunho','emitida','aprovada')),
  conteudo jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) default auth.uid(),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ata_atas_projeto_idx on public.ata_atas(projeto_id, data desc);

create table if not exists public.ata_convites (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  org_id uuid references public.ata_orgs(id) on delete cascade,
  projeto_id uuid references public.ata_projetos(id) on delete cascade,
  papel text not null check (papel in ('admin','editor','leitor')),
  convidado_por uuid references auth.users(id) default auth.uid(),
  aceito_em timestamptz,
  created_at timestamptz not null default now(),
  check ((org_id is null) <> (projeto_id is null)),
  check (projeto_id is null or papel <> 'admin')
);
create index if not exists ata_convites_email_idx on public.ata_convites(lower(email));

-- ============ FUNÇÕES DE PERMISSÃO ============
create or replace function public.ata_papel_org(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select papel from public.ata_org_membros where org_id = p_org and user_id = auth.uid()
$$;

create or replace function public.ata_papel_projeto(p_projeto uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select m.papel from public.ata_projetos p join public.ata_org_membros m
       on m.org_id = p.org_id and m.user_id = auth.uid() where p.id = p_projeto),
    (select papel from public.ata_projeto_membros where projeto_id = p_projeto and user_id = auth.uid())
  )
$$;

create or replace function public.ata_ve_org(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.ata_org_membros where org_id = p_org and user_id = auth.uid())
      or exists(select 1 from public.ata_projetos p join public.ata_projeto_membros pm on pm.projeto_id = p.id
                where p.org_id = p_org and pm.user_id = auth.uid())
$$;

create or replace function public.ata_compartilha_com(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user = auth.uid()
    or exists(select 1 from public.ata_org_membros a join public.ata_org_membros b using (org_id)
              where a.user_id = auth.uid() and b.user_id = p_user)
    or exists(select 1 from public.ata_projeto_membros pm join public.ata_projetos p on p.id = pm.projeto_id
              where pm.user_id = p_user and public.ata_papel_projeto(p.id) is not null)
    or exists(select 1 from public.ata_projeto_membros pm join public.ata_projetos p on p.id = pm.projeto_id
              join public.ata_org_membros m on m.org_id = p.org_id
              where pm.user_id = auth.uid() and m.user_id = p_user)
$$;

-- ============ TRIGGERS ============
create or replace function public.ata_org_criador_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    insert into public.ata_org_membros(org_id,user_id,papel) values (new.id, auth.uid(), 'admin')
    on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists ata_org_criador_admin on public.ata_orgs;
create trigger ata_org_criador_admin after insert on public.ata_orgs
for each row execute function public.ata_org_criador_admin();

create or replace function public.ata_touch() returns trigger
language plpgsql as $$
begin new.updated_at = now(); new.updated_by = auth.uid(); return new; end $$;
drop trigger if exists ata_touch on public.ata_atas;
create trigger ata_touch before update on public.ata_atas
for each row execute function public.ata_touch();

-- ============ RPC: entrar (cria perfil e aceita convites pendentes) ============
create or replace function public.ata_entrar(p_nome text default null) returns integer
language plpgsql security definer set search_path = public as $$
declare v_email text; v_n integer := 0; c record;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into public.ata_perfis(user_id,email,nome) values (auth.uid(), v_email, nullif(p_nome,''))
  on conflict (user_id) do update set email = excluded.email,
    nome = coalesce(nullif(p_nome,''), public.ata_perfis.nome);
  for c in select * from public.ata_convites where lower(email) = lower(v_email) and aceito_em is null loop
    if c.org_id is not null then
      insert into public.ata_org_membros(org_id,user_id,papel) values (c.org_id, auth.uid(), c.papel)
      on conflict (org_id,user_id) do update set papel = excluded.papel;
    else
      insert into public.ata_projeto_membros(projeto_id,user_id,papel) values (c.projeto_id, auth.uid(), c.papel)
      on conflict (projeto_id,user_id) do update set papel = excluded.papel;
    end if;
    update public.ata_convites set aceito_em = now() where id = c.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function public.ata_entrar(text) from public, anon;
grant execute on function public.ata_entrar(text) to authenticated;

-- ============ RLS ============
alter table public.ata_perfis enable row level security;
alter table public.ata_orgs enable row level security;
alter table public.ata_org_membros enable row level security;
alter table public.ata_projetos enable row level security;
alter table public.ata_projeto_membros enable row level security;
alter table public.ata_atas enable row level security;
alter table public.ata_convites enable row level security;

-- perfis
drop policy if exists ata_perfis_sel on public.ata_perfis;
create policy ata_perfis_sel on public.ata_perfis for select to authenticated using (public.ata_compartilha_com(user_id));
drop policy if exists ata_perfis_upd on public.ata_perfis;
create policy ata_perfis_upd on public.ata_perfis for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- orgs
drop policy if exists ata_orgs_sel on public.ata_orgs;
create policy ata_orgs_sel on public.ata_orgs for select to authenticated using (public.ata_ve_org(id) or criado_por = auth.uid());
drop policy if exists ata_orgs_ins on public.ata_orgs;
create policy ata_orgs_ins on public.ata_orgs for insert to authenticated with check (criado_por = auth.uid());
drop policy if exists ata_orgs_upd on public.ata_orgs;
create policy ata_orgs_upd on public.ata_orgs for update to authenticated using (public.ata_papel_org(id) = 'admin');
drop policy if exists ata_orgs_del on public.ata_orgs;
create policy ata_orgs_del on public.ata_orgs for delete to authenticated using (public.ata_papel_org(id) = 'admin');

-- membros da org
drop policy if exists ata_om_sel on public.ata_org_membros;
create policy ata_om_sel on public.ata_org_membros for select to authenticated using (public.ata_papel_org(org_id) is not null);
drop policy if exists ata_om_all on public.ata_org_membros;
create policy ata_om_all on public.ata_org_membros for all to authenticated
  using (public.ata_papel_org(org_id) = 'admin') with check (public.ata_papel_org(org_id) = 'admin');

-- projetos
drop policy if exists ata_proj_sel on public.ata_projetos;
create policy ata_proj_sel on public.ata_projetos for select to authenticated using (public.ata_papel_projeto(id) is not null);
drop policy if exists ata_proj_ins on public.ata_projetos;
create policy ata_proj_ins on public.ata_projetos for insert to authenticated with check (public.ata_papel_org(org_id) in ('admin','editor'));
drop policy if exists ata_proj_upd on public.ata_projetos;
create policy ata_proj_upd on public.ata_projetos for update to authenticated using (public.ata_papel_org(org_id) in ('admin','editor'));
drop policy if exists ata_proj_del on public.ata_projetos;
create policy ata_proj_del on public.ata_projetos for delete to authenticated using (public.ata_papel_org(org_id) = 'admin');

-- convidados por projeto
drop policy if exists ata_pm_sel on public.ata_projeto_membros;
create policy ata_pm_sel on public.ata_projeto_membros for select to authenticated using (public.ata_papel_projeto(projeto_id) is not null);
drop policy if exists ata_pm_all on public.ata_projeto_membros;
create policy ata_pm_all on public.ata_projeto_membros for all to authenticated
  using (exists(select 1 from public.ata_projetos p where p.id = projeto_id and public.ata_papel_org(p.org_id) = 'admin'))
  with check (exists(select 1 from public.ata_projetos p where p.id = projeto_id and public.ata_papel_org(p.org_id) = 'admin'));

-- atas
drop policy if exists ata_atas_sel on public.ata_atas;
create policy ata_atas_sel on public.ata_atas for select to authenticated using (public.ata_papel_projeto(projeto_id) is not null);
drop policy if exists ata_atas_ins on public.ata_atas;
create policy ata_atas_ins on public.ata_atas for insert to authenticated with check (public.ata_papel_projeto(projeto_id) in ('admin','editor'));
drop policy if exists ata_atas_upd on public.ata_atas;
create policy ata_atas_upd on public.ata_atas for update to authenticated
  using (public.ata_papel_projeto(projeto_id) in ('admin','editor')) with check (public.ata_papel_projeto(projeto_id) in ('admin','editor'));
drop policy if exists ata_atas_del on public.ata_atas;
create policy ata_atas_del on public.ata_atas for delete to authenticated
  using (exists(select 1 from public.ata_projetos p where p.id = projeto_id and public.ata_papel_org(p.org_id) = 'admin'));

-- convites (admin da org gerencia; quem foi convidado vê o próprio)
drop policy if exists ata_conv_sel on public.ata_convites;
create policy ata_conv_sel on public.ata_convites for select to authenticated using (
  public.ata_papel_org(coalesce(org_id,(select p.org_id from public.ata_projetos p where p.id = projeto_id))) = 'admin'
);
drop policy if exists ata_conv_all on public.ata_convites;
create policy ata_conv_all on public.ata_convites for all to authenticated
  using (public.ata_papel_org(coalesce(org_id,(select p.org_id from public.ata_projetos p where p.id = projeto_id))) = 'admin')
  with check (public.ata_papel_org(coalesce(org_id,(select p.org_id from public.ata_projetos p where p.id = projeto_id))) = 'admin');

-- ============ STORAGE: timbrados por empresa (pasta = org_id) ============
insert into storage.buckets (id, name, public) values ('ata-timbrados','ata-timbrados', false)
on conflict (id) do nothing;

drop policy if exists ata_timb_sel on storage.objects;
create policy ata_timb_sel on storage.objects for select to authenticated
  using (bucket_id = 'ata-timbrados' and public.ata_ve_org(((storage.foldername(name))[1])::uuid));
drop policy if exists ata_timb_ins on storage.objects;
create policy ata_timb_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'ata-timbrados' and public.ata_papel_org(((storage.foldername(name))[1])::uuid) = 'admin');
drop policy if exists ata_timb_upd on storage.objects;
create policy ata_timb_upd on storage.objects for update to authenticated
  using (bucket_id = 'ata-timbrados' and public.ata_papel_org(((storage.foldername(name))[1])::uuid) = 'admin');
drop policy if exists ata_timb_del on storage.objects;
create policy ata_timb_del on storage.objects for delete to authenticated
  using (bucket_id = 'ata-timbrados' and public.ata_papel_org(((storage.foldername(name))[1])::uuid) = 'admin');

-- permissões de tabela para a API
grant select, insert, update, delete on public.ata_perfis, public.ata_orgs, public.ata_org_membros,
  public.ata_projetos, public.ata_projeto_membros, public.ata_atas, public.ata_convites to authenticated;
revoke all on public.ata_perfis, public.ata_orgs, public.ata_org_membros,
  public.ata_projetos, public.ata_projeto_membros, public.ata_atas, public.ata_convites from anon;
