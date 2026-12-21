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
const quando = (s) => s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
const pad2 = (n) => String(n).padStart(2, '0');
const PAPEIS = { admin: 'Administrador', editor: 'Editor', leitor: 'Leitor', cliente: 'Cliente' };
const STATUS = { rascunho: 'Rascunho', emitida: 'Emitida', aprovada: 'Aprovada' };
const SITS = ['A fazer', 'Em andamento', 'Concluída', 'Cancelada'];
const FECHADA = (s) => s === 'Concluída' || s === 'Cancelada';
const SITE = location.origin + location.pathname.replace(/[^/]*$/, '');
const ICON = {
  temas: 'M3 4h6v6H3zM11 4h6v6h-6zM3 12h6v5H3zM11 12h6v5h-6z',
  acoes: 'M3 5l1.5 1.5L7 4M3 11l1.5 1.5L7 10M10 5.5h7M10 11.5h7M10 16.5h7',
  decisoes: 'M10 2.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 0 0 0-15M6.8 10.2l2.2 2.2l4.3-4.6',
  proxima: 'M3 5h14v12H3zM3 9h14M7 3v4M13 3v4',
  atas: 'M5 2.5h7l3.5 3.5v11.5H5zM8 9h5M8 12.5h5',
  pessoas: 'M7 9a3 3 0 1 0 0-6a3 3 0 0 0 0 6M2 17c0-3 2.2-5 5-5s5 2 5 5M14 9a2.5 2.5 0 1 0 0-5M15 12c2 .4 3 2.2 3 5',
  config: 'M10 7a3 3 0 1 0 0 6a3 3 0 0 0 0-6M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4',
  docs: 'M3 5h5l2 2h7v9H3z',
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
sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') { recuperando = true; telaLogin('nova'); } });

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
  t.append(h('button', { class: 'btn', onclick: () => window.print() }, 'Imprimir'));
  t.append(h('div', { class: 'row' }, h('span', { class: 'who' }, user.email), h('button', { class: 'btn ghost', onclick: async () => { await sb.auth.signOut(); location.hash = ''; telaLogin('entrar'); } }, 'Sair')));
}
function topo(nums, busca){
  const n = $('#nums'); n.innerHTML = '';
  (nums || []).forEach(x => n.append(h('button', { onclick: x.fn, title: x.title || '' }, h('b', {}, String(x.n)), h('span', {}, x.t))));
  const q = $('#q'); q.hidden = !busca;
  if (busca) { q.value = busca.valor || ''; q.oninput = () => { clearTimeout(q._t); q._t = setTimeout(() => busca.fn(q.value), 200); }; }
}

/* ================= ROTAS ================= */
window.addEventListener('hashchange', () => { if (user) rota(); });
const base = () => (cacheProj.previa ? '#/c/' : '#/p/') + cacheProj.id; // #/c/ = equipe vendo como cliente
const hrefTema = (T) => base() + '/temas/' + encodeURIComponent(T.key);
let cacheProj = null; // { id, dados } para não recarregar a cada clique dentro do projeto

async function rota(){
  const p = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  try {
    if ((p[0] === 'p' || p[0] === 'c') && p[1]) await telaProjeto(p[1], p[2], p[3], p[0] === 'c');
    else if (p[0] === 'org' && p[1]) { cacheProj = null; await telaOrg(p[1], p[2] || 'projetos'); }
    else { cacheProj = null; await telaInicio(); }
  } catch (e) { app.innerHTML = ''; app.append(erro(e)); }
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
    location.hash = '#/p/' + data.id + '/atas';
  };
  app.innerHTML = ''; app.append(f); codigo.focus();
}

/* ================= PROJETO ================= */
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
  let acomp = [];
  if (cliente) { const r = await sb.rpc('ata_situacoes', { p_projeto: id }); if (r.error) throw r.error; acomp = r.data || []; }
  else if (atas.length) { const r = await sb.from('ata_acompanhamento').select('ata_id,enc_id,situacao,nota,updated_at').in('ata_id', atas.map(a => a.id)); acomp = r.data || []; }
  return derivar({ p, papel, papelOrg, atas, acomp, cliente });
}

