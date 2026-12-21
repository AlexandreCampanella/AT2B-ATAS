-- at2batas 005: Gestão de Atividades por projeto.
-- As ações das atas ganham prioridade, datas e responsável de acompanhamento, sem alterar o documento emitido.
-- Atividades que não nasceram em ata ficam em ata_atividades. O papel "cliente" não vê nada disso.

alter table public.ata_acompanhamento
  add column if not exists prioridade text check (prioridade in ('Alta','Média','Baixa','Sem prioridade')),
  add column if not exists responsavel text,
  add column if not exists inicio date,
  add column if not exists prazo date,
  add column if not exists concluida_em date;

create table if not exists public.ata_atividades (
  id uuid primary key default gen_random_uuid(),
  projeto_id uuid not null references public.ata_projetos(id) on delete cascade,
  texto text not null check (btrim(texto) <> ''),
  responsavel text,
  situacao text not null default 'A fazer' check (situacao in ('A fazer','Em andamento','Concluída','Cancelada')),
  prioridade text check (prioridade in ('Alta','Média','Baixa','Sem prioridade')),
  inicio date,
  prazo date,
  concluida_em date,
  nota text,
  created_by uuid references auth.users(id) default auth.uid(),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ata_atividades_projeto_idx on public.ata_atividades(projeto_id);
alter table public.ata_atividades enable row level security;

drop policy if exists ata_ativ_sel on public.ata_atividades;
create policy ata_ativ_sel on public.ata_atividades for select to authenticated
  using (public.ata_papel_projeto(projeto_id) in ('admin','editor','leitor'));
drop policy if exists ata_ativ_ins on public.ata_atividades;
create policy ata_ativ_ins on public.ata_atividades for insert to authenticated
  with check (public.ata_papel_projeto(projeto_id) in ('admin','editor'));
drop policy if exists ata_ativ_upd on public.ata_atividades;
create policy ata_ativ_upd on public.ata_atividades for update to authenticated
  using (public.ata_papel_projeto(projeto_id) in ('admin','editor'))
  with check (public.ata_papel_projeto(projeto_id) in ('admin','editor'));
drop policy if exists ata_ativ_del on public.ata_atividades;
create policy ata_ativ_del on public.ata_atividades for delete to authenticated
  using (public.ata_papel_projeto(projeto_id) in ('admin','editor'));

grant select, insert, update, delete on public.ata_atividades to authenticated;
revoke all on public.ata_atividades from anon;

drop trigger if exists ata_touch on public.ata_atividades;
create trigger ata_touch before update on public.ata_atividades
for each row execute function public.ata_touch();

-- data de conclusão: preenchida ao concluir (se ninguém informou) e limpa ao reabrir
create or replace function public.ata_conclusao() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.situacao = 'Concluída' then
    new.concluida_em = coalesce(new.concluida_em, (now() at time zone 'America/Sao_Paulo')::date);
  else
    new.concluida_em = null;
  end if;
  return new;
end $$;
drop trigger if exists ata_conclusao on public.ata_acompanhamento;
create trigger ata_conclusao before insert or update on public.ata_acompanhamento
for each row execute function public.ata_conclusao();
drop trigger if exists ata_conclusao on public.ata_atividades;
create trigger ata_conclusao before insert or update on public.ata_atividades
for each row execute function public.ata_conclusao();
