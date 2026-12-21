/* at2batas · Sistema de Gestão de Atas
   Login, empresas, projetos e o painel consolidado de cada projeto (temas, ações, decisões, próxima reunião, atas). */
(function(){
'use strict';
const sb = AT2B.sb;
const $ = (s) => document.querySelector(s);
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const br = (s) => { if (!s) return ''; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? m[3] + '/' + m[2] + '/' + m[1] : s; };
const brc = (s) => br(s).slice(0, 5);
const pad2 = (n) => String(n).padStart(2, '0');
const PAPEIS = { admin: 'Administrador', editor: 'Editor', leitor: 'Leitor', cliente: 'Cliente' };
const STATUS = { rascunho: 'Rascunho', emitida: 'Emitida', aprovada: 'Aprovada' };
const SITS = ['A fazer', 'Em andamento', 'Concluída', 'Cancelada'];
const FECHADA = (s) => s === 'Concluída' || s === 'Cancelada';
const SITE = location.origin + location.pathname.replace(/[^/]*$/, '');
const ICON = {
  proxima: 'M3 5h14v12H3zM3 9h14M7 3v4M13 3v4',
  atas: 'M5 2.5h7l3.5 3.5v11.5H5zM8 9h5M8 12.5h5',
  pessoas: 'M7 9a3 3 0 1 0 0-6a3 3 0 0 0 0 6M2 17c0-3 2.2-5 5-5s5 2 5 5M14 9a2.5 2.5 0 1 0 0-5M15 12c2 .4 3 2.2 3 5',
  atividades: 'M3 4.5h7M6 10h8M10 15.5h7',
  config: 'M10 7a3 3 0 1 0 0 6a3 3 0 0 0 0-6M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4',
  casa: 'M3 9l7-6l7 6v8H3zM8 17v-5h4v5',
  empresa: 'M3 17V5l7-2v14M10 7h7v10M6 7h1M6 10h1M6 13h1M13 10h1M13 13h1'
};
const svg = (d) => '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';

function h(tag, attrs, ...kids){
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(c)); }
  return e;
}
function say(t){ const e = $('#msg'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 2400); }
const msg = (kind, t) => h('div', { class: 'msgb ' + kind }, t);
function erro(e){ console.error(e); return msg('err', 'Erro: ' + (e && e.message || e)); }
function traduz(m){
  if (/AT2B_SEM_CONVITE|Database error saving new user/i.test(m)) return 'Este e-mail não tem convite para o sistema. Peça ao administrador do seu projeto para convidar você.';
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  if (/Password should be/i.test(m)) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (/rate limit/i.test(m)) return 'Muitas tentativas seguidas. Aguarde alguns minutos.';
  return m;
}

/* ================= LOGIN ================= */
let user = null, souAdmin = false;

function telaLogin(modo, aviso){
  $('#shell').hidden = true;
  const root = $('#auth'); root.innerHTML = ''; root.hidden = false;
  const p = h('div', { class: 'panel' });
  root.append(h('div', { class: 'auth' }, p));
  p.append(h('span', { class: 'marca', role: 'img', 'aria-label': 'Pentágono Engenharia' }));
  p.append(h('span', { class: 'logo' }, 'Sistema de Gestão de Atas'));
  const tit = { entrar: 'Entre com seu e-mail e senha', criar: 'Primeiro acesso: crie sua senha (precisa de convite)', link: 'Receba um link de acesso por e-mail', senha: 'Recuperar senha', nova: 'Defina sua nova senha' };
  p.append(h('p', { class: 'sub' }, tit[modo]));
  if (aviso) p.append(aviso);
  const out = h('div');
  const email = h('input', { class: 'in', type: 'email', required: true, autocomplete: 'email', placeholder: 'seu@email.com' });
  const senha = h('input', { class: 'in', type: 'password', required: true, minlength: 8, autocomplete: modo === 'entrar' ? 'current-password' : 'new-password' });
  const senha2 = h('input', { class: 'in', type: 'password', required: true, minlength: 8, autocomplete: 'new-password' });
  const nome = h('input', { class: 'in', type: 'text', required: true, autocomplete: 'name' });
  const btn = h('button', { class: 'btn pri', type: 'submit' }, { entrar: 'Entrar', criar: 'Criar acesso', link: 'Enviar link', senha: 'Enviar e-mail de recuperação', nova: 'Salvar nova senha' }[modo]);
  const f = h('form', {});
  if (modo === 'criar') f.append(h('label', { class: 'f' }, 'Nome completo', nome));
  if (modo !== 'nova') f.append(h('label', { class: 'f' }, 'E-mail', email));
  if (['entrar', 'criar', 'nova'].includes(modo)) f.append(h('label', { class: 'f' }, modo === 'entrar' ? 'Senha' : 'Senha (mínimo 8 caracteres)', senha));
  if (modo === 'criar' || modo === 'nova') f.append(h('label', { class: 'f' }, 'Repita a senha', senha2));
  f.append(btn, out);
  f.onsubmit = async (ev) => {
    ev.preventDefault(); out.innerHTML = '';
    if ((modo === 'criar' || modo === 'nova') && senha.value !== senha2.value) { out.append(msg('err', 'As senhas não conferem.')); return; }
    btn.disabled = true;
    try {
      const redirectTo = SITE + 'index.html';
      if (modo === 'entrar') {
        const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: senha.value });
        if (error) throw error;
        iniciar();
      } else if (modo === 'criar') {
        const { data, error } = await sb.auth.signUp({ email: email.value.trim(), password: senha.value, options: { data: { nome: nome.value.trim() }, emailRedirectTo: redirectTo } });
        if (error) throw error;
        localStorage.setItem('at2batas.nome', nome.value.trim());
        if (data.session) iniciar(); else out.append(msg('ok', 'Pronto. Confirme o acesso pelo link enviado para ' + email.value.trim() + ' e depois entre.'));
      } else if (modo === 'link') {
        const { error } = await sb.auth.signInWithOtp({ email: email.value.trim(), options: { emailRedirectTo: redirectTo } });
        if (error) throw error;
        out.append(msg('ok', 'Abra o link que enviamos para ' + email.value.trim() + '.'));
      } else if (modo === 'senha') {
        const { error } = await sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo });
        if (error) throw error;
        out.append(msg('ok', 'Se o e-mail tiver acesso, chegará um link para criar nova senha.'));
      } else if (modo === 'nova') {
        const { error } = await sb.auth.updateUser({ password: senha.value });
        if (error) throw error;
        recuperando = false; say('Senha alterada'); location.hash = '#/'; iniciar();
      }
    } catch (e) { out.append(msg('err', traduz(e.message || String(e)))); }
    btn.disabled = false;
  };
  p.append(f);
  const L = (m, t) => h('a', { href: '#', onclick: (ev) => { ev.preventDefault(); telaLogin(m); } }, t);
  const links = h('div', { class: 'links' });
  if (modo === 'entrar') links.append(L('criar', 'Primeiro acesso'), L('link', 'Entrar sem senha'), L('senha', 'Esqueci a senha'));
  else if (modo !== 'nova') links.append(L('entrar', '← Voltar'));
  p.append(links);
}

let recuperando = /type=recovery/.test(location.hash);
sb.auth.onAuthStateChange((ev, s) => {
  if (ev === 'PASSWORD_RECOVERY') { recuperando = true; telaLogin('nova'); }
  // outra aba deste navegador entrou com outra conta: recomeça com ela, em vez de misturar as duas
  else if (user && s && s.user.id !== user.id) location.reload();
});
/* O acesso venceu ou a pessoa saiu em outra aba: volta ao login em vez de mostrar erro do banco. */
async function semSessao(){
  if (await AT2B.sessao()) return false;
  user = null; cacheProj = null; shell.classList.remove('naata', 'aberto');
  telaLogin('entrar', msg('info', 'Seu acesso expirou. Entre de novo para continuar.'));
  return true;
}

async function iniciar(){
  if (/SEU-PROJETO/.test((window.AT2B_CONFIG || {}).url || '')) { telaLogin('entrar', msg('info', 'Sistema em configuração: o banco de dados ainda não foi ligado. Volte em breve.')); return; }
  const s = await AT2B.sessao();
  if (!s) { telaLogin('entrar'); return; }
  if (recuperando) { telaLogin('nova'); return; }
  user = s.user;
  const nome = localStorage.getItem('at2batas.nome') || (user.user_metadata && user.user_metadata.nome) || '';
  const { data: aceitos, error } = await sb.rpc('ata_entrar', { p_nome: nome });
  if (error) { telaLogin('entrar', erro(error)); return; }
  localStorage.removeItem('at2batas.nome');
  const { data: adm } = await sb.rpc('ata_sou_admin');
  souAdmin = !!adm;
  $('#auth').hidden = true; $('#shell').hidden = false;
  if (aceitos > 0) say(aceitos === 1 ? 'Você recebeu acesso a um novo projeto' : 'Você recebeu ' + aceitos + ' novos acessos');
  const volta = new URLSearchParams(location.search).get('volta');
  if (volta && /^ata\.html\?id=[\w-]+$/.test(volta)) { location.replace(volta); return; }
  rota();
}

/* ================= ESTRUTURA (menu lateral) ================= */
const shell = $('#shell');
const largo = () => matchMedia('(min-width:901px)').matches;
$('#abre').onclick = () => {
  if (largo()) { shell.classList.toggle('fechado'); localStorage.setItem('at2batas.menu', shell.classList.contains('fechado') ? '0' : '1'); }
  else shell.classList.toggle('aberto');
  $('#abre').setAttribute('aria-expanded', String(largo() ? !shell.classList.contains('fechado') : shell.classList.contains('aberto')));
};
$('#veu').onclick = () => shell.classList.remove('aberto');
if (localStorage.getItem('at2batas.menu') === '0') shell.classList.add('fechado');