/* Monta temas, decisões e ações a partir do JSON de cada ata. */
const partes = (s) => String(s || '').split(';').map(t => t.trim()).filter(Boolean);
function derivar(D){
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
          const x = { ...comum, id: 'P-' + pad2(np++), resp: [...(e.resp || []), e.respOutro].filter(Boolean).join(' / '), prazo: e.prazo || '', prazoTxt: e.prazoTxt || '', etapa: e.etapa || '', sit: st.situacao || 'A fazer', nota: st.nota || '' };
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

const U = { q: '', f: { ata: '', resp: '', sit: 'abertas', tema: '' }, grp: 'tema', modo: 'lista' };

async function telaProjeto(id, view, arg, previa){
  if (!cacheProj || cacheProj.id !== id || cacheProj.previa !== previa) {
    app.innerHTML = '<p class="empty">Carregando projeto…</p>';
    const d = await carregarProjeto(id, previa);
    if (!d) { app.innerHTML = ''; app.append(msg('err', 'Projeto não encontrado ou sem acesso.')); return; }
    cacheProj = { id, d, previa }; U.q = '';
    Object.assign(U.f, { ata: '', resp: '', sit: 'abertas', tema: '' });
  }
  const D = cacheProj.d, P = D.p;
  if (D.cliente) { telaCliente(D, view || 'geral', arg); return; }
  view = view || 'temas';
  const abertas = D.ac.filter(x => !FECHADA(x.sit));
  const nAb = (T) => T.ac.filter(x => !FECHADA(x.sit)).length;
  if (view === 'temas' && !arg && D.temas.length) arg = D.temas[0].key;
  const on = (v) => !U.q && view === v;
  menu([
    { t: 'Temas', ic: 'temas', on: on('temas'), href: '#/p/' + id + '/temas', sub: view === 'temas' && !U.q ? D.temas.map(T => ({ t: T.nome, n: nAb(T), on: T.key === arg, href: '#/p/' + id + '/temas/' + encodeURIComponent(T.key) })) : null },
    { t: 'Ações', ic: 'acoes', n: abertas.length, on: on('acoes'), href: '#/p/' + id + '/acoes' },
    { t: 'Decisões', ic: 'decisoes', n: D.dec.length, on: on('decisoes'), href: '#/p/' + id + '/decisoes' },
    { t: 'Próxima reunião', ic: 'proxima', on: on('proxima'), href: '#/p/' + id + '/proxima' },
    { t: 'Atas', ic: 'atas', n: D.atas.length, on: on('atas'), href: '#/p/' + id + '/atas' },
    ...(D.papelOrg === 'admin' ? [{ t: 'Pessoas', ic: 'pessoas', on: on('pessoas'), href: '#/p/' + id + '/pessoas' }] : []),
    ...(D.pode ? [{ t: 'Dados do projeto', ic: 'config', on: on('config'), href: '#/p/' + id + '/config' }] : []),
    '-', { t: 'Todos os projetos', ic: 'casa', href: '#/' }
  ], P.nome);
  ferramentas(D.pode ? [h('button', { class: 'btn pri', onclick: (ev) => novaAta(D, ev.target) }, '+ Nova ata'), h('button', { class: 'btn', onclick: () => { location.hash = '#/c/' + id; } }, 'Ver como cliente')] : []);
  const irAc = (f) => () => { Object.assign(U.f, { ata: '', resp: '', sit: 'abertas', tema: '' }, f); location.hash = '#/p/' + id + '/acoes'; if (view === 'acoes') rota(); };
  topo([
    { n: abertas.length, t: 'ações em aberto', fn: irAc({}) },
    { n: abertas.filter(x => x.late).length, t: 'atrasadas', fn: irAc({ sit: 'atrasadas' }) },
    { n: abertas.filter(x => !x.prazo).length, t: 'sem prazo', fn: irAc({ sit: 'semprazo' }) },
    { n: abertas.filter(x => !x.resp).length, t: 'sem responsável', fn: irAc({ sit: 'semresp' }) }
  ], buscaProjeto(D));
  cabecalhoImpressao(D);

  app.innerHTML = '';
  if (U.q.trim()) { vBusca(D); return; }
  ({ temas: vTemas, acoes: vAcoes, decisoes: vDecisoes, proxima: vProxima, atas: vAtas, pessoas: vPessoas, config: vConfig }[view] || vTemas)(D, arg);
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

async function novaAta(D, btn){
  if (btn) btn.disabled = true;
  try { const nid = await AT2B.criarAta(D.p, D.p.org, null); location.href = 'ata.html?id=' + nid; }
  catch (e) { alert('Não foi possível criar a ata: ' + e.message); if (btn) btn.disabled = false; }
}
const abrirAta = (a) => { location.href = 'ata.html?id=' + a.id; };
const lnkAta = (a) => h('a', { href: cacheProj.d.cliente ? base() + '/reunioes/' + a.id : 'ata.html?id=' + a.id, class: 'link', title: a.numero }, brc(a.data) + ' ' + a.rot);
const lnkTemas = (x) => x.temas.map(T => h('button', { class: 'link', onclick: () => { location.hash = hrefTema(T); } }, T.nome));

function semAtas(D){
  app.append(h('h2', {}, D.p.nome), h('p', { class: 'sub' }, D.p.codigo + (D.p.contrato ? ' · ' + D.p.contrato : '')),
    h('div', { class: 'lei' }, h('b', {}, 'Nenhuma ata ainda. '), D.pode ? 'Use “+ Nova ata” no menu para registrar a primeira reunião, ou importe uma ata salva do painel antigo (.json) em Atas.' : 'Quando a primeira ata for registrada, os temas, decisões e ações aparecem aqui.'));
}

/* ================= VISÃO DO CLIENTE ================= */
function telaCliente(D, view, arg){
  const P = D.p, b = base(), abertas = D.ac.filter(x => !FECHADA(x.sit));
  const recentes = [...D.atas].reverse();
  if (view === 'temas' && !arg && D.temas.length) arg = D.temas[0].key;
  if (view === 'reunioes' && !arg && recentes.length) arg = recentes[0].id;
  const on = (v) => !U.q && view === v;
  menu([
    { t: 'Visão geral', ic: 'casa', on: on('geral'), href: b + '/geral' },
    { t: 'Reuniões', ic: 'atas', n: D.atas.length, on: on('reunioes'), href: b + '/reunioes', sub: on('reunioes') ? recentes.map(a => ({ t: brc(a.data) + ' · ' + a.rot, on: a.id === arg, href: b + '/reunioes/' + a.id })) : null },
    { t: 'Temas', ic: 'temas', n: D.temas.length, on: on('temas'), href: b + '/temas', sub: on('temas') ? D.temas.map(T => ({ t: T.nome, n: T.ac.filter(x => !FECHADA(x.sit)).length, on: T.key === arg, href: hrefTema(T) })) : null },
    { t: 'Decisões', ic: 'decisoes', n: D.dec.length, on: on('decisoes'), href: b + '/decisoes' },
    { t: 'Ações', ic: 'acoes', n: abertas.length, on: on('acoes'), href: b + '/acoes' },
    { t: 'Próxima reunião', ic: 'proxima', on: on('proxima'), href: b + '/proxima' },
    { t: 'Documentos e riscos', ic: 'docs', on: on('documentos'), href: b + '/documentos' },
    { t: 'Participantes', ic: 'pessoas', on: on('participantes'), href: b + '/participantes' },
    '-', { t: 'Todos os projetos', ic: 'casa', href: '#/' }
  ], P.nome);
  ferramentas([]);
  const irAc = (sit) => () => { Object.assign(U.f, { ata: '', resp: '', tema: '', sit }); location.hash = b + '/acoes'; if (view === 'acoes') rota(); };
  topo([
    { n: D.atas.length, t: D.atas.length === 1 ? 'reunião' : 'reuniões', fn: () => { location.hash = b + '/reunioes'; } },
    { n: D.dec.length, t: 'decisões', fn: () => { location.hash = b + '/decisoes'; } },
    { n: abertas.length, t: 'ações em aberto', fn: irAc('abertas') },
    { n: D.ac.filter(x => x.sit === 'Concluída').length, t: 'ações concluídas', fn: irAc('Concluída') }
  ], buscaProjeto(D));
  cabecalhoImpressao(D);
  app.innerHTML = '';
  if (cacheProj.previa) app.append(h('div', { class: 'lei previa' }, h('b', {}, 'Prévia: é isto que o cliente vê. '), 'Rascunhos e anotações internas não aparecem aqui. ', h('a', { href: '#/p/' + P.id }, 'Voltar ao painel da equipe')));
  if (U.q.trim()) { vBusca(D); return; }
  ({ geral: vGeral, reunioes: vReuniao, temas: vTemas, acoes: vAcoes, decisoes: vDecisoes, proxima: vProxima, documentos: vDocumentos, participantes: vParticipantes }[view] || vGeral)(D, arg);
  window.scrollTo(0, 0);
}

const conta = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
const localDe = (M) => [M.presencial ? 'Presencial' + (M.localPres ? ' · ' + M.localPres : '') : '', M.online ? 'Online' + (M.localOnline ? ' · ' + M.localOnline : '') : ''].filter(Boolean).join(' e ');
const horaDe = (M) => M.inicio ? M.inicio + (M.termino ? ' às ' + M.termino : '') : '';

function vGeral(D){
  const b = base();
  app.append(h('h2', {}, D.p.nome), h('p', { class: 'sub' }, D.p.contrato || D.p.codigo));
  if (!D.atas.length) { app.append(h('p', { class: 'empty' }, 'As informações aparecem aqui quando a primeira ata for emitida.')); return; }
  const ult = D.ultima, prox = (ult && ult.conteudo.prox) || {};
  const doCliente = D.ac.filter(x => !FECHADA(x.sit) && ehDoCliente(D, x));
  const cliente = nomeCliente(D);

  const linha = h('ol', { class: 'linha' });
  [...D.atas].reverse().forEach(a => {
    const C = a.conteudo || {}, M = C.meta || {};
    const nD = D.dec.filter(x => x.ata === a).length, nP = D.ac.filter(x => x.ata === a).length;
    linha.append(h('li', {}, h('a', { href: b + '/reunioes/' + a.id }, br(a.data) + ' · ' + (a.titulo || a.rot)),
      h('p', { class: 'meta' }, [a.rot, horaDe(M), localDe(M)].filter(Boolean).join(' · ')),
      h('p', {}, (C.itens || []).map(i => i.assunto).filter(Boolean).join('; ')),
      h('p', { class: 'meta' }, conta(nD, 'decisão', 'decisões') + ' e ' + conta(nP, 'ação', 'ações'))));
  });
  app.append(h('div', { class: 'geral' },
    h('section', {}, h('h3', { class: 'sec' }, 'Reuniões realizadas'), linha),
    h('section', {}, h('h3', { class: 'sec' }, 'Próxima reunião'),
      h('p', {}, h('b', {}, prox.quando || 'Data a definir')), prox.pauta ? h('p', { class: 'pre' }, prox.pauta) : null,
      h('p', { class: 'meta' }, 'Conforme a ' + ult.rot + ' de ' + br(ult.data) + '.'),
      cliente ? [h('h3', { class: 'sec' }, 'Ações que envolvem o ' + cliente + ' (' + doCliente.length + ')'),
        doCliente.length ? h('ul', { class: 'curta' }, doCliente.map(x => h('li', {}, h('b', { class: 'id' }, x.id), ' ', x.texto, h('span', { class: 'meta' }, ' ' + x.resp + ' · ' + (x.prazo ? br(x.prazo) : x.prazoTxt || 'sem prazo')))))
          : h('p', { class: 'none' }, 'Nenhuma ação em aberto.')] : null)));

  app.append(h('h3', { class: 'sec' }, 'Decisões mais recentes'));
  const ultDec = [...D.dec].reverse().slice(0, 5);
  if (!ultDec.length) app.append(h('p', { class: 'none' }, 'Nenhuma decisão registrada ainda.'));
  ultDec.forEach(x => app.append(linhaDec(x)));

  app.append(h('h3', { class: 'sec' }, 'Temas tratados'));
  app.append(h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['Tema', 'Reuniões', 'Decisões', 'Ações em aberto'].map(t => h('th', {}, t)))),
    h('tbody', {}, D.temas.map(T => h('tr', { class: 'click', onclick: () => { location.hash = hrefTema(T); } },
      h('td', {}, h('a', { href: hrefTema(T) }, T.nome)), h('td', {}, D.atas.filter(a => T.atas.has(a.id)).map(a => brc(a.data)).join(', ')),
      h('td', {}, String(T.dec.length)), h('td', {}, String(T.ac.filter(x => !FECHADA(x.sit)).length)))))));
}
const nomeCliente = (D) => { const a = [...D.atas].reverse().find(a => a.conteudo && a.conteudo.emissao && (a.conteudo.emissao.orgB || '').trim()); return a ? a.conteudo.emissao.orgB.trim() : ''; };
function ehDoCliente(D, x){
  const c = norm(nomeCliente(D)); if (!c) return false;
  const pessoas = (x.ata.conteudo.participantes || []).filter(p => norm(p.org) === c).map(p => norm(p.nome));
  return [...(x.enc.resp || []), ...String(x.enc.respOutro || '').split('/')].map(norm).some(r => r === c || pessoas.includes(r));
}

