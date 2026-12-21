-- at2batas 003: criar projeto falhava com "new row violates row-level security policy".
-- O app insere e já lê a linha de volta; ata_papel_projeto(id) procura o projeto na tabela, onde a
-- linha recém-criada ainda não é visível. Conferir a empresa pela própria linha resolve, com o mesmo alcance.
drop policy if exists ata_proj_sel on public.ata_projetos;
create policy ata_proj_sel on public.ata_projetos for select to authenticated
  using (public.ata_papel_org(org_id) is not null or public.ata_papel_projeto(id) is not null);