function menu(itens, ctx){
  $('#ctx').textContent = ctx || '';
  const m = $('#menu'); m.innerHTML = '';
  for (const it of itens) {
    if (it === '-') { m.append(h('hr')); continue; }
    if (it.lbl) { m.append(h('div', { class: 'lbl' }, it.lbl)); continue; }
    m.append(h('button', { class: 'm', 'aria-current': String(!!it.on), onclick: () => { shell.classList.remove('aberto'); if (it.href) location.hash = it.href; else it.fn(); } },
      h('span', { html: svg(ICON[it.ic] || ICON.atas), style: 'display:contents' }), it.t, it.n != null ? h('small', {}, String(it.n)) : null));
    if (it.sub && it.sub.length) {
      m.append(h('div', { class: 'subm' }, it.sub.map(s => h('button', { 'aria-current': String(!!s.on), title: s.t, onclick: () => { shell.classList.remove('aberto'); location.hash = s.href; } }, s.t, s.n ? h('small', { title: 'Ações em aberto' }, String(s.n)) : null))));
    }
  }
}
function ferramentas(extra){
  const t = $('#tools'); t.innerHTML = '';
  (extra || []).forEach(b => t.append(b));
  t.append(h('button', { class: 'btn', onclick: imprimir }, 'Imprimir'));
  const rotulo = () => TEMA.atual() === 'escuro' ? 'Tema claro' : 'Tema escuro';
  t.append(h('button', { class: 'btn ghost', onclick: e => { TEMA.trocar(); e.target.textContent = rotulo(); } }, rotulo()));
  t.append(h('div', { class: 'row' }, h('span', { class: 'who' }, user.email), h('button', { class: 'btn ghost', onclick: async () => { if (!(await fecharAta())) return; user = null; await sb.auth.signOut(); location.hash = ''; telaLogin('entrar'); } }, 'Sair')));
}
function topo(nums, busca){
  $('#volta').hidden = true;
  const n = $('#nums'); n.innerHTML = '';
  (nums || []).forEach(x => n.append(h('button', { onclick: x.fn, title: x.title || '' }, h('b', {}, String(x.n)), h('span', {}, x.t))));
  const q = $('#q'); q.hidden = !busca;
  if (busca) { q.value = busca.valor || ''; q.oninput = () => { clearTimeout(q._t); q._t = setTimeout(() => busca.fn(q.value), 200); }; }
}

/* ================= ROTAS ================= */
window.addEventListener('hashchange', () => { if (user) rota(); });
const base = () => (cacheProj.previa ? '#/c/' : '#/p/') + cacheProj.id; // #/c/ = equipe vendo como cliente
let cacheProj = null; // { id, dados } para não recarregar a cada clique dentro do projeto

/* A ata abre num quadro dentro do painel, para o menu continuar na tela. */
let quadro = null; // { el, hash }
let fechando = null;
function imprimir(){ if (quadro && quadro.el.contentWindow.AT2B_IMPRIMIR) quadro.el.contentWindow.AT2B_IMPRIMIR(); else window.print(); }
window.addEventListener('keydown', (e) => { if (quadro && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); imprimir(); } });
/* Salva o que falta antes de sair da ata. Devolve false se a pessoa preferir ficar nela. */
function fecharAta(){
  if (!quadro) return Promise.resolve(true);
  return fechando || (fechando = (async () => {
    const sair = quadro.el.contentWindow && quadro.el.contentWindow.AT2B_SAIR;
    if (sair && !(await sair()) && !confirm('As últimas alterações da ata não chegaram à nuvem. Elas ficam guardadas neste navegador.\n\nSair da ata mesmo assim?')) { history.replaceState(null, '', quadro.hash); return false; }
    quadro.el.remove(); quadro = null; cacheProj = null; shell.classList.remove('naata');
    return true;
  })().finally(() => { fechando = null; }));
}
function mostrarAta(D, id){
  const el = h('iframe', { class: 'quadro', src: 'ata.html?id=' + encodeURIComponent(id) + (cacheProj.previa ? '&previa=1' : ''), title: 'Ata da reunião' });
  const volta = $('#volta'); volta.hidden = false; volta.onclick = () => { location.hash = cacheProj ? base() + '/reunioes/' + id : '#/'; };
  quadro = { el, hash: location.hash };
  shell.classList.add('naata'); app.append(el);
}

async function rota(){
  if (!(await fecharAta())) return;
  const p = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  try {
    if ((p[0] === 'p' || p[0] === 'c') && p[1]) await telaProjeto(p[1], p[2], p[3], p[0] === 'c');
    else if (p[0] === 'org' && p[1]) { cacheProj = null; await telaOrg(p[1], p[2] || 'projetos'); }
    else { cacheProj = null; await telaInicio(); }
  } catch (e) { if (await semSessao()) return; app.innerHTML = ''; app.append(erro(e)); }
}

async function carregarOrgs(){
  const { data, error } = await sb.from('ata_orgs').select('id,nome,sigla,timbrado_path').order('nome');
  if (error) throw error;
  const { data: mem } = await sb.from('ata_org_membros').select('org_id,papel').eq('user_id', user.id);
  const papel = Object.fromEntries((mem || []).map(m => [m.org_id, m.papel]));
  return data.map(o => ({ ...o, papel: papel[o.id] || (souAdmin ? 'admin' : null) }));
}
async function perfis(ids){
  if (!ids.length) return {};
  const { data } = await sb.from('ata_perfis').select('user_id,email,nome').in('user_id', ids);
  return Object.fromEntries((data || []).map(p => [p.user_id, p]));
}

/* ---------- início ---------- */
async function telaInicio(){
  const orgs = await carregarOrgs();
  const { data: projs, error } = await sb.from('ata_projetos').select('id,org_id,codigo,nome,arquivado').order('codigo');
  if (error) throw error;
  const ativos = projs.filter(p => !p.arquivado);
  menu([{ t: 'Projetos', ic: 'casa', on: true, href: '#/' }, ...(ativos.length ? [{ lbl: 'Abrir projeto' }] : []),
    ...ativos.map(p => ({ t: p.nome, ic: 'atas', href: '#/p/' + p.id })),
    ...(orgs.some(o => o.papel === 'admin') ? ['-', { lbl: 'Empresas' }, ...orgs.filter(o => o.papel === 'admin').map(o => ({ t: o.nome, ic: 'empresa', href: '#/org/' + o.id }))] : [])], 'Todos os projetos');
  ferramentas(souAdmin ? [h('button', { class: 'btn pri', onclick: novaOrg }, '+ Nova empresa')] : []);
  topo([]);
  $('#soimp').textContent = 'Sistema de Gestão de Atas · projetos';
  app.innerHTML = '';
  app.append(h('h2', {}, 'Projetos'), h('p', { class: 'sub' }, 'Escolha um projeto para ver temas, ações, decisões e atas.'));
  if (!orgs.length) {
    app.append(h('div', { class: 'panel' }, h('h3', {}, 'Nenhum projeto ainda'),
      h('p', {}, souAdmin ? 'Como administrador, comece criando a empresa (ex.: Pentágono Engenharia) e depois o primeiro projeto.' :
        'Você ainda não tem acesso a nenhum projeto. Peça ao administrador para conferir se o convite foi feito para ' + user.email + '.'),
      souAdmin ? h('button', { class: 'btn pri', style: 'margin-top:12px', onclick: novaOrg }, 'Criar empresa') : null));
    return;
  }
  for (const o of orgs) {
    const ps = ativos.filter(p => p.org_id === o.id);
    const pode = o.papel === 'admin' || o.papel === 'editor';
    const sec = h('section', { class: 'panel' }, h('div', { class: 'row' }, h('h3', { style: 'margin:0' }, o.nome), h('span', { class: 'tag' }, o.papel ? PAPEIS[o.papel] : 'Convidado'),
      h('div', { class: 'spacer' }), o.papel === 'admin' ? h('a', { class: 'btn sm', href: '#/org/' + o.id }, 'Pessoas e timbrado') : null));
    const g = h('div', { class: 'grid' });
    ps.forEach(p => g.append(h('a', { class: 'pcard', href: '#/p/' + p.id }, h('small', {}, p.codigo), h('b', {}, p.nome))));
    if (pode) g.append(h('button', { class: 'pcard novo', onclick: () => novoProjeto(o) }, h('b', {}, '+ Novo projeto'), h('small', {}, 'Contrato, obra ou cliente')));
    if (!ps.length && !pode) g.append(h('p', { class: 'empty' }, 'Nenhum projeto visível.'));
    sec.append(g); app.append(sec);
  }
}

async function novaOrg(){
  const nome = prompt('Nome da empresa (aparece na emissão das atas):');
  if (!nome || !nome.trim()) return;
  const { data, error } = await sb.from('ata_orgs').insert({ nome: nome.trim() }).select('id').single();
  if (error) { alert('Não foi possível criar: ' + error.message); return; }
  say('Empresa criada'); location.hash = '#/org/' + data.id + '/config';
}

function novoProjeto(org){
  const codigo = h('input', { class: 'in', placeholder: 'Ex.: PTG-CAT-EAP1', required: true });
  const nome = h('input', { class: 'in', placeholder: 'Ex.: Museu Catavento', required: true });
  const contrato = h('input', { class: 'in', placeholder: 'Ex.: Contrato Edital de Concorrência nº 02/2026 · Revitalização e Expansão do Museu Catavento' });
  const out = h('div');
  const f = h('form', { class: 'panel' }, h('h3', {}, 'Novo projeto em ' + org.nome),
    h('div', { class: 'row' }, h('label', { class: 'f' }, 'Código (base da numeração das atas)', codigo), h('label', { class: 'f' }, 'Nome do projeto', nome)),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('label', { class: 'f' }, 'Contrato (aparece no topo de cada ata)', contrato)),
    h('p', { class: 'sub', style: 'margin-top:10px' }, 'As atas serão numeradas como CÓDIGO-AT-001, CÓDIGO-AT-002…'), out,
    h('div', { class: 'row end' }, h('a', { class: 'btn', href: '#/' }, 'Cancelar'), h('button', { class: 'btn pri', type: 'submit' }, 'Criar projeto')));
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const { data, error } = await sb.from('ata_projetos').insert({ org_id: org.id, codigo: codigo.value.trim(), nome: nome.value.trim(), contrato: contrato.value.trim() || null }).select('id').single();
    if (error) { out.innerHTML = ''; out.append(erro(error)); return; }
    location.hash = '#/p/' + data.id + '/proxima';
  };
  app.innerHTML = ''; app.append(f); codigo.focus();
}