/* Uma reunião inteira: identificação, participantes, discussão, decisões, ações, documentos e próxima. */
function vReuniao(D, id){
  if (!D.atas.length) { semAtas(D); return; }
  const a = D.atas.find(x => x.id === id);
  if (!a) { app.append(msg('err', 'Reunião não encontrada ou ainda não emitida.')); return; }
  const C = a.conteudo || {}, M = C.meta || {}, prox = C.prox || {};
  app.append(h('div', { class: 'head' }, h('div', {}, h('h2', {}, br(a.data) + ' · ' + (a.titulo || 'Reunião')), h('p', { class: 'sub' }, a.numero + ' ', h('span', { class: 'st ' + a.status }, STATUS[a.status]))),
    h('div', { class: 'acts' }, h('a', { class: 'btn pri', href: 'ata.html?id=' + a.id + (cacheProj.previa ? '&previa=1' : '') }, 'Abrir ata para imprimir'))));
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
  app.append(h('h3', { class: 'sec' }, 'Decisões')); if (!ds.length) app.append(h('p', { class: 'none' }, 'Nenhuma decisão registrada.')); ds.forEach(x => app.append(linhaDec(x)));
  app.append(h('h3', { class: 'sec' }, 'Ações')); if (!as.length) app.append(h('p', { class: 'none' }, 'Nenhuma ação registrada.')); as.forEach(x => app.append(linhaAc(D, x)));
  const docs = (C.docs || []).filter(d => d.doc);
  if (docs.length) app.append(h('h3', { class: 'sec' }, 'Documentos'), h('ul', { class: 'reg' }, docs.map(d => h('li', {}, [d.doc, d.fluxo, br(d.data)].filter(Boolean).join(' · ')))));
  if (prox.quando || prox.pauta) app.append(h('h3', { class: 'sec' }, 'Próxima reunião prevista nesta ata'), h('p', {}, prox.quando), h('p', { class: 'pre' }, prox.pauta));
}

