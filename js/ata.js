/* at2batas · carrega a ata da nuvem e inicia o painel */
(async function(){
'use strict';
const boot = document.getElementById('boot');
const falha = (t) => { boot.innerHTML = ''; boot.append(t, document.createElement('br')); const a = document.createElement('a'); a.href = 'index.html'; a.target = '_top'; a.textContent = 'Voltar à lista'; boot.append(a); };
const sb = AT2B.sb;

const session = await AT2B.sessao();
const noPainel = window.parent !== window;
if (!session && noPainel) { window.parent.location.reload(); return; }
if (!session) { location.replace('index.html?volta=' + encodeURIComponent('ata.html' + location.search)); return; }

const id = new URLSearchParams(location.search).get('id');
if (!id) { falha('Ata não informada.'); return; }

const { data: ata, error } = await sb.from('ata_atas')
  .select('id,projeto_id,numero,titulo,data,status,conteudo,updated_at,projeto:ata_projetos(id,org_id,codigo,nome,contrato,org:ata_orgs(id,nome,sigla,timbrado_path))')
  .eq('id', id).maybeSingle();
if (error || !ata) { falha(error ? 'Erro ao carregar: ' + error.message : 'Ata não encontrada ou sem acesso.'); return; }
const projeto = ata.projeto, org = projeto.org;
const { data: papel } = await sb.rpc('ata_papel_projeto', { p_projeto: projeto.id });

// endereço antigo aberto direto: leva para dentro do painel, onde ficam o menu e o Voltar
if (!noPainel) { location.replace('index.html#/' + (new URLSearchParams(location.search).has('previa') ? 'c' : 'p') + '/' + projeto.id + '/ata/' + id); return; }

// temas já usados no projeto (sugestões do campo "Tema" de cada item de pauta)
const { data: outras } = await sb.from('ata_atas').select('itens:conteudo->itens').eq('projeto_id', projeto.id).neq('id', id);
const temas = [...new Set((outras || []).flatMap(o => (o.itens || []).flatMap(it => [it.tema || it.assunto, ...[...(it.registros || []), ...(it.encs || [])].flatMap(x => String(x.temas || '').split(';'))]).map(t => String(t || '').trim())).filter(Boolean))];

// timbrado da empresa como fundo de página na impressão
AT2B.timbradoDataURL(org).then(url => {
  if (url) document.getElementById('timbrestyle').textContent = '@page{background:url(' + url + ') -20mm -23mm / 210mm 297mm no-repeat}';
});

// cópia local mais nova que a nuvem (ex.: ficou sem internet e fechou)?
let conteudo = ata.conteudo, recuperada = false;
try {
  const bk = JSON.parse(localStorage.getItem('at2batas.bkp.' + id) || 'null');
  if (bk && bk.S && bk.at > Date.parse(ata.updated_at) && JSON.stringify(bk.S) !== JSON.stringify(conteudo)) {
    if (confirm('Este navegador tem alterações desta ata que não chegaram à nuvem (de ' + new Date(bk.at).toLocaleString('pt-BR') + ').\n\nRecuperar essas alterações?')) { conteudo = bk.S; recuperada = true; }
    else localStorage.removeItem('at2batas.bkp.' + id);
  }
} catch (e) {}

let versao = ata.updated_at, forcar = false;
async function salvar(S){
  const M = S.meta || {};
  let q = sb.from('ata_atas').update({ conteudo: S, numero: M.numero || ata.numero, titulo: M.titulo || null, data: M.data || null }).eq('id', id);
  if (!forcar) q = q.eq('updated_at', versao);
  const { data, error } = await q.select('updated_at');
  if (error) return { erro: error };
  if (!data || !data.length) return { conflito: true };
  versao = data[0].updated_at; forcar = false;
  return { ok: true };
}

async function novaAPartir(S){
  try {
    const nid = await AT2B.criarAta(projeto, org, S);
    window.parent.location.hash = '#/p/' + projeto.id + '/ata/' + nid;
  } catch (e) { alert('Não foi possível criar a nova ata: ' + e.message); }
}

// situação da ata
const sel = document.getElementById('selStatus');
sel.value = ata.status;
sel.disabled = papel !== 'admin' && papel !== 'editor';
sel.onchange = async () => {
  const { data, error } = await sb.from('ata_atas').update({ status: sel.value }).eq('id', id).select('updated_at');
  if (error || !data.length) { alert('Não foi possível mudar a situação.'); sel.value = ata.status; return; }
  ata.status = sel.value; versao = data[0].updated_at;
};

boot.remove();
window.AT2B_EDITOR({ ata, projeto, org, temas, papel: papel || 'leitor', conteudo, recuperada, salvar, novaAPartir, forcar: () => { forcar = true; } });
})();