/* ================= PROJETO ================= */
const CAMPOS_ACOMP = 'ata_id,enc_id,situacao,nota,prioridade,responsavel,inicio,prazo,concluida_em';
const CAMPOS_LIVRE = 'id,texto,situacao,nota,prioridade,responsavel,inicio,prazo,concluida_em,created_at';
async function carregarProjeto(id, previa){
  const { data: p, error } = await sb.from('ata_projetos').select('*, org:ata_orgs(id,nome)').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!p) return null;
  const [{ data: papel }, { data: papelOrg }, r1] = await Promise.all([
    sb.rpc('ata_papel_projeto', { p_projeto: id }), sb.rpc('ata_papel_org', { p_org: p.org_id }),
    sb.from('ata_atas').select('id,numero,titulo,data,status,conteudo,updated_at,updated_by').eq('projeto_id', id).order('data', { ascending: true, nullsFirst: false }).order('numero')
  ]);
  if (r1.error) throw r1.error;
  const cliente = previa || papel === 'cliente';
  // o banco já esconde rascunhos do cliente; o filtro faz a prévia da equipe mostrar o mesmo
  const atas = cliente ? r1.data.filter(a => a.status !== 'rascunho') : r1.data;
  let acomp = [], livres = [];
  if (cliente) { // funções que não devolvem anotação interna nem prioridade
    const [s, t] = await Promise.all([sb.rpc('ata_acoes_do_projeto', { p_projeto: id }), sb.rpc('ata_atividades_do_projeto', { p_projeto: id })]);
    if (s.error || t.error) throw s.error || t.error;
    acomp = s.data || []; livres = t.data || [];
  }
  else if (atas.length) { const r = await sb.from('ata_acompanhamento').select(CAMPOS_ACOMP).in('ata_id', atas.map(a => a.id)); if (r.error) throw r.error; acomp = r.data || []; }
  if (!cliente) { const r = await sb.from('ata_atividades').select(CAMPOS_LIVRE).eq('projeto_id', id).order('created_at'); if (r.error) throw r.error; livres = r.data || []; }
  return derivar({ p, papel, papelOrg, atas, acomp, livres, cliente });
}

/* Monta temas, decisões e ações a partir do JSON de cada ata. */
const partes = (s) => String(s || '').split(';').map(t => t.trim()).filter(Boolean);
const temTexto = (a) => ((a.conteudo && a.conteudo.itens) || []).some(it => (it.encs || []).length || (it.registros || []).some(r => (r.t || '').trim()));
/* Rascunho ainda sem discussão nem término é a pauta da próxima reunião, não uma reunião realizada. */
const emPreparo = (a) => a.status === 'rascunho' && !temTexto(a) && !((a.conteudo && a.conteudo.meta) || {}).termino;
const respDaAta = (e) => [...(e.resp || []), e.respOutro].filter(Boolean).join(' / ');
function derivar(D){
  const prox = D.atas.filter(emPreparo).pop() || null;
  D = { ...D, prox, atas: D.atas.filter(a => a !== prox) };
  const temas = new Map(), dec = [], ac = [];
  const acomp = Object.fromEntries(D.acomp.map(x => [x.ata_id + '|' + x.enc_id, x]));
  const tema = (nome) => { const key = norm(nome); if (!temas.has(key)) temas.set(key, { key, nome, porAta: new Map(), dec: [], ac: [], atas: new Set() }); return temas.get(key); };
  D.atas.forEach((a) => {
    const C = a.conteudo && a.conteudo.itens ? a.conteudo : { itens: [], meta: {} };
    a.rot = a.numero.replace(/^.*?(AT-\d+)$/, '$1');
    const ini = AT2B.inicioNumeracao(C);
    let nd = ini.d, np = ini.p;
    for (const it of C.itens) {
      // registros e encaminhamentos podem ter temas próprios ("A; B"); sem isso valem o tema ou o assunto do item
      const doItem = (it.tema || it.assunto || '').trim() || 'Sem tema';
      const temasDe = (x) => { const t = partes(x.temas); return (t.length ? t : [doItem]).map(tema); };
      const por = (T) => {
        if (!T.porAta.has(a.id)) T.porAta.set(a.id, []);
        const L = T.porAta.get(a.id); let g = L.find(x => x.item === it);
        if (!g) { g = { item: it, assunto: it.assunto, registros: [] }; L.push(g); }
        T.atas.add(a.id); return g;
      };
      const regs = (it.registros || []).filter(r => (r.t || '').trim());
      regs.forEach(r => temasDe(r).forEach(T => por(T).registros.push(r)));
      if (!regs.length) por(tema(doItem));
      for (const e of it.encs || []) {
        const Ts = temasDe(e);
        const comum = { ata: a, tema: Ts[0], temas: Ts, item: it, enc: e, texto: e.texto || '' };
        Ts.forEach(T => T.atas.add(a.id));
        if (e.tipo === 'D') { const x = { ...comum, id: 'D-' + pad2(nd++), por: [...(e.por || []), e.porOutro].filter(Boolean).join(' / '), impacto: e.impacto || '' }; dec.push(x); Ts.forEach(T => T.dec.push(x)); }
        else {
          const st = acomp[a.id + '|' + e.id] || {};
          const x = { ...comum, id: 'P-' + pad2(np++), st, resp: st.responsavel || respDaAta(e), prazo: st.prazo || e.prazo || '', prazoTxt: e.prazoTxt || '', etapa: e.etapa || '', sit: st.situacao || 'A fazer', nota: st.nota || '' };
          ac.push(x); Ts.forEach(T => T.ac.push(x));
        }
      }
    }
  });
  const hoje = AT2B.hoje();
  ac.forEach(x => { x.late = !!x.prazo && x.prazo < hoje && !FECHADA(x.sit); });
  const ultima = [...D.atas].reverse().find(a => a.conteudo && a.conteudo.prox) || null;
  return { ...D, temas: [...temas.values()], dec, ac, ultima, pode: !D.cliente && (D.papel === 'admin' || D.papel === 'editor') };
}

const U = { q: '' };

async function telaProjeto(id, view, arg, previa){
  if (!cacheProj || cacheProj.id !== id || cacheProj.previa !== previa) {
    app.innerHTML = '<p class="empty">Carregando projeto…</p>';
    const d = await carregarProjeto(id, previa);
    if (!d) { app.innerHTML = ''; app.append(msg('err', 'Projeto não encontrado ou sem acesso.')); return; }
    cacheProj = { id, d, previa }; U.q = '';
  }
  const D = cacheProj.d, P = D.p;
  const b = base(), recentes = [...D.atas].reverse();
  view = view || 'geral';
  if (view === 'reunioes' && D.prox && arg === D.prox.id) view = 'proxima'; // voltou da ata sem registrar nada
  const naAta = view === 'ata' && !!arg;
  const grupo = !naAta ? view : D.prox && D.prox.id === arg ? 'proxima' : 'reunioes';
  if (view === 'reunioes' && !arg && recentes.length) arg = recentes[0].id;
  const on = (v) => !U.q && grupo === v;
  menu([
    { t: 'Visão geral', ic: 'casa', on: on('geral'), href: b + '/geral' },
    { t: 'Reuniões', ic: 'atas', n: D.atas.length, on: on('reunioes'), href: b + '/reunioes', sub: on('reunioes') ? recentes.map(a => ({ t: (brc(a.data) || 'Sem data') + ' · ' + a.rot, on: a.id === arg, href: b + '/reunioes/' + a.id })) : null },
    ...(D.cliente ? [] : [{ t: 'Próxima reunião', ic: 'proxima', on: on('proxima'), href: b + '/proxima' }]),
    { t: 'Gestão de Atividades', ic: 'atividades', on: on('atividades'), href: b + '/atividades' },
    '-', { t: 'Todos os projetos', ic: 'empresa', href: '#/' }
  ], P.nome);
  if (naAta) { ferramentas([]); topo([]); app.innerHTML = ''; mostrarAta(D, arg); return; }
  ferramentas(D.pode ? [h('button', { class: 'btn', onclick: () => { location.hash = '#/c/' + id; } }, 'Ver como cliente')] : []);
  topo([], buscaProjeto(D));
  cabecalhoImpressao(D);

  app.innerHTML = '';
  if (cacheProj.previa) app.append(h('div', { class: 'lei previa' }, h('b', {}, 'Prévia: é isto que o cliente vê. '), 'Rascunhos, anotações internas, prioridades e a pauta em preparação não aparecem aqui. ', h('a', { href: '#/p/' + P.id }, 'Voltar ao painel da equipe')));
  if (U.q.trim()) { vBusca(D); return; }
  const telas = { geral: vGeral, reunioes: vReuniao, atividades: vAtividades };
  if (!D.cliente) telas.proxima = vProxima;
  if (D.pode) telas.config = vConfig;
  (telas[view] || vGeral)(D, arg);
  window.scrollTo(0, 0);
}
function buscaProjeto(D){
  $('#q').placeholder = 'Buscar nas ' + D.atas.length + ' atas do projeto';
  return { valor: U.q, fn: (v) => { U.q = v; if (v.trim()) { app.innerHTML = ''; vBusca(D); menuSemSel(); } else rota(); } };
}
function cabecalhoImpressao(D){
  $('#soimp').textContent = 'Sistema de Gestão de Atas · ' + D.p.nome + ' · ' + D.atas.map(a => a.rot + ' (' + br(a.data) + ')').join(', ') + ' · impresso em ' + br(AT2B.hoje());
}
function menuSemSel(){ document.querySelectorAll('#menu [aria-current=true]').forEach(b => b.setAttribute('aria-current', 'false')); }

const lnkAta = (a) => h('a', { href: base() + '/reunioes/' + a.id, class: 'link', title: a.numero }, brc(a.data) + ' ' + a.rot);
const conta = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
const localDe = (M) => [M.presencial ? 'Presencial' + (M.localPres ? ' · ' + M.localPres : '') : '', M.online ? 'Online' + (M.localOnline ? ' · ' + M.localOnline : '') : ''].filter(Boolean).join(' e ');
const horaDe = (M) => M.inicio ? M.inicio + (M.termino ? ' às ' + M.termino : '') : '';