function vDocumentos(D){
  const junta = (campo, chave) => D.atas.flatMap(a => ((a.conteudo && a.conteudo[campo]) || []).filter(d => (d[chave] || '').trim()).map(d => ({ ...d, a })));
  const docs = junta('docs', 'doc'), riscos = junta('riscos', 'desc');
  const tabela = (cab, linhas) => h('table', { class: 'list' }, h('thead', {}, h('tr', {}, cab.map(t => h('th', {}, t)))), h('tbody', {}, linhas.map(l => h('tr', {}, l.map(c => h('td', {}, c))))));
  app.append(h('h2', {}, 'Documentos e riscos'), h('p', { class: 'sub' }, 'O que foi apresentado, recebido ou entregue nas reuniões, e os riscos registrados.'),
    h('h3', { class: 'sec' }, 'Documentos'), docs.length ? tabela(['Documento', 'De → Para', 'Data', 'Reunião'], docs.map(d => [d.doc, d.fluxo || '—', br(d.data) || '—', lnkAta(d.a)])) : h('p', { class: 'none' }, 'Nenhum documento registrado nas atas.'),
    h('h3', { class: 'sec' }, 'Riscos'), riscos.length ? tabela(['Nº', 'Risco', 'Ação / responsável', 'Reunião'], riscos.map(r => [r.num || '—', r.desc, r.acao || '—', lnkAta(r.a)])) : h('p', { class: 'none' }, 'Nenhum risco registrado nas atas.'));
}

