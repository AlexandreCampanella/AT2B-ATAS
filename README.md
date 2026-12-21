# at2batas · Sistema de Gestão de Atas

Sistema de atas de reunião na nuvem, multiempresa e multiprojeto. Cada projeto tem um painel com menu
lateral (Visão geral, Reuniões, Próxima reunião) montado a partir das atas salvas no banco, e o
editor da ata com as 10 seções e impressão em PDF no timbrado da empresa.

- **Hospedagem:** site estático, sem build. Serve no Cloudflare Pages (cabeçalhos em `_headers`) ou no Vercel (`vercel.json`).
- **Banco, login e arquivos:** Supabase (Postgres com RLS, Auth por e-mail, Storage para timbrados).

## Estrutura

| Arquivo | O que faz |
|---|---|
| `index.html` + `js/app.js` | Login, empresas, projetos e o painel do projeto: visão geral, reuniões, pauta da próxima reunião, gestão de atividades (linha do tempo, kanban e priorização), busca e configuração |
| `ata.html` + `js/ata.js` | O painel da ata (mesmas 10 seções e impressão em PDF), salvando na nuvem |
| `css/tema.css` + `js/tema.js` | Cores e logo da Pentágono, nos temas claro e escuro (a impressão sai sempre clara) |
| `js/comum.js` | Cliente Supabase e modelo de ata (em branco / a partir da anterior) |
| `js/config.js` | URL do projeto Supabase e chave publicável |
| `supabase/migrations/001_at2batas.sql` | Tabelas `ata_*`, regras de acesso (RLS), bucket `ata-timbrados` |
| `supabase/migrations/002_admin_convites_acompanhamento.sql` | Administradores do sistema, cadastro só por convite, acompanhamento das ações |
| `supabase/migrations/003_projetos_leitura_ao_criar.sql` | Corrige a regra de leitura que impedia criar projetos |
| `supabase/migrations/004_visao_do_cliente.sql` | Papel *cliente*: só atas emitidas ou aprovadas do projeto dele, sem anotações internas |
| `supabase/migrations/005_gestao_de_atividades.sql` | Prioridade, datas e responsável das ações, e a tabela de atividades avulsas |
| `supabase/migrations/006_atividades_para_o_cliente.sql` | Linha do tempo para o cliente, só consulta, sem anotação interna nem prioridade |
| `assets/timbrado-pentagono.jpg` | Timbrado da Pentágono, para enviar na tela da empresa |

## Modelo de acesso

- **Administrador do sistema** (`ata_admins`, por e-mail): cria empresas, vê e gerencia todas. Cadastro só pelo SQL.
- **Cadastro fechado:** só consegue criar conta quem é administrador do sistema ou tem convite pendente
  (gatilho `ata_cadastro_permitido` em `auth.users`).
- **Próxima reunião:** a pauta é uma ata em rascunho ainda sem discussão. Se não houver uma, o painel sugere os itens a
  partir da última ata (pauta prevista, pontos a confirmar e ações em aberto, por tema) e só grava quando alguém edita.
  Cada item tem `definir` (um ponto por linha), que aparece no editor da ata e não sai no PDF.
- **Ata dentro do painel:** `ata.html` abre num quadro (`#/p/<projeto>/ata/<id>`), com o menu e o Voltar à vista. Ao sair,
  o painel espera a ata terminar de salvar. Por isso `X-Frame-Options` é `SAMEORIGIN`.
- **Excluir ata:** só administradores da empresa, digitando `EXCLUIR` e o número da ata. Não há lixeira.
- **Temas:** o campo *Tema* do item de pauta agrupa os assuntos na sugestão da próxima pauta.
- **Acompanhamento** (`ata_acompanhamento`): situação (A fazer, Em andamento, Concluída, Cancelada) e anotação
  de cada ação P-xx, guardadas fora da ata para não alterar o documento emitido.

- **Empresa** (`ata_orgs`): tem timbrado próprio. Membros com papel **admin** (gerencia pessoas e timbrado),
  **editor** (cria/edita projetos e atas) ou **leitor** (consulta e imprime).
- **Projeto** (`ata_projetos`): código base da numeração (`CÓDIGO-AT-001`) e contrato.
  Pode ter **convidados externos** (`ata_projeto_membros`, editor ou leitor) que só veem aquele projeto.
- **Cliente** (papel `cliente` em `ata_projeto_membros`): vê a visão geral e as reuniões, com todas as atas
  emitidas ou aprovadas. Não vê rascunhos, a pauta em preparação, anotações de
  acompanhamento nem e-mails da equipe (regras no banco; a situação das ações vem da função `ata_situacoes`).
  A equipe confere o mesmo painel em **Ver como cliente** (`#/c/<projeto>`).
- **Numeração:** D-xx e P-xx seguem a sequência do projeto. Cada ata guarda o primeiro número em `meta.iniD` e `meta.iniP`.
- **Temas por registro:** registros, decisões e ações podem ter `temas` próprios ("A; B") quando um item da pauta cobre vários.
- **Ata** (`ata_atas`): o conteúdo é o mesmo JSON do painel original (campo `conteudo`), com situação
  rascunho / emitida / aprovada. Salvamento automático com detecção de edição simultânea e cópia local
  se a internet cair.
- **Convites** (`ata_convites`): o admin cadastra o e-mail; o acesso é liberado sozinho quando a pessoa
  entra com aquele e-mail (função `ata_entrar`). O sistema não envia e-mails de convite: o admin copia a
  mensagem pronta e manda pelo canal que preferir.

## Implantação

1. Aplicar as migrações de `supabase/migrations/` em ordem no projeto Supabase.
   Cadastrar o primeiro administrador: `insert into public.ata_admins(email) values ('...');`
   e criar o usuário dele em *Authentication → Users*.
2. Preencher `js/config.js` com a URL e a chave publicável do projeto.
3. No Supabase, em **Authentication → URL Configuration**, adicionar o endereço do site publicado
   em *Site URL* e o mesmo endereço com `/**` no final em *Redirect URLs*.
4. Na hospedagem, importar este repositório do GitHub (branch `main`), sem comando de build e com a raiz (`/`)
   como pasta de saída. No Vercel essas opções já vêm do `vercel.json`.