function vGeral(D){
  const b = base();
  app.append(h('div', { class: 'head' }, h('div', {}, h('h2', {}, D.p.nome), h('p', { class: 'sub' }, D.p.contrato || D.p.codigo)),
    D.pode ? h('div', { class: 'acts' }, h('a', { class: 'btn', href: b + '/config' }, 'Configurar projeto')) : null));
  if (!D.atas.length) { app.append(h('p', { class: 'empty' }, D.cliente ? 'As informações aparecem aqui quando a primeira ata for emitida.' : 'Nenhuma reunião registrada. Comece pela pauta em Próxima reunião.')); return; }
  const ult = D.ultima, prox = (ult && ult.conteudo.prox) || {};
  const doCliente = D.ac.filter(x => !FECHADA(x.sit) && ehDoCliente(D, x));
  const cliente = nomeCliente(D);

  const linha = h('ol', { class: 'linha' });
  [...D.atas].reverse().forEach(a => {
    const C = a.conteudo || {}, M = C.meta || {};
    const nD = D.dec.filter(x => x.ata === a).length, nP = D.ac.filter(x => x.ata === a).length;
    linha.append(h('li', {}, h('a', { href: b + '/reunioes/' + a.id }, (br(a.data) || 'Sem data') + ' · ' + (a.titulo || a.rot)), a.status === 'rascunho' ? h('span', { class: 'st rascunho' }, 'Rascunho') : null,
      h('p', { class: 'meta' }, [a.rot, horaDe(M), localDe(M)].filter(Boolean).join(' · ')),
      h('p', {}, (C.itens || []).map(i => i.assunto).filter(Boolean).join('; ')),
      h('p', { class: 'meta' }, conta(nD, 'decisão', 'decisões') + ' e ' + conta(nP, 'ação', 'ações'))));
  });
  app.append(h('div', { class: 'geral' },
    h('section', {}, h('h3', { class: 'sec' }, 'Reuniões realizadas'), linha),
    h('section', {}, h('h3', { class: 'sec' }, 'Próxima reunião'),
      h('p', {}, h('b', {}, (!D.cliente && D.prox && br(D.prox.data)) || prox.quando || 'Data a definir')), prox.pauta ? h('p', { class: 'pre' }, prox.pauta) : null,
      h('p', { class: 'meta' }, 'Conforme a ' + ult.rot + ' de ' + br(ult.data) + '.'),
      D.cliente ? null : h('p', { style: 'margin-top:8px' }, h('a', { href: b + '/proxima' }, 'Abrir a pauta')),
      cliente ? [h('h3', { class: 'sec' }, 'Ações que envolvem o ' + cliente + ' (' + doCliente.length + ')'),
        doCliente.length ? h('ul', { class: 'curta' }, doCliente.map(x => h('li', {}, h('b', { class: 'id' }, x.id), ' ', x.texto, h('span', { class: 'meta' }, ' ' + x.resp + ' · ' + (x.prazo ? br(x.prazo) : x.prazoTxt || 'sem prazo')))))
          : h('p', { class: 'none' }, 'Nenhuma ação em aberto.')] : null)));

  app.append(h('h3', { class: 'sec' }, 'Decisões mais recentes'));
  const ultDec = [...D.dec].reverse().slice(0, 5);
  if (!ultDec.length) app.append(h('p', { class: 'none' }, 'Nenhuma decisão registrada ainda.'));
  ultDec.forEach(x => app.append(linhaDec(x)));

}
const nomeCliente = (D) => { const a = [...D.atas].reverse().find(a => a.conteudo && a.conteudo.emissao && (a.conteudo.emissao.orgB || '').trim()); return a ? a.conteudo.emissao.orgB.trim() : ''; };
function ehDoCliente(D, x){
  const c = norm(nomeCliente(D)); if (!c) return false;
  const pessoas = (x.ata.conteudo.participantes || []).filter(p => norm(p.org) === c).map(p => norm(p.nome));
  return [...(x.enc.resp || []), ...String(x.enc.respOutro || '').split('/')].map(norm).some(r => r === c || pessoas.includes(r));
}