function vParticipantes(D){
  const P = new Map();
  D.atas.forEach(a => ((a.conteudo && a.conteudo.participantes) || []).filter(p => (p.nome || '').trim()).forEach(p => {
    const k = norm(p.nome) + '|' + norm(p.org); if (!P.has(k)) P.set(k, { nome: p.nome, org: p.org || '', em: {} }); P.get(k).em[a.id] = !!p.presente; }));
  app.append(h('h2', {}, 'Participantes'), h('p', { class: 'sub' }, 'Quem participou de cada reunião.'));
  if (!P.size) { app.append(h('p', { class: 'empty' }, 'Nenhum participante registrado.')); return; }
  const L = [...P.values()].sort((x, y) => x.org.localeCompare(y.org) || x.nome.localeCompare(y.nome));
  app.append(h('div', { class: 'rola' }, h('table', { class: 'list' }, h('thead', {}, h('tr', {}, h('th', {}, 'Nome'), h('th', {}, 'Organização'), D.atas.map(a => h('th', {}, brc(a.data))))),
    h('tbody', {}, L.map(p => h('tr', {}, h('td', {}, p.nome), h('td', {}, p.org), D.atas.map(a => h('td', {}, p.em[a.id] ? 'Presente' : p.em[a.id] === false ? 'Ausente' : '—'))))))));
}

/* ---------- Temas ---------- */
function vTemas(D, key){
  if (!D.atas.length) { semAtas(D); return; }
  const T = D.temas.find(t => t.key === key) || D.temas[0];
  if (!T) { app.append(h('h2', {}, 'Temas'), h('p', { class: 'empty' }, 'As atas ainda não têm itens de pauta.')); return; }
  app.append(h('h2', {}, T.nome), h('p', { class: 'sub' }, 'Tratado em ' + T.atas.size + (T.atas.size === 1 ? ' reunião' : ' reuniões') + '.' + (D.pode ? ' Para juntar assuntos com nomes diferentes, use o campo “Tema” do item de pauta na ata.' : '')));
  const cols = h('div', { class: 'cols' });
  for (const a of D.atas) {
    const its = T.porAta.get(a.id); if (!its) continue;
    const col = h('div', {}, h('h3', {}, brc(a.data) + ' ', h('small', {}, a.rot)));
    for (const it of its) {
      if (its.length > 1 || norm(it.assunto) !== T.key) col.append(h('h4', {}, it.assunto || 'Sem assunto'));
      const regs = (it.registros || []).map(r => (r.t || '').trim()).filter(Boolean);
      if (regs.length) col.append(h('ul', {}, regs.map(t => h('li', {}, t))));
      else col.append(h('p', { class: 'none' }, 'Sem registro de discussão.'));
    }
    cols.append(col);
  }
  if (cols.children.length) app.append(cols);
  if (T.dec.length) { app.append(h('h3', { class: 'sec' }, 'Decisões')); T.dec.forEach(x => app.append(linhaDec(x))); }
  if (T.ac.length) { app.append(h('h3', { class: 'sec' }, 'Ações')); T.ac.forEach(x => app.append(linhaAc(D, x))); }
}

function linhaDec(x){
  return h('div', { class: 'dec' }, h('span', { class: 'id' }, x.id), h('div', {}, x.texto || '—', h('div', { class: 'chips' }, lnkTemas(x))),
    h('div', { class: 'meta' }, lnkAta(x.ata), x.por ? h('div', {}, 'Decidido por: ' + x.por) : null, x.impacto ? h('div', {}, 'Impacto: ' + x.impacto) : null));
}

