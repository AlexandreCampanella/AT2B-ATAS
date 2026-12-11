# at2batas

Sistema de atas de reunião na nuvem, multiempresa. Evolução do painel de ata em arquivo único
(salvo no navegador) para um app com login, banco compartilhado e timbrado por empresa.

- **Hospedagem:** Netlify (site estático, sem build).
- **Banco, login e arquivos:** Supabase (Postgres com RLS, Auth por e-mail, Storage para timbrados).

## Estrutura

| Arquivo | O que faz |
|---|---|
| `index.html` + `js/app.js` | Login, empresas, projetos, lista de atas, pessoas e convites, timbrado |
| `ata.html` + `js/ata.js` | O painel da ata (mesmas 10 seções e impressão em PDF), salvando na nuvem |
| `js/comum.js` | Cliente Supabase e modelo de ata (em branco / a partir da anterior) |
| `js/config.js` | URL do projeto Supabase e chave publicável |
| `supabase/migrations/001_at2batas.sql` | Tabelas `ata_*`, regras de acesso (RLS), bucket `ata-timbrados` |
| `assets/timbrado-pentagono.jpg` | Timbrado da Pentágono, para enviar na tela da empresa |

## Modelo de acesso

- **Empresa** (`ata_orgs`): tem timbrado próprio. Membros com papel **admin** (gerencia pessoas e timbrado),
  **editor** (cria/edita projetos e atas) ou **leitor** (consulta e imprime).
- **Projeto** (`ata_projetos`): código base da numeração (`CÓDIGO-AT-001`) e contrato.
  Pode ter **convidados externos** (`ata_projeto_membros`, editor ou leitor) que só veem aquele projeto.
- **Ata** (`ata_atas`): o conteúdo é o mesmo JSON do painel original (campo `conteudo`), com situação
  rascunho / emitida / aprovada. Salvamento automático com detecção de edição simultânea e cópia local
  se a internet cair.
- **Convites** (`ata_convites`): o admin cadastra o e-mail; o acesso é liberado sozinho quando a pessoa
  entra com aquele e-mail (função `ata_entrar`). O sistema não envia e-mails de convite: o admin copia a
  mensagem pronta e manda pelo canal que preferir.

## Implantação

1. Aplicar `supabase/migrations/001_at2batas.sql` no projeto Supabase.
2. Preencher `js/config.js` com a URL e a chave publicável do projeto.
3. No Supabase, em **Authentication → URL Configuration**, adicionar o endereço do site Netlify
   (ex.: `https://at2batas.netlify.app/**`) em *Redirect URLs*.
4. No Netlify: *Add new site → Import from Git →* este repositório. Não há comando de build.