/* Excluir ata: só administradores da empresa (regra ata_atas_del no banco), digitando o texto mostrado. */
function botaoExcluir(D, a){
  return D.pode && D.papelOrg === 'admin' ? h('button', { class: 'btn danger', onclick: () => excluirAta(a) }, 'Excluir ata') : null;
}
function excluirAta(a){
  const frase = 'EXCLUIR ' + a.numero;
  const campo = h('input', { class: 'in', type: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-labelledby': 'exTexto' });
  const ok = h('button', { class: 'btn perigo', type: 'submit', disabled: true }, 'Excluir para sempre');
  const out = h('div', { role: 'alert' });
  const dlg = h('dialog', { class: 'confirma', 'aria-labelledby': 'exTitulo' }, h('form', {},
    h('h2', { id: 'exTitulo' }, 'Excluir a ata ' + a.numero + '?'),
    h('p', {}, 'A discussão, as decisões, as ações e as anotações desta ata serão apagadas para todos' + (a.status === 'rascunho' ? '' : ', inclusive para o cliente') + '. Não dá para desfazer.'),
    h('p', { id: 'exTexto' }, 'Para confirmar, digite o texto igual a este:', h('b', { class: 'frase' }, frase)),
    campo, out,
    h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Cancelar'), ok)));
  campo.oninput = () => { ok.disabled = campo.value.trim() !== frase; };
  dlg.querySelector('form').onsubmit = async (ev) => {
    ev.preventDefault();
    if (campo.value.trim() !== frase) return;
    ok.disabled = true; out.innerHTML = '';
    const { data, error } = await sb.from('ata_atas').delete().eq('id', a.id).select('id');
    if (error || !data || !data.length) { out.append(msg('err', 'Não foi possível excluir: ' + (error ? error.message : 'você não tem permissão ou a ata já foi excluída.'))); ok.disabled = false; return; }
    localStorage.removeItem('at2batas.bkp.' + a.id);
    dlg.close(); say('Ata ' + a.numero + ' excluída');
    const destino = base() + '/geral'; cacheProj = null;
    if (location.hash === destino) rota(); else location.hash = destino;
  };
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal(); campo.focus();
}

/* Uma reunião inteira: identificação, participantes, discussão, decisões, ações, documentos e próxima. */
function vReuniao(D, id){
  if (!D.atas.length) { app.append(h('h2', {}, 'Reuniões'), h('p', { class: 'empty' }, 'Nenhuma reunião registrada ainda.')); return; }
  const a = D.atas.find(x => x.id === id);
  if (!a) { app.append(msg('err', 'Reunião não encontrada ou ainda não emitida.')); return; }
  const C = a.conteudo || {}, M = C.meta || {}, prox = C.prox || {};
  app.append(h('div', { class: 'head' }, h('div', {}, h('h2', {}, (br(a.data) || 'Sem data') + ' · ' + (a.titulo || 'Reunião')), h('p', { class: 'sub' }, a.numero + ' ', h('span', { class: 'st ' + a.status }, STATUS[a.status]))),
    h('div', { class: 'acts' }, botaoExcluir(D, a), h('a', { class: 'btn pri', href: base() + '/ata/' + a.id }, D.pode ? 'Abrir ata' : 'Abrir ata para imprimir'))));
  const dl = h('dl', {}), campo = (t, v) => { if (v) dl.append(h('dt', {}, t), h('dd', {}, v)); };
  campo('Horário', horaDe(M)); campo('Local', localDe(M)); campo('Tipo', [...(M.tipos || []), M.tipoOutra].filter(Boolean).join(', '));
  campo('Etapa', (M.etapas || []).join(', ')); campo('Convocada por', M.convocada); campo('Redigida por', M.redigida);
  const porOrg = new Map();
  (C.participantes || []).filter(p => p.presente && (p.nome || '').trim()).forEach(p => { const o = p.org || 'Outros'; porOrg.set(o, [...(porOrg.get(o) || []), p.nome]); });
  campo('Presentes', porOrg.size ? [...porOrg].map(([o, ns]) => h('div', {}, h('b', {}, o + ': '), ns.join(', '))) : null);
  app.append(dl, h('h3', { class: 'sec' }, 'Pauta e discussão'));
  (C.itens || []).forEach((it, i) => {
    const regs = (it.registros || []).map(r => (r.t || '').trim()).filter(Boolean);
    app.append(h('section', { class: 'itr' }, h('h4', {}, (i + 1) + '. ' + (it.assunto || 'Sem assunto') + (it.adicional ? ' (fora da pauta)' : '')),
      regs.length ? h('ul', { class: 'reg' }, regs.map(t => h('li', {}, t))) : h('p', { class: 'none' }, 'Sem registro de discussão.')));
  });
  const ds = D.dec.filter(x => x.ata === a), as = D.ac.filter(x => x.ata === a);
  app.append(h('h3', { class: 'sec' }, 'Decisões')); if (!ds.length) app.append(h('p', { class: 'none' }, 'Nenhuma decisão registrada.')); ds.forEach(x => app.append(linhaDec(x, true)));
  app.append(h('h3', { class: 'sec' }, 'Ações')); if (!as.length) app.append(h('p', { class: 'none' }, 'Nenhuma ação registrada.')); as.forEach(x => app.append(linhaAc(D, x)));
  const riscos = (C.riscos || []).filter(r => r.desc);
  if (riscos.length) app.append(h('h3', { class: 'sec' }, 'Riscos'), h('ul', { class: 'reg' }, riscos.map(r => h('li', {}, [r.num, r.desc, r.acao].filter(Boolean).join(' · ')))));
  const docs = (C.docs || []).filter(d => d.doc);
  if (docs.length) app.append(h('h3', { class: 'sec' }, 'Documentos'), h('ul', { class: 'reg' }, docs.map(d => h('li', {}, [d.doc, d.fluxo, br(d.data)].filter(Boolean).join(' · ')))));
  if (prox.quando || prox.pauta) app.append(h('h3', { class: 'sec' }, 'Próxima reunião prevista nesta ata'), h('p', {}, prox.quando), h('p', { class: 'pre' }, prox.pauta));
}

function linhaDec(x, naReuniao){
  return h('div', { class: 'dec' }, h('span', { class: 'id' }, x.id), h('div', {}, x.texto || '—'),
    h('div', { class: 'meta' }, naReuniao ? null : lnkAta(x.ata), x.por ? h('div', {}, 'Decidido por: ' + x.por) : null, x.impacto ? h('div', {}, 'Impacto: ' + x.impacto) : null));
}

/* Aplica uma mudança já gravada aos dados em memória e refaz ações, temas e atrasos. */
function atualizar(fn){
  const D = cacheProj.d, novo = { ...D, atas: D.prox ? [...D.atas, D.prox] : D.atas };
  fn(novo); cacheProj.d = derivar(novo);
}
async function salvarAcomp(x, campos){
  const row = { ata_id: x.ata.id, enc_id: x.enc.id, situacao: x.sit, nota: x.nota || null, ...campos };
  const { data, error } = await sb.from('ata_acompanhamento').upsert(row, { onConflict: 'ata_id,enc_id' }).select(CAMPOS_ACOMP).single();
  if (error) { alert('Não foi possível salvar: ' + error.message); return false; }
  atualizar(D => { D.acomp = [...D.acomp.filter(s => s.ata_id !== row.ata_id || s.enc_id !== row.enc_id), data]; });
  Object.assign(x, { sit: row.situacao, nota: row.nota || '' }); x.late = !!x.prazo && x.prazo < AT2B.hoje() && !FECHADA(x.sit);
  say('Salvo'); return true;
}

function linhaAc(D, x){
  const sel = h('select', { class: 'in' }, SITS.map(s => h('option', { value: s }, s)));
  sel.value = x.sit;
  sel.onchange = async () => { if (await salvarAcomp(x, { situacao: sel.value })) rota(); else sel.value = x.sit; };
  const nota = h('input', { class: 'in', value: x.nota, 'aria-label': 'Anotação interna da ' + x.id, placeholder: 'Anotação interna', hidden: !x.nota });
  nota.onchange = () => salvarAcomp(x, { nota: nota.value.trim() });
  const anotar = D.pode && !x.nota ? h('button', { class: 'link', onclick: () => { nota.hidden = false; anotar.remove(); nota.focus(); } }, 'Anotar') : null;
  return h('div', { class: 'ac' + (FECHADA(x.sit) ? ' done' : '') },
    h('span', { class: 'id' }, x.id),
    h('div', { class: 'd' }, h('div', { class: 'tx' }, x.texto || '—'), D.pode ? [nota, anotar] : x.nota ? h('p', { class: 'meta' }, x.nota) : null),
    h('label', {}, 'Responsável', h('div', {}, x.resp || h('span', { class: 'tag' }, 'Sem responsável'))),
    h('label', {}, 'Prazo', h('div', {}, x.prazo ? (x.late ? h('span', { class: 'tag late' }, br(x.prazo) + ' · atrasada') : br(x.prazo)) : h('span', { class: 'tag' }, x.prazoTxt || 'Sem prazo'))),
    h('label', {}, 'Situação', D.pode ? sel : h('div', {}, h('span', { class: 'sit s' + SITS.indexOf(x.sit) }, x.sit))));
}

/* ---------- Próxima reunião: pauta ---------- */
const PENDE = /\b(a|à|sujeit[ao]s? à) (confirmar|definir|validar|verificar|confirmação|validação)|; confirmar\b|\bavaliar\b/i;

/* Sugestão: a pauta prevista na última ata e, por tema, o que ficou a confirmar e as ações em aberto. */
function sugerirPauta(D){
  const itens = [], novo = (assunto, linhas) => { const it = AT2B.novoItem(assunto, false); it.definir = linhas.join('\n'); itens.push(it); };
  const frase = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const prevista = D.ultima ? String(D.ultima.conteudo.prox.pauta || '').split(/[\n;]/).map(t => t.trim().replace(/\.$/, '')).filter(Boolean) : [];
  prevista.forEach(t => novo(frase(t), []));
  for (const T of D.temas) {
    const linhas = [], ultimas = [...T.porAta.values()].pop() || [];
    ultimas.forEach(g => g.registros.forEach(r => r.t.split(/(?<=[.;])\s+/).filter(f => PENDE.test(f)).forEach(f => linhas.push(frase(f.trim().replace(/[.;]$/, ''))))));
    T.ac.filter(x => x.tema === T && !FECHADA(x.sit)).forEach(x => {
      const falta = [x.resp ? '' : 'responsável', x.prazo ? '' : 'prazo'].filter(Boolean).join(' e ');
      linhas.push(x.id + ': ' + x.texto.replace(/\.$/, '') + (falta ? ' (definir ' + falta + ')' : ''));
    });
    if (!linhas.length) continue;
    const igual = itens.find(it => norm(T.nome).includes(norm(it.assunto)));
    if (igual) Object.assign(igual, { definir: linhas.join('\n'), tema: T.nome }); else novo(T.nome, linhas);
  }
  return itens.length ? itens : [AT2B.novoItem('', false)];
}

function novaPauta(D){
  const ult = D.atas[D.atas.length - 1], numero = AT2B.proximoNumero(D.p.codigo, D.atas.map(a => a.numero));
  const C = ult && ult.conteudo && ult.conteudo.meta ? AT2B.derivarAta(ult.conteudo, numero, D.p.org.nome) : AT2B.ataVazia({ contrato: D.p.contrato || '', numero, org: D.p.org.nome });
  const seq = AT2B.proximaNumeracao(D.atas.map(a => a.conteudo));
  Object.assign(C.meta, { data: '', iniD: String(seq.d), iniP: String(seq.p) });
  C.itens = sugerirPauta(D);
  return C;
}

let pautaPendente = false;
window.addEventListener('beforeunload', (e) => { if (pautaPendente) { e.preventDefault(); e.returnValue = ''; } });

function vProxima(D){
  const pronta = D.prox && ((D.prox.conteudo && D.prox.conteudo.itens) || []).some(it => (it.assunto || it.definir || '').trim());
  // a sugestão só é gravada quando alguém mexe nela ou abre a ata
  const C = D.rascunhoPauta || (D.rascunhoPauta = pronta ? D.prox.conteudo : novaPauta(D));
  const estado = h('span', { class: 'meta', role: 'status' }, pronta ? '' : 'Pauta sugerida a partir das atas');
  let t = null, fila = Promise.resolve(true);
  const gravar = async () => {
    const row = { conteudo: C, numero: C.meta.numero, data: C.meta.data || null, titulo: C.meta.titulo || null };
    const q = D.prox ? sb.from('ata_atas').update(row).eq('id', D.prox.id).eq('updated_at', D.prox.updated_at) : sb.from('ata_atas').insert({ projeto_id: D.p.id, ...row });
    const { data, error } = await q.select('id,updated_at');
    if (error) { estado.textContent = 'Não foi possível salvar: ' + error.message; return false; }
    if (!data || !data.length) { pautaPendente = false; alert('Outra pessoa alterou esta pauta. Vou carregar a versão mais nova.'); cacheProj = null; rota(); return false; }
    D.prox = { ...(D.prox || { status: 'rascunho' }), ...row, ...data[0] };
    if (!t) { pautaPendente = false; estado.textContent = 'Salvo'; }
    return true;
  };
  const salvarJa = () => { clearTimeout(t); t = null; return (fila = fila.then(gravar, gravar)); };
  const mudou = () => { pautaPendente = true; estado.textContent = 'Salvando…'; clearTimeout(t); t = setTimeout(salvarJa, 600); };

  const data = h('input', { class: 'in', type: 'date', value: C.meta.data || '', disabled: !D.pode });
  data.onchange = () => { C.meta.data = data.value; mudou(); };
  const abrir = h('button', { class: 'btn pri', onclick: async () => { abrir.disabled = true; if (await salvarJa()) location.hash = base() + '/ata/' + D.prox.id; else abrir.disabled = false; } }, 'Abrir ata da reunião');
  app.append(h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Próxima reunião'), h('p', { class: 'sub' }, 'O que precisa ser definido. Edite, tire ou acrescente itens. Tudo vai pronto para a ata.')),
    h('div', { class: 'acts' }, estado, h('label', { class: 'dt' }, 'Data', data), D.prox ? botaoExcluir(D, D.prox) : null, D.pode ? abrir : null)));

  const lista = h('ol', { class: 'pauta' });
  const desenhar = (foco) => {
    lista.innerHTML = '';
    C.itens.forEach((it, i) => {
      const assunto = h('input', { class: 'in as', value: it.assunto || '', placeholder: 'Assunto', 'aria-label': 'Assunto do item ' + (i + 1), disabled: !D.pode });
      assunto.oninput = () => { it.assunto = assunto.value; mudou(); };
      const def = h('textarea', { class: 'in def', rows: Math.max(1, String(it.definir || '').split('\n').length), value: it.definir || '', placeholder: 'O que precisa ser definido (um ponto por linha)', 'aria-label': 'O que definir no item ' + (i + 1), disabled: !D.pode });
      def.oninput = () => { it.definir = def.value; mudou(); };
      const mover = (d) => { C.itens.splice(i, 1); C.itens.splice(i + d, 0, it); mudou(); desenhar(); };
      lista.append(h('li', {}, h('span', { class: 'n' }, String(i + 1)), h('div', { class: 'c' }, assunto, def),
        D.pode ? h('div', { class: 'bts' },
          h('button', { class: 'btn sm', title: 'Subir', 'aria-label': 'Subir item ' + (i + 1), disabled: i === 0, onclick: () => mover(-1) }, '↑'),
          h('button', { class: 'btn sm', title: 'Descer', 'aria-label': 'Descer item ' + (i + 1), disabled: i === C.itens.length - 1, onclick: () => mover(1) }, '↓'),
          h('button', { class: 'btn sm', title: 'Remover', 'aria-label': 'Remover item ' + (i + 1), onclick: () => { if ((it.assunto || it.definir) && !confirm('Remover “' + (it.assunto || 'este item') + '” da pauta?')) return; C.itens.splice(i, 1); mudou(); desenhar(); } }, '✕')) : null));
      if (foco === i) assunto.focus();
    });
  };
  desenhar();
  app.append(lista);
  if (D.pode) app.append(h('button', { class: 'btn', onclick: () => { C.itens.push(AT2B.novoItem('', false)); desenhar(C.itens.length - 1); } }, '+ Novo item'));
}

/* ---------- Gestão de Atividades: ações das atas + atividades avulsas ---------- */
const PRIS = ['Alta', 'Média', 'Baixa', 'Sem prioridade'];
const VISOES = [['linha', 'Linha do tempo'], ['kanban', 'Kanban'], ['prioridade', 'Priorização']];
const filtro = { resp: '', sit: '' };

function listarAtividades(D){
  const hoje = AT2B.hoje();
  const das = D.ac.map(x => ({ x, id: x.id, texto: x.texto, resp: x.resp, sit: x.sit, nota: x.nota, prazo: x.prazo, late: x.late,
    // "Urgente" escrito na ata vale como prioridade alta até alguém escolher outra
    pri: x.st.prioridade || (/urgente/i.test(x.prazoTxt) ? 'Alta' : 'Sem prioridade'),
    inicio: x.st.inicio || '', de: x.st.inicio || x.ata.data || hoje, fim: x.st.concluida_em || '' }));
  const livres = D.livres.map(r => ({ r, id: '', texto: r.texto, resp: r.responsavel || '', sit: r.situacao, nota: r.nota || '', prazo: r.prazo || '',
    late: !!r.prazo && r.prazo < hoje && !FECHADA(r.situacao), pri: r.prioridade || 'Sem prioridade',
    inicio: r.inicio || '', de: r.inicio || [r.concluida_em, r.prazo, r.created_at.slice(0, 10)].filter(Boolean).sort()[0], fim: r.concluida_em || '' }));
  return [...das, ...livres];
}
async function salvarAtividade(D, it, campos){
  if (it.x) return salvarAcomp(it.x, campos);
  const T = sb.from('ata_atividades');
  const { data, error } = await (it.r ? T.update(campos).eq('id', it.r.id) : T.insert({ projeto_id: D.p.id, ...campos })).select(CAMPOS_LIVRE).single();
  if (error) { alert('Não foi possível salvar: ' + error.message); return false; }
  atualizar(N => { N.livres = it.r ? N.livres.map(r => r.id === data.id ? data : r) : [...N.livres, data]; });
  say('Salvo'); return true;
}

function vAtividades(D, visao){
  if (D.cliente || !VISOES.some(v => v[0] === visao)) visao = 'linha';
  const todas = listarAtividades(D), n = (s) => todas.filter(i => i.sit === s).length;
  app.append(h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Gestão de Atividades'),
    h('p', { class: 'sub' }, todas.length ? conta(todas.length, 'atividade', 'atividades') + ': ' + conta(n('Concluída'), 'concluída', 'concluídas') + ', ' + n('Em andamento') + ' em andamento e ' + n('A fazer') + ' a fazer.' : 'As ações registradas nas atas aparecem aqui sozinhas.')),
    D.pode ? h('div', { class: 'acts' }, h('button', { class: 'btn pri', onclick: () => abrirAtividade(D, {}) }, '+ Nova atividade')) : null));

  const resps = [...new Set(todas.flatMap(i => i.resp.split(' / ')).filter(Boolean))].sort();
  if (filtro.resp && filtro.resp !== '-' && !resps.includes(filtro.resp)) filtro.resp = '';
  const escolha = (campo, rot, ops) => {
    const s = h('select', { class: 'in', 'aria-label': rot }, ops.map(([v, t]) => h('option', { value: v }, t)));
    s.value = filtro[campo]; s.onchange = () => { filtro[campo] = s.value; rota(); }; return s;
  };
  app.append(h('div', { class: 'barra' }, D.cliente ? h('h3', { class: 'sec' }, 'Linha do tempo') : h('nav', { class: 'tabs2', 'aria-label': 'Modo de ver' }, VISOES.map(([v, t]) => h('a', { href: base() + '/atividades/' + v, class: v === visao ? 'on' : '', 'aria-current': v === visao ? 'page' : null }, t))),
    visao === 'linha' ? escolha('sit', 'Situação', [['', 'Todas as situações'], ['abertas', 'Em aberto'], ['Concluída', 'Executadas']]) : null,
    escolha('resp', 'Responsável', [['', 'Todos os responsáveis'], ...resps.map(r => [r, r]), ['-', 'Sem responsável']])));

  const its = todas.filter(i => !filtro.resp || (filtro.resp === '-' ? !i.resp : i.resp.split(' / ').includes(filtro.resp)));
  if (visao === 'linha') linhaDoTempo(D, its.filter(i => !filtro.sit || (filtro.sit === 'abertas' ? !FECHADA(i.sit) : i.sit === filtro.sit)));
  else if (visao === 'kanban') {
    quadroCartoes(D, its, 'sit', 'situacao', SITS.slice(0, 3));
    const canc = its.filter(i => i.sit === 'Cancelada');
    if (canc.length) app.append(h('details', { class: 'canc' }, h('summary', {}, conta(canc.length, 'atividade cancelada', 'atividades canceladas')), canc.map(i => cartao(D, i, 'sit'))));
  } else quadroCartoes(D, its.filter(i => !FECHADA(i.sit)), 'pri', 'prioridade', PRIS);
}

/* Kanban e priorização: as mesmas fichas, em colunas por situação ou por prioridade. */
let arrastado = null;
function quadroCartoes(D, its, campo, coluna, cols){
  const porData = (a, b) => (a.prazo || '9').localeCompare(b.prazo || '9');
  app.append(h('div', { class: 'board c' + cols.length }, cols.map(c => {
    const L = its.filter(i => i[campo] === c).sort(c === 'Concluída' ? (a, b) => b.fim.localeCompare(a.fim) : porData);
    const col = h('section', { class: 'col' }, h('h3', {}, c + ' ', h('small', {}, String(L.length))), L.map(i => cartao(D, i, campo)));
    if (D.pode) {
      col.ondragover = (e) => { if (arrastado) { e.preventDefault(); col.classList.add('over'); } };
      col.ondragleave = (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('over'); };
      col.ondrop = async (e) => {
        e.preventDefault(); col.classList.remove('over');
        const i = arrastado; arrastado = null;
        if (i && i[campo] !== c && await salvarAtividade(D, i, { [coluna]: c })) rota();
      };
    }
    return col;
  })));
  if (D.pode) app.append(h('p', { class: 'meta' }, 'Arraste a ficha para outra coluna ou clique nela para editar.'));
}
const prazoDe = (i) => i.sit === 'Concluída' ? (i.fim ? 'Concluída em ' + br(i.fim) : '') : i.prazo ? (i.late ? h('span', { class: 'tag late' }, br(i.prazo) + ' · atrasada') : 'Prazo ' + br(i.prazo)) : 'Sem prazo';
function cartao(D, i, campo){
  const e = h('article', { class: 'card', draggable: D.pode ? 'true' : null, onclick: () => abrirAtividade(D, i) },
    h('button', { class: 'tx' }, i.id ? h('b', { class: 'id' }, i.id + ' ') : null, i.texto),
    h('div', { class: 'meta' }, i.resp || 'Sem responsável'), h('div', { class: 'meta' }, prazoDe(i),
      campo === 'sit' && !FECHADA(i.sit) && i.pri !== 'Sem prioridade' ? ' · Prioridade ' + i.pri.toLowerCase() : campo === 'pri' && i.sit === 'Em andamento' ? ' · Em andamento' : ''));
  e.ondragstart = (ev) => { arrastado = i; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', i.id || i.texto); };
  e.ondragend = () => { arrastado = null; };
  return e;
}

/* Linha do tempo: uma barra por atividade, do início (ou da data da ata) até a conclusão, o prazo ou hoje. */
function linhaDoTempo(D, its){
  if (!its.length) { app.append(h('p', { class: 'empty' }, 'Nenhuma atividade para mostrar.')); return; }
  const hoje = AT2B.hoje(), DIA = 864e5, num = (s) => Date.parse(s + 'T00:00:00Z') / DIA, iso = (d) => new Date(d * DIA).toISOString().slice(0, 10);
  const ate = (i) => { const f = i.sit === 'Cancelada' ? i.de : i.fim || (i.prazo > hoje ? i.prazo : hoje); return f < i.de ? i.de : f; };
  const reun = D.atas.filter(a => a.data);
  const ini = Math.min(...its.map(i => num(i.de)), ...reun.map(a => num(a.data))), fim = Math.max(num(hoje), ...its.map(i => num(ate(i))), ...reun.map(a => num(a.data))) + 1;
  const pos = (d) => (d - ini) / (fim - ini) * 100;
  const passo = [7, 14, 28, 56, 91, 182].find(p => (fim - ini) / p <= 6) || Math.ceil((fim - ini) / 6);
  const marcas = []; for (let d = ini; d < fim; d += passo) marcas.push(d);
  const anos = iso(ini).slice(0, 4) !== iso(fim).slice(0, 4);
  const trilho = (...k) => h('div', { class: 'tr' }, marcas.map(d => h('i', { style: 'left:' + pos(d) + '%' })), h('i', { class: 'hj', style: 'left:' + pos(num(hoje)) + '%' }), k.flat());
  const G = h('div', { class: 'gantt' },
    h('div', { class: 'gl eixo' }, h('span'), h('div', { class: 'tr' }, marcas.map(d => h('span', { style: 'left:' + pos(d) + '%' }, brc(iso(d)) + (anos ? '/' + iso(d).slice(2, 4) : ''))))));
  if (reun.length) G.append(h('div', { class: 'gl' }, h('b', {}, 'Reuniões'), trilho(reun.map(a => h('a', { class: 'reu', href: base() + '/reunioes/' + a.id, style: 'left:' + pos(num(a.data)) + '%', title: br(a.data) + ' · ' + (a.titulo || a.rot), 'aria-label': 'Reunião de ' + br(a.data) })))));
  [...its].sort((a, b) => a.de.localeCompare(b.de) || (a.id || 'Z').localeCompare(b.id || 'Z', 'pt', { numeric: true })).forEach(i => {
    const p = pos(num(i.de)), f = pos(num(ate(i)) + 1);
    G.append(h('div', { class: 'gl' }, h('div', {}, h(D.cliente ? 'div' : 'button', { class: 'tx', onclick: D.cliente ? null : () => abrirAtividade(D, i) }, i.id ? h('b', { class: 'id' }, i.id + ' ') : null, i.texto),
      h('div', { class: 'meta' }, i.sit === 'Concluída' ? '' : i.sit + ' · ', prazoDe(i), ' · ' + (i.resp || 'Sem responsável'))),
      trilho(h('div', { class: 'bar b' + SITS.indexOf(i.sit) + (i.late ? ' late' : ''), style: 'left:' + p + '%;width:' + (f - p) + '%', title: br(i.de) + ' a ' + (i.fim || i.prazo ? br(i.fim || i.prazo) : 'hoje, sem prazo') }))));
  });
  app.append(G, h('p', { class: 'legenda meta' }, [['b0', 'A fazer'], ['b1', 'Em andamento'], ['b2', 'Concluída'], ['late', 'Atrasada'], ['hj', 'Hoje']].map(([c, t]) => h('span', {}, h('i', { class: 'bar ' + c }), t))),
    h('p', { class: 'meta' }, 'Sem data de início informada, a barra começa na data da ata.'));
}

function abrirAtividade(D, it){
  const x = it.x, nova = !x && !it.r, pode = D.pode;
  const lista = (ops, v) => { const s = h('select', { class: 'in', disabled: !pode }, ops.map(o => h('option', { value: o }, o))); s.value = v; return s; };
  const data = (v) => h('input', { class: 'in', type: 'date', value: v || '', disabled: !pode });
  const texto = h('textarea', { class: 'in', rows: 2, value: it.texto || '', required: true, disabled: !pode });
  const resp = h('input', { class: 'in', value: it.resp || '', list: 'dlResp', disabled: !pode });
  const sit = lista(SITS, it.sit || 'A fazer'), pri = lista(PRIS, it.pri || 'Sem prioridade');
  const inicio = data(it.inicio), prazo = data(it.prazo), fim = data(it.fim);
  const nota = h('textarea', { class: 'in', rows: 2, value: it.nota || '', disabled: !pode });
  const lFim = h('label', { class: 'f' }, 'Concluída em', fim);
  sit.onchange = () => { lFim.hidden = sit.value !== 'Concluída'; if (!lFim.hidden && !fim.value) fim.value = AT2B.hoje(); }; lFim.hidden = sit.value !== 'Concluída';
  $('#dlResp').replaceChildren(...[...new Set([...D.ac.map(a => a.resp), ...D.livres.map(r => r.responsavel), ...D.atas.flatMap(a => ((a.conteudo || {}).participantes || []).map(p => p.nome))].filter(Boolean))].sort().map(v => h('option', { value: v })));
  const ok = h('button', { class: 'btn pri', type: 'submit' }, 'Salvar');
  const dlg = h('dialog', { class: 'confirma ativ', 'aria-labelledby': 'atTitulo' }, h('form', {},
    h('h2', { id: 'atTitulo' }, nova ? 'Nova atividade' : x ? 'Atividade ' + x.id : 'Atividade'),
    x ? h('div', {}, h('p', {}, x.texto), h('p', { class: 'meta' }, 'Registrada na ata ', h('a', { class: 'link', href: base() + '/reunioes/' + x.ata.id, onclick: () => dlg.close() }, x.ata.rot + ' de ' + br(x.ata.data)), '. O que mudar aqui não altera a ata.'))
      : h('label', { class: 'f' }, 'Atividade', texto),
    h('div', { class: 'duas' }, h('label', { class: 'f' }, 'Situação', sit), h('label', { class: 'f' }, 'Prioridade', pri), h('label', { class: 'f' }, 'Início', inicio), h('label', { class: 'f' }, 'Prazo', prazo), h('label', { class: 'f' }, 'Responsável', resp), lFim),
    h('label', { class: 'f' }, 'Anotação interna', nota),
    h('div', { class: 'row end' },
      it.r && pode ? h('button', { class: 'btn danger', type: 'button', onclick: async () => {
        if (!confirm('Excluir a atividade “' + it.texto + '”? Não dá para desfazer.')) return;
        const { error } = await sb.from('ata_atividades').delete().eq('id', it.r.id);
        if (error) { alert('Não foi possível excluir: ' + error.message); return; }
        atualizar(N => { N.livres = N.livres.filter(r => r.id !== it.r.id); }); dlg.close(); say('Atividade excluída'); rota();
      } }, 'Excluir') : null, h('div', { class: 'spacer' }),
      h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, pode ? 'Cancelar' : 'Fechar'), pode ? ok : null)));
  dlg.querySelector('form').onsubmit = async (ev) => {
    ev.preventDefault();
    const t = texto.value.trim(); if (!x && !t) return;
    const v = resp.value.trim(), c = { situacao: sit.value, prioridade: pri.value, inicio: inicio.value || null, prazo: prazo.value || null, responsavel: v || null,
      concluida_em: sit.value === 'Concluída' ? fim.value || null : null, nota: nota.value.trim() || null };
    if (x) { if (v === respDaAta(x.enc)) c.responsavel = null; if (c.prazo === (x.enc.prazo || null)) c.prazo = null; } else c.texto = t;
    ok.disabled = true;
    if (await salvarAtividade(D, it, c)) { dlg.close(); rota(); } else ok.disabled = false;
  };
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal(); (nova ? texto : sit).focus();
}

function importar(D){
  const f = h('input', { type: 'file', accept: '.json,application/json' });
  f.onchange = async () => {
    const file = f.files[0]; if (!file) return;
    try {
      const d = JSON.parse(await file.text());
      if (!d.meta || !d.itens) throw new Error('arquivo não é uma ata');
      const numero = (d.meta.numero || '').trim() || AT2B.proximoNumero(D.p.codigo, D.atas.map(a => a.numero));
      if (D.atas.some(a => a.numero === numero) && !confirm('Já existe a ata ' + numero + ' neste projeto. Importar mesmo assim como outra ata?')) return;
      if (!d.emissao) d.emissao = AT2B.ataVazia({ org: D.p.org.nome }).emissao;
      const { data, error } = await sb.from('ata_atas').insert({ projeto_id: D.p.id, numero, titulo: d.meta.titulo || null, data: d.meta.data || null, conteudo: d }).select('id').single();
      if (error) throw error;
      cacheProj = null; say('Ata ' + numero + ' importada'); location.hash = '#/p/' + D.p.id + '/ata/' + data.id;
    } catch (e) { alert('Não foi possível importar: ' + e.message); }
  };
  f.click();
}

/* ---------- Busca ---------- */
function vBusca(D){
  const q = norm(U.q), R = [];
  const hit = (s) => norm(s).includes(q);
  const ir = (a) => base() + '/reunioes/' + a.id;
  for (const a of D.atas) for (const it of (a.conteudo && a.conteudo.itens) || []) {
    if (hit(it.assunto)) R.push({ t: 'Pauta', txt: it.assunto, a, go: ir(a) });
    for (const r of it.registros || []) if (hit(r.t)) R.push({ t: 'Discussão · ' + (it.assunto || ''), txt: r.t, a, go: ir(a) });
  }
  D.dec.forEach(x => { if (hit(x.texto) || hit(x.por)) R.push({ t: x.id + ' · Decisão', txt: x.texto, a: x.ata, go: ir(x.ata) }); });
  D.ac.forEach(x => { if (hit(x.texto) || hit(x.resp) || hit(x.nota)) R.push({ t: x.id + ' · Ação · ' + x.sit, txt: x.texto, a: x.ata, go: ir(x.ata) }); });
  D.livres.forEach(r => { if (hit(r.texto) || hit(r.responsavel) || hit(r.nota)) R.push({ t: 'Atividade · ' + r.situacao, txt: r.texto, go: base() + '/atividades' }); });
  const mark = (s) => { const i = norm(s).indexOf(q); if (i < 0) return esc(s); return esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>' + esc(s.slice(i + q.length)); };
  app.append(h('h2', {}, R.length + (R.length === 1 ? ' resultado' : ' resultados') + ' para “' + U.q.trim() + '”'));
  R.slice(0, 300).forEach(r => app.append(h('div', { class: 'dec', style: 'grid-template-columns:minmax(0,1fr) 200px' },
    h('div', {}, h('div', { class: 'meta' }, r.t), h('button', { class: 'link', style: 'font-size:16px;text-align:left', html: mark(r.txt), onclick: () => { U.q = ''; $('#q').value = ''; location.hash = r.go; rota(); } })),
    h('div', { class: 'meta' }, r.a ? lnkAta(r.a) : ''))));
}

/* ---------- Configurar projeto ---------- */
function vConfig(D){
  const P = D.p;
  const codigo = h('input', { class: 'in', value: P.codigo }), nome = h('input', { class: 'in', value: P.nome }), contrato = h('input', { class: 'in', value: P.contrato || '' });
  app.append(h('h2', {}, 'Configurar projeto'), h('section', { class: 'panel' },
    h('div', { class: 'row' }, h('label', { class: 'f' }, 'Código (numeração das atas)', codigo), h('label', { class: 'f' }, 'Nome', nome)),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('label', { class: 'f' }, 'Contrato (topo das novas atas)', contrato)),
    h('div', { class: 'row end', style: 'margin-top:14px' },
      D.papelOrg === 'admin' ? h('button', { class: 'btn danger', onclick: async () => {
        if (!confirm((P.arquivado ? 'Desarquivar' : 'Arquivar') + ' o projeto “' + P.nome + '”? As atas continuam guardadas.')) return;
        const { error } = await sb.from('ata_projetos').update({ arquivado: !P.arquivado }).eq('id', P.id); if (error) alert(error.message); else { cacheProj = null; location.hash = '#/'; }
      } }, P.arquivado ? 'Desarquivar' : 'Arquivar projeto') : null,
      h('button', { class: 'btn pri', onclick: async () => {
        const { error } = await sb.from('ata_projetos').update({ codigo: codigo.value.trim(), nome: nome.value.trim(), contrato: contrato.value.trim() || null }).eq('id', P.id);
        if (error) alert(error.message); else { cacheProj = null; say('Projeto salvo'); rota(); }
      } }, 'Salvar'))));
  if (D.papelOrg === 'admin') { const pan = h('section', { class: 'panel' }); app.append(pan); blocoPessoas(pan, { projeto: P, admin: true }).catch(e => pan.append(erro(e))); }
  app.append(h('button', { class: 'btn', onclick: () => importar(D) }, 'Importar ata do painel antigo (.json)'));
}

/* ================= EMPRESA ================= */
async function telaOrg(id, aba){
  const orgs = await carregarOrgs();
  const o = orgs.find(x => x.id === id);
  if (!o || !o.papel) { app.innerHTML = ''; app.append(msg('err', 'Empresa não encontrada ou sem acesso.')); return; }
  const admin = o.papel === 'admin';
  const { data: projs } = await sb.from('ata_projetos').select('id,codigo,nome,arquivado').eq('org_id', o.id).order('codigo');
  menu([
    { t: 'Projetos', ic: 'atas', on: aba === 'projetos', href: '#/org/' + id + '/projetos' },
    { t: 'Equipe', ic: 'pessoas', on: aba === 'pessoas', href: '#/org/' + id + '/pessoas' },
    ...(admin ? [{ t: 'Timbrado e dados', ic: 'config', on: aba === 'config', href: '#/org/' + id + '/config' }] : []),
    '-', { t: 'Todos os projetos', ic: 'casa', href: '#/' }
  ], o.nome);
  ferramentas([]); topo([]);
  app.innerHTML = '';
  app.append(h('h2', {}, o.nome), h('p', { class: 'sub' }, 'Seu papel: ' + PAPEIS[o.papel]));
  if (aba === 'pessoas') { const pan = h('section', { class: 'panel' }); app.append(pan); await blocoPessoas(pan, { org: o, admin }); return; }
  if (aba === 'config' && admin) { await orgConfig(o); return; }
  const pan = h('section', { class: 'panel' }, h('div', { class: 'row' }, h('h3', { style: 'margin:0' }, 'Projetos'), h('div', { class: 'spacer' }),
    (admin || o.papel === 'editor') ? h('button', { class: 'btn pri', onclick: () => novoProjeto(o) }, '+ Novo projeto') : null));
  if (!projs || !projs.length) pan.append(h('p', { class: 'empty' }, 'Nenhum projeto.'));
  else pan.append(h('table', { class: 'list' }, h('tbody', {}, projs.map(p => h('tr', { class: 'click', onclick: () => { location.hash = '#/p/' + p.id; } }, h('td', {}, h('b', {}, p.codigo)), h('td', {}, p.nome), h('td', {}, p.arquivado ? h('span', { class: 'tag' }, 'Arquivado') : ''))))));
  app.append(pan);
}

async function orgConfig(o){
  const nome = h('input', { class: 'in', value: o.nome }), sigla = h('input', { class: 'in', value: o.sigla || '', placeholder: 'Ex.: PTG' });
  app.append(h('section', { class: 'panel' }, h('h3', {}, 'Dados da empresa'), h('div', { class: 'row' }, h('label', { class: 'f' }, 'Nome (aparece na emissão das atas)', nome), h('label', { class: 'f' }, 'Sigla', sigla)),
    h('div', { class: 'row end', style: 'margin-top:12px' }, h('button', { class: 'btn pri', onclick: async () => {
      const { error } = await sb.from('ata_orgs').update({ nome: nome.value.trim(), sigla: sigla.value.trim() || null }).eq('id', o.id);
      if (error) alert(error.message); else { say('Salvo'); rota(); }
    } }, 'Salvar'))));
  const tp = h('section', { class: 'panel' }, h('h3', {}, 'Papel timbrado'),
    h('p', { class: 'sub' }, 'Imagem de página A4 inteira (JPG ou PNG, em pé, de preferência 1654 × 2339 px). Vira o fundo de todas as páginas do PDF das atas desta empresa.'));
  const url = await AT2B.timbradoDataURL(o);
  tp.append(url ? h('img', { class: 'timbre', src: url, alt: 'Timbrado atual' }) : h('p', { class: 'none' }, 'Nenhum timbrado. As atas saem em folha branca.'));
  const file = h('input', { type: 'file', accept: 'image/jpeg,image/png', hidden: true });
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    if (f.size > 3 * 1024 * 1024) { alert('Imagem muito grande (máximo 3 MB).'); return; }
    const path = o.id + '/timbrado-' + Date.now() + (f.type === 'image/png' ? '.png' : '.jpg');
    const { error } = await sb.storage.from('ata-timbrados').upload(path, f, { contentType: f.type, upsert: true });
    if (error) { alert('Falha no envio: ' + error.message); return; }
    const old = o.timbrado_path;
    await sb.from('ata_orgs').update({ timbrado_path: path }).eq('id', o.id);
    if (old) await sb.storage.from('ata-timbrados').remove([old]);
    say('Timbrado atualizado'); rota();
  };
  tp.append(file, h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn pri', onclick: () => file.click() }, url ? 'Trocar imagem' : 'Enviar imagem'),
    url ? h('button', { class: 'btn danger', onclick: async () => {
      if (!confirm('Remover o timbrado?')) return;
      await sb.storage.from('ata-timbrados').remove([o.timbrado_path]); await sb.from('ata_orgs').update({ timbrado_path: null }).eq('id', o.id); rota();
    } }, 'Remover') : null));
  app.append(tp);
}