async function salvarAcomp(x, campos){
  const row = { ata_id: x.ata.id, enc_id: x.enc.id, situacao: x.sit, nota: x.nota || null, ...campos };
  const { error } = await sb.from('ata_acompanhamento').upsert(row, { onConflict: 'ata_id,enc_id' });
  if (error) { alert('Não foi possível salvar: ' + error.message); return false; }
  Object.assign(x, { sit: row.situacao, nota: row.nota || '' }); x.late = !!x.prazo && x.prazo < AT2B.hoje() && !FECHADA(x.sit);
  say('Salvo'); return true;
}

function linhaAc(D, x){
  const sel = h('select', { class: 'in' }, SITS.map(s => h('option', { value: s }, s)));
  sel.value = x.sit;
  sel.onchange = async () => { if (await salvarAcomp(x, { situacao: sel.value })) rota(); else sel.value = x.sit; };
  const nota = h('input', { class: 'in', value: x.nota, placeholder: 'Anotação de acompanhamento' });
  nota.onchange = () => salvarAcomp(x, { nota: nota.value.trim() });
  return h('div', { class: 'ac' + (FECHADA(x.sit) ? ' done' : '') },
    h('span', { class: 'id' }, x.id),
    h('div', { class: 'd' }, h('div', { class: 'tx' }, x.texto || '—'), h('div', { class: 'chips' }, lnkAta(x.ata),
      lnkTemas(x), x.etapa ? h('span', { class: 'meta' }, 'Etapa ' + x.etapa) : null),
      D.pode ? nota : x.nota ? h('p', { class: 'meta' }, x.nota) : null),
    h('label', {}, 'Responsável', h('div', {}, x.resp || h('span', { class: 'tag' }, 'Sem responsável'))),
    h('label', {}, 'Prazo', h('div', {}, x.prazo ? (x.late ? h('span', { class: 'tag late' }, br(x.prazo) + ' · atrasada') : br(x.prazo)) : h('span', { class: 'tag' }, x.prazoTxt || 'Sem prazo'))),
    h('label', {}, 'Situação', D.pode ? sel : h('div', {}, h('span', { class: 'sit s' + SITS.indexOf(x.sit) }, x.sit))));
}

/* ---------- Ações ---------- */
function vAcoes(D){
  if (!D.atas.length) { semAtas(D); return; }
  const F = U.f;
  const resps = [...new Set(D.ac.flatMap(x => [...(x.enc.resp || []), x.enc.respOutro].filter(Boolean)))].sort();
  const mk = (lbl, key, opts) => { const s = h('select', { class: 'in' }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = F[key]; s.onchange = () => { F[key] = s.value; rota(); }; return h('label', {}, lbl, s); };
  const grp = h('select', { class: 'in' }, [['tema', 'Tema'], ['resp', 'Responsável'], ['ata', 'Reunião'], ['sit', 'Situação']].map(([v, t]) => h('option', { value: v }, t)));
  grp.value = U.grp; grp.onchange = () => { U.grp = grp.value; rota(); };
  const modo = h('button', { class: 'btn', onclick: () => { U.modo = U.modo === 'lista' ? 'quadro' : 'lista'; rota(); } }, U.modo === 'lista' ? 'Ver em quadro' : 'Ver em lista');
  app.append(h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Ações'), h('p', { class: 'sub' }, D.cliente ? 'Ações (P-xx) de todas as reuniões, com a situação atual.' : 'Ações (P-xx) de todas as atas do projeto. Situação e anotações ficam no acompanhamento e não alteram a ata emitida.')), h('div', { class: 'acts' }, modo)));
  app.append(h('div', { class: 'filt' },
    mk('Reunião', 'ata', [['', 'Todas'], ...D.atas.map(a => [a.id, brc(a.data) + ' ' + a.rot])]),
    mk('Responsável', 'resp', [['', 'Todos'], ...resps.map(r => [r, r])]),
    mk('Situação', 'sit', [['abertas', 'Em aberto'], ['', 'Todas'], ['atrasadas', 'Atrasadas'], ['semprazo', 'Sem prazo'], ['semresp', 'Sem responsável'], ...SITS.map(s => [s, s])]),
    mk('Tema', 'tema', [['', 'Todos'], ...D.temas.filter(t => t.ac.length).map(t => [t.key, t.nome])]),
    h('label', {}, 'Agrupar por', grp)));
  const L = D.ac.filter(x => (!F.ata || x.ata.id === F.ata) && (!F.tema || x.temas.some(T => T.key === F.tema))
    && (!F.resp || [...(x.enc.resp || []), x.enc.respOutro].includes(F.resp))
    && (F.sit === '' || (F.sit === 'abertas' && !FECHADA(x.sit)) || (F.sit === 'atrasadas' && x.late) || (F.sit === 'semprazo' && !x.prazo && !FECHADA(x.sit)) || (F.sit === 'semresp' && !x.resp && !FECHADA(x.sit)) || x.sit === F.sit));
  if (!L.length) { app.append(h('p', { class: 'empty' }, 'Nenhuma ação com esses filtros.')); return; }
  if (U.modo === 'quadro') {
    const board = h('div', { class: 'board' });
    for (const s of SITS.slice(0, 3)) {
      const col = h('div', { class: 'col' }, h('h3', {}, s + ' (' + L.filter(x => x.sit === s).length + ')'));
      if (D.pode) {
        col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('over'); });
        col.addEventListener('dragleave', () => col.classList.remove('over'));
        col.addEventListener('drop', async (e) => { e.preventDefault(); col.classList.remove('over'); const x = L[+e.dataTransfer.getData('text/plain')]; if (x && x.sit !== s && await salvarAcomp(x, { situacao: s })) rota(); });
      }
      L.forEach((x, i) => { if (x.sit !== s) return;
        col.append(h('div', { class: 'card', draggable: D.pode ? 'true' : null, ondragstart: (e) => e.dataTransfer.setData('text/plain', String(i)) },
          h('b', { class: 'id' }, x.id + ' '), x.texto, h('div', { class: 'meta' }, (x.resp || 'Sem responsável') + ' · ' + (x.prazo ? br(x.prazo) : 'sem prazo') + ' · ' + x.ata.rot), x.late ? h('span', { class: 'tag late' }, 'Atrasada') : null));
      });
      board.append(col);
    }
    app.append(board); return;
  }
  const chave = { tema: x => x.tema.nome, resp: x => x.resp || 'Sem responsável', ata: x => brc(x.ata.data) + ' ' + x.ata.rot, sit: x => x.sit }[U.grp];
  const grupos = new Map();
  L.forEach(x => { const g = chave(x); if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(x); });
  for (const [g, xs] of grupos) { app.append(h('h3', { class: 'grp' }, g + ' ', h('small', {}, '(' + xs.length + ')'))); xs.forEach(x => app.append(linhaAc(D, x))); }
}

