-- at2batas 002: perfil administrador do sistema, cadastro só por convite e acompanhamento de ações

-- ============ ADMINISTRADORES DO SISTEMA ============
-- Quem está aqui cria empresas e entra sem convite. Cadastre pelo SQL:
--   insert into public.ata_admins(email) values ('alguem@exemplo.com');
create table if not exists public.ata_admins (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.ata_admins enable row level security;
revoke all on public.ata_admins from anon, authenticated;

create or replace function public.ata_sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.ata_admins a join auth.users u on lower(u.email) = a.email where u.id = auth.uid())
$$;
grant execute on function public.ata_sou_admin() to authenticated;

-- só administradores do sistema criam empresas
drop policy if exists ata_orgs_ins on public.ata_orgs;
create policy ata_orgs_ins on public.ata_orgs for insert to authenticated
  with check (criado_por = auth.uid() and public.ata_sou_admin());

-- administrador do sistema vê e gerencia todas as empresas (suporte)
create or replace function public.ata_papel_org(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select papel from public.ata_org_membros where org_id = p_org and user_id = auth.uid()),
    case when public.ata_sou_admin() and exists(select 1 from public.ata_orgs where id = p_org) then 'admin' end)
$$;

create or replace function public.ata_ve_org(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.ata_papel_org(p_org) is not null
      or exists(select 1 from public.ata_projetos p join public.ata_projeto_membros pm on pm.projeto_id = p.id
                where p.org_id = p_org and pm.user_id = auth.uid())
$$;

create or replace function public.ata_papel_projeto(p_projeto uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select public.ata_papel_org(p.org_id) from public.ata_projetos p where p.id = p_projeto),
    (select papel from public.ata_projeto_membros where projeto_id = p_projeto and user_id = auth.uid())
  )
$$;

-- ============ CADASTRO SÓ POR CONVITE ============
-- Bloqueia a criação de contas para e-mails sem convite pendente e que não sejam administradores.
create or replace function public.ata_cadastro_permitido() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is null then return new; end if;
  if exists(select 1 from public.ata_admins where email = lower(new.email))
     or exists(select 1 from public.ata_convites where lower(email) = lower(new.email) and aceito_em is null) then
    return new;
  end if;
  raise exception 'AT2B_SEM_CONVITE: este e-mail não tem convite para o sistema de atas';
end $$;
drop trigger if exists ata_cadastro_permitido on auth.users;
create trigger ata_cadastro_permitido before insert on auth.users
for each row execute function public.ata_cadastro_permitido();

-- ============ ACOMPANHAMENTO DAS AÇÕES ============
-- Situação e anotações de cada ação (P-xx) ficam fora do conteúdo da ata,
-- para acompanhar sem alterar o documento emitido.
create table if not exists public.ata_acompanhamento (
  ata_id uuid not null references public.ata_atas(id) on delete cascade,
  enc_id text not null,
  situacao text not null default 'A fazer' check (situacao in ('A fazer','Em andamento','Concluída','Cancelada')),
  nota text,
  updated_by uuid references auth.users(id) default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (ata_id, enc_id)
);
alter table public.ata_acompanhamento enable row level security;

create or replace function public.ata_projeto_da_ata(p_ata uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select projeto_id from public.ata_atas where id = p_ata
$$;

drop policy if exists ata_acomp_sel on public.ata_acompanhamento;
create policy ata_acomp_sel on public.ata_acompanhamento for select to authenticated
  using (public.ata_papel_projeto(public.ata_projeto_da_ata(ata_id)) is not null);
drop policy if exists ata_acomp_ins on public.ata_acompanhamento;
create policy ata_acomp_ins on public.ata_acompanhamento for insert to authenticated
  with check (public.ata_papel_projeto(public.ata_projeto_da_ata(ata_id)) in ('admin','editor'));
drop policy if exists ata_acomp_upd on public.ata_acompanhamento;
create policy ata_acomp_upd on public.ata_acompanhamento for update to authenticated
  using (public.ata_papel_projeto(public.ata_projeto_da_ata(ata_id)) in ('admin','editor'))
  with check (public.ata_papel_projeto(public.ata_projeto_da_ata(ata_id)) in ('admin','editor'));

create or replace function public.ata_acomp_touch() returns trigger
language plpgsql as $$
begin new.updated_at = now(); new.updated_by = auth.uid(); return new; end $$;
drop trigger if exists ata_acomp_touch on public.ata_acompanhamento;
create trigger ata_acomp_touch before update on public.ata_acompanhamento
for each row execute function public.ata_acomp_touch();

grant select, insert, update on public.ata_acompanhamento to authenticated;
revoke all on public.ata_acompanhamento from anon;

-- funções internas não precisam ficar expostas a visitantes anônimos
revoke execute on function public.ata_papel_org(uuid), public.ata_papel_projeto(uuid), public.ata_ve_org(uuid),
  public.ata_compartilha_com(uuid), public.ata_projeto_da_ata(uuid), public.ata_sou_admin() from anon, public;
grant execute on function public.ata_papel_org(uuid), public.ata_papel_projeto(uuid), public.ata_ve_org(uuid),
  public.ata_compartilha_com(uuid), public.ata_projeto_da_ata(uuid), public.ata_sou_admin() to authenticated;