/* ---------- equipe da empresa ou convidados do projeto ---------- */
async function blocoPessoas(pan, { org, projeto, admin }){
  const isProj = !!projeto;
  const tabela = isProj ? 'ata_projeto_membros' : 'ata_org_membros', chave = isProj ? 'projeto_id' : 'org_id', alvo = isProj ? projeto.id : org.id;
  const papeis = isProj ? ['cliente', 'leitor', 'editor'] : ['admin', 'editor', 'leitor'];
  const { data: mem, error } = await sb.from(tabela).select('user_id,papel').eq(chave, alvo);
  if (error) throw error;
  const pf = await perfis(mem.map(m => m.user_id));
  let conv = [];
  if (admin) { const r = await sb.from('ata_convites').select('id,email,papel').eq(chave, alvo).is('aceito_em', null).order('created_at'); conv = r.data || []; }
  const de = () => blocoPessoas(pan, { org, projeto, admin });
  pan.innerHTML = '';
  pan.append(h('h3', {}, isProj ? 'Convidados externos' : 'Equipe da empresa'),
    h('p', { class: 'sub' }, isProj ? 'Pessoas de outras empresas que acessam só este projeto. Cliente vê o painel do cliente, com atas emitidas ou aprovadas, sem rascunhos nem anotações internas. Leitor vê tudo sem editar, e editor também altera as atas.' : 'Administradores gerenciam pessoas, projetos e timbrado; editores criam e editam atas; leitores consultam e imprimem.'));
  const tb = h('tbody');
  mem.sort((a, b) => ((pf[a.user_id] || {}).nome || '').localeCompare((pf[b.user_id] || {}).nome || ''));
  for (const m of mem) {
    const p = pf[m.user_id] || {}, eu = m.user_id === user.id;
    const sel = h('select', { class: 'in', style: 'width:auto', disabled: !admin || eu }, papeis.map(k => h('option', { value: k }, PAPEIS[k])));
    sel.value = m.papel;
    sel.onchange = async () => { const { error } = await sb.from(tabela).update({ papel: sel.value }).eq(chave, alvo).eq('user_id', m.user_id); if (error) alert(error.message); else say('Papel alterado'); };
    tb.append(h('tr', {}, h('td', {}, h('b', {}, p.nome || '—'), eu ? ' (você)' : ''), h('td', {}, p.email || ''), h('td', {}, sel),
      h('td', {}, admin && !eu ? h('button', { class: 'btn sm danger', onclick: async () => { if (!confirm('Remover ' + (p.nome || p.email) + '?')) return; const { error } = await sb.from(tabela).delete().eq(chave, alvo).eq('user_id', m.user_id); if (error) alert(error.message); else de(); } }, 'Remover') : '')));
  }
  for (const c of conv) tb.append(h('tr', {}, h('td', { class: 'meta' }, 'Convite pendente'), h('td', {}, c.email), h('td', {}, PAPEIS[c.papel]),
    h('td', {}, h('button', { class: 'btn sm danger', onclick: async () => { await sb.from('ata_convites').delete().eq('id', c.id); de(); } }, 'Cancelar'))));
  pan.append(mem.length || conv.length ? h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['Nome', 'E-mail', 'Papel', ''].map(t => h('th', {}, t)))), tb) : h('p', { class: 'empty' }, 'Ninguém ainda.'));
  if (!admin) return;
  const email = h('input', { class: 'in', type: 'email', required: true, placeholder: 'email@empresa.com' });
  const papel = h('select', { class: 'in' }, papeis.map(k => h('option', { value: k }, PAPEIS[k]))); papel.value = isProj ? 'cliente' : 'editor';
  const out = h('div');
  const f = h('form', { style: 'margin-top:18px' }, h('h3', {}, 'Convidar'),
    h('div', { class: 'row', style: 'align-items:flex-end' }, h('label', { class: 'f' }, 'E-mail', email), h('label', { class: 'f', style: 'flex:0 0 170px' }, 'Papel', papel), h('button', { class: 'btn pri', type: 'submit' }, 'Convidar')), out);
  f.onsubmit = async (ev) => {
    ev.preventDefault(); out.innerHTML = '';
    const e = email.value.trim().toLowerCase();
    const { error } = await sb.from('ata_convites').insert({ email: e, papel: papel.value, [chave]: alvo });
    if (error) { out.append(erro(error)); return; }
    const texto = 'Você foi convidado(a) para o Sistema de Gestão de Atas' + (isProj ? ', projeto ' + projeto.nome : ', ' + org.nome) + '. Acesse ' + SITE + ' , clique em "Primeiro acesso" e cadastre sua senha com o e-mail ' + e + '.';
    await de();
    pan.append(h('div', {}, msg('ok', 'Convite registrado. O sistema não envia e-mail: mande esta mensagem para a pessoa.'), h('textarea', { class: 'in', rows: 3, readonly: true }, texto),
      h('button', { class: 'btn sm', type: 'button', style: 'margin-top:8px', onclick: () => navigator.clipboard.writeText(texto).then(() => say('Mensagem copiada')) }, 'Copiar mensagem')));
  };
  pan.append(f);
}

iniciar();
})();