/* ---------- Decisões ---------- */
function vDecisoes(D){
  if (!D.atas.length) { semAtas(D); return; }
  app.append(h('h2', {}, 'Decisões'), h('p', { class: 'sub' }, D.dec.length + ' decisões registradas nas atas do projeto, da mais recente para a mais antiga.'));
  if (!D.dec.length) { app.append(h('p', { class: 'empty' }, 'Nenhuma decisão registrada ainda.')); return; }
  for (const a of [...D.atas].reverse()) {
    const xs = D.dec.filter(x => x.ata === a); if (!xs.length) continue;
    app.append(h('h3', { class: 'grp' }, brc(a.data) + ' · ' + a.rot + ' ', h('small', {}, a.titulo || '')));
    xs.forEach(x => app.append(linhaDec(x)));
  }
}

/* ---------- Próxima reunião ---------- */
function vProxima(D){
  if (!D.atas.length) { semAtas(D); return; }
  const a = D.ultima, P = (a && a.conteudo.prox) || {};
  app.append(h('h2', {}, 'Próxima reunião'), h('p', { class: 'sub' }, a ? 'Conforme a ' + a.rot + ' de ' + br(a.data) + '.' : ''));
  const local = [P.presencial ? 'Presencial' : '', P.online ? 'Online' : ''].filter(Boolean).join(' e ');
  app.append(h('dl', {}, h('dt', {}, 'Data e horário'), h('dd', {}, P.quando || 'A definir'), h('dt', {}, 'Local / meio'), h('dd', {}, local || 'A definir')));
  const pauta = (P.pauta || '').split('\n').map(s => s.trim()).filter(Boolean);
  app.append(h('h3', { class: 'sec' }, 'Pauta prevista'));
  app.append(pauta.length ? h('ol', { class: 'it' }, pauta.map(s => h('li', {}, s))) : h('p', { class: 'none' }, 'Sem pauta prevista na última ata.'));
  const ab = D.ac.filter(x => !FECHADA(x.sit)).sort((x, y) => (x.prazo || '9999').localeCompare(y.prazo || '9999'));
  app.append(h('h3', { class: 'sec' }, 'Ações em aberto para acompanhar (' + ab.length + ')'));
  if (!ab.length) app.append(h('p', { class: 'none' }, 'Nenhuma ação em aberto.'));
  ab.forEach(x => app.append(linhaAc(D, x)));
  if (D.pode) app.append(h('div', { class: 'row', style: 'margin-top:20px' }, h('button', { class: 'btn pri', onclick: (ev) => novaAta(D, ev.target) }, 'Abrir a ata da próxima reunião'),
    h('span', { class: 'meta' }, 'A nova ata já vem com participantes e com a pauta prevista acima.')));
}

