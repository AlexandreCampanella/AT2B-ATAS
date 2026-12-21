-- at2batas 006: o cliente acompanha as atividades do projeto dele na linha do tempo, só para consulta.
-- As tabelas continuam fechadas para ele: estas funções não devolvem anotação interna nem prioridade.

-- Só acrescenta funções; ata_situacoes (004) continua existindo, sem uso pelo site.
create or replace function public.ata_acoes_do_projeto(p_projeto uuid)
returns table (ata_id uuid, enc_id text, situacao text, responsavel text, inicio date, prazo date, concluida_em date)
language sql stable security definer set search_path = public as $$
  select s.ata_id, s.enc_id, s.situacao, s.responsavel, s.inicio, s.prazo, s.concluida_em
  from public.ata_acompanhamento s join public.ata_atas a on a.id = s.ata_id
  where a.projeto_id = p_projeto
    and (public.ata_papel_projeto(p_projeto) in ('admin','editor','leitor')
         or (a.status in ('emitida','aprovada') and public.ata_papel_projeto(p_projeto) = 'cliente'))
$$;
revoke all on function public.ata_acoes_do_projeto(uuid) from public, anon;
grant execute on function public.ata_acoes_do_projeto(uuid) to authenticated;

create or replace function public.ata_atividades_do_projeto(p_projeto uuid)
returns table (id uuid, texto text, situacao text, responsavel text, inicio date, prazo date, concluida_em date, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.texto, t.situacao, t.responsavel, t.inicio, t.prazo, t.concluida_em, t.created_at
  from public.ata_atividades t
  where t.projeto_id = p_projeto and public.ata_papel_projeto(p_projeto) in ('admin','editor','leitor','cliente')
  order by t.created_at
$$;
revoke all on function public.ata_atividades_do_projeto(uuid) from public, anon;
grant execute on function public.ata_atividades_do_projeto(uuid) to authenticated;