/* ---------- Atas ---------- */
async function vAtas(D){
  app.append(h('div', { class: 'head' }, h('div', {}, h('h2', {}, 'Atas'), h('p', { class: 'sub' }, D.p.codigo + (D.p.contrato ? ' · ' + D.p.contrato : ''))),
    D.pode ? h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: () => importar(D) }, 'Importar ata (.json)'), h('button', { class: 'btn pri', onclick: (ev) => novaAta(D, ev.target) }, '+ Nova ata')) : null));
  if (!D.atas.length) { app.append(h('p', { class: 'empty' }, D.pode ? 'Nenhuma ata ainda. Crie a primeira ou importe um arquivo .json exportado do painel antigo.' : 'Nenhuma ata ainda.')); return; }
  const pf = await perfis([...new Set(D.atas.map(a => a.updated_by).filter(Boolean))]);
  const tb = h('tbody');
  [...D.atas].reverse().forEach(a => {
    const quem = a.updated_by && pf[a.updated_by] ? (pf[a.updated_by].nome || pf[a.updated_by].email) : '';
    const nD = D.dec.filter(x => x.ata === a).length, nP = D.ac.filter(x => x.ata === a).length;
    tb.append(h('tr', { class: 'click', onclick: () => abrirAta(a) }, h('td', {}, h('b', {}, a.numero)), h('td', {}, a.titulo || '—'), h('td', {}, br(a.data)),
      h('td', {}, nD + ' D · ' + nP + ' P'), h('td', {}, h('span', { class: 'st ' + a.status }, STATUS[a.status])), h('td', { class: 'meta' }, quando(a.updated_at) + (quem ? ' · ' + quem : ''))));
  });
  app.append(h('table', { class: 'list' }, h('thead', {}, h('tr', {}, ['Número', 'Assunto', 'Data', 'Registros', 'Situação', 'Última alteração'].map(t => h('th', {}, t)))), tb));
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
      cacheProj = null; say('Ata ' + numero + ' importada'); location.href = 'ata.html?id=' + data.id;
    } catch (e) { alert('Não foi possível importar: ' + e.message); }
  };
  f.click();
}

/* ---------- Busca ---------- */
function vBusca(D){
  const q = norm(U.q), R = [];
  const hit = (s) => norm(s).includes(q);
  for (const T of D.temas) {
    if (hit(T.nome)) R.push({ t: 'Tema', txt: T.nome, go: hrefTema(T) });
    for (const [aid, its] of T.porAta) { const a = D.atas.find(x => x.id === aid);
      for (const it of its) for (const r of it.registros || []) if (hit(r.t)) R.push({ t: 'Discussão · ' + T.nome, txt: r.t, a, go: hrefTema(T) }); }
  }
  D.dec.forEach(x => { if (hit(x.texto) || hit(x.por)) R.push({ t: x.id + ' · Decisão', txt: x.texto, a: x.ata, go: hrefTema(x.tema) }); });
  D.ac.forEach(x => { if (hit(x.texto) || hit(x.resp) || hit(x.nota)) R.push({ t: x.id + ' · Ação · ' + x.sit, txt: x.texto, a: x.ata, go: hrefTema(x.tema) }); });
  const mark = (s) => { const i = norm(s).indexOf(q); if (i < 0) return esc(s); return esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>' + esc(s.slice(i + q.length)); };
  app.append(h('h2', {}, R.length + (R.length === 1 ? ' resultado' : ' resultados') + ' para “' + U.q.trim() + '”'));
  R.slice(0, 300).forEach(r => app.append(h('div', { class: 'dec', style: 'grid-template-columns:minmax(0,1fr) 200px' },
    h('div', {}, h('div', { class: 'meta' }, r.t), h('button', { class: 'link', style: 'font-size:16px;text-align:left', html: mark(r.txt), onclick: () => { U.q = ''; $('#q').value = ''; location.hash = r.go; rota(); } })),
    h('div', { class: 'meta' }, r.a ? lnkAta(r.a) : ''))));
}

/* ---------- Pessoas / Dados do projeto ---------- */
async function vPessoas(D){
  app.append(h('h2', {}, 'Pessoas do projeto'), h('p', { class: 'sub' }, 'A equipe da ' + D.p.org.nome + ' já tem acesso a todos os projetos dela. ', h('a', { href: '#/org/' + D.p.org_id + '/pessoas' }, 'Gerenciar equipe da empresa'), '.'));
  const pan = h('section', { class: 'panel' }); app.append(pan);
  await blocoPessoas(pan, { projeto: D.p, admin: true });
}
function vConfig(D){
  const P = D.p;
  const codigo = h('input', { class: 'in', value: P.codigo }), nome = h('input', { class: 'in', value: P.nome }), contrato = h('input', { class: 'in', value: P.contrato || '' });
  app.append(h('h2', {}, 'Dados do projeto'), h('section', { class: 'panel' },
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
