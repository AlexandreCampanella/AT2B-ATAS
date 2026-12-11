/* at2batas · login, empresas, projetos, atas e pessoas */
(function(){
'use strict';
const sb = AT2B.sb;
const $ = (s) => document.querySelector(s);
const main = $('#main');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const br = (s) => { if (!s) return ''; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? m[3] + '/' + m[2] + '/' + m[1] : s; };
const quando = (s) => s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
const PAPEIS = { admin: 'Administrador', editor: 'Editor', leitor: 'Leitor' };
const STATUS = { rascunho: 'Rascunho', emitida: 'Emitida', aprovada: 'Aprovada' };
const SITE = location.origin + location.pathname.replace(/[^/]*$/, '');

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
function toast(t){ const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('show'), 2400); }
function msg(kind, t){ return h('div', { class: 'msg ' + kind }, t); }
function erro(e){ console.error(e); return msg('err', 'Erro: ' + (e && e.message || e)); }
function crumbs(...parts){
  const c = $('#crumbs'); c.innerHTML = '';
  parts.forEach((p, i) => { if (i) c.append(' › '); c.append(p.href ? h('a', { href: p.href }, p.t) : p.t); });
}

/* ================= AUTENTICAÇÃO ================= */
let user = null;

function telaLogin(modo, aviso){
  $('#top').hidden = true;
  main.innerHTML = '';
  const box = h('div', { class: 'auth' });
  const p = h('div', { class: 'panel' });
  box.append(p);
  p.append(h('span', { class: 'logo' }, 'at2b', h('span', {}, 'atas')));
  const titulos = { entrar: 'Entre para acessar as atas', criar: 'Crie sua conta', link: 'Receba um link de acesso por e-mail', senha: 'Recuperar senha', nova: 'Defina sua nova senha' };
  p.append(h('p', { class: 'sub' }, titulos[modo]));
  if (aviso) p.append(aviso);
  const out = h('div');
  const email = h('input', { class: 'in', type: 'email', placeholder: 'seu@email.com', required: true, autocomplete: 'email' });
  const senha = h('input', { class: 'in', type: 'password', placeholder: 'Senha (mínimo 8 caracteres)', minlength: 8, required: true, autocomplete: modo === 'entrar' ? 'current-password' : 'new-password' });
  const nome = h('input', { class: 'in', type: 'text', placeholder: 'Seu nome completo', required: true, autocomplete: 'name' });
  const btn = h('button', { class: 'btn pri', type: 'submit' }, { entrar: 'Entrar', criar: 'Criar conta', link: 'Enviar link', senha: 'Enviar e-mail de recuperação', nova: 'Salvar nova senha' }[modo]);
  const f = h('form', {});
  if (modo === 'criar') f.append(h('label', { class: 'f' }, 'Nome', nome));
  if (modo !== 'nova') f.append(h('label', { class: 'f' }, 'E-mail', email));
  if (modo === 'entrar' || modo === 'criar' || modo === 'nova') f.append(h('label', { class: 'f' }, 'Senha', senha));
  f.append(btn, out);
  f.onsubmit = async (ev) => {
    ev.preventDefault(); btn.disabled = true; out.innerHTML = '';
    try {
      const redirectTo = SITE + 'index.html';
      if (modo === 'entrar') {
        const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: senha.value });
        if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message);
      } else if (modo === 'criar') {
        const { data, error } = await sb.auth.signUp({ email: email.value.trim(), password: senha.value, options: { data: { nome: nome.value.trim() }, emailRedirectTo: redirectTo } });
        if (error) throw error;
        localStorage.setItem('at2batas.nome', nome.value.trim());
        if (!data.session) out.append(msg('ok', 'Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.'));
      } else if (modo === 'link') {
        const { error } = await sb.auth.signInWithOtp({ email: email.value.trim(), options: { emailRedirectTo: redirectTo, shouldCreateUser: true } });
        if (error) throw error;
        out.append(msg('ok', 'Pronto. Abra o link que enviamos para ' + email.value.trim() + '.'));
      } else if (modo === 'senha') {
        const { error } = await sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo });
        if (error) throw error;
        out.append(msg('ok', 'Se o e-mail tiver conta, chegará um link para criar nova senha.'));
      } else if (modo === 'nova') {
        const { error } = await sb.auth.updateUser({ password: senha.value });
        if (error) throw error;
        toast('Senha alterada'); location.hash = '#/'; iniciar();
      }
    } catch (e) { out.append(erro(e)); }
    btn.disabled = false;
  };
  p.append(f);
  const L = (m, t) => h('a', { href: '#', onclick: (ev) => { ev.preventDefault(); telaLogin(m); } }, t);
  const links = h('div', { class: 'links' });
  if (modo === 'entrar') links.append(L('criar', 'Criar conta'), L('link', 'Entrar sem senha'), L('senha', 'Esqueci a senha'));
  else if (modo !== 'nova') links.append(L('entrar', '← Voltar para entrar'));
  p.append(links);
  main.append(box);
}

$('#btnSair').onclick = async () => { await sb.auth.signOut(); location.hash = ''; telaLogin('entrar'); };

let recuperandoSenha = /type=recovery/.test(location.hash);
sb.auth.onAuthStateChange((ev) => {
  if (ev === 'PASSWORD_RECOVERY') { recuperandoSenha = true; telaLogin('nova'); }
});

async function iniciar(){
  const s = await AT2B.sessao();
  if (!s) { telaLogin('entrar'); return; }
  if (recuperandoSenha) { telaLogin('nova'); return; }
  user = s.user;
  const nome = localStorage.getItem('at2batas.nome') || (user.user_metadata && user.user_metadata.nome) || '';
  const { data: aceitos, error } = await sb.rpc('ata_entrar', { p_nome: nome });
  if (error) { main.innerHTML = ''; main.append(erro(error)); return; }
  if (aceitos > 0) toast(aceitos === 1 ? 'Você recebeu acesso a uma nova empresa/projeto' : 'Você recebeu ' + aceitos + ' novos acessos');
  localStorage.removeItem('at2batas.nome');
  $('#top').hidden = false;
  $('#who').textContent = user.email;
  const volta = new URLSearchParams(location.search).get('volta');
  if (volta && /^ata\.html\?id=[\w-]+$/.test(volta)) { location.replace(volta); return; }
  rota();
}
window.addEventListener('hashchange', () => { if (user) rota(); });

/* ================= DADOS ================= */
async function carregarOrgs(){
  const { data, error } = await sb.from('ata_orgs').select('id,nome,sigla,timbrado_path,created_at').order('nome');
  if (error) throw error;
  const { data: mem } = await sb.from('ata_org_membros').select('org_id,papel').eq('user_id', user.id);
  const papel = Object.fromEntries((mem || []).map(m => [m.org_id, m.papel]));
  return data.map(o => ({ ...o, papel: papel[o.id] || null }));
}
async function perfis(ids){
  if (!ids.length) return {};
  const { data } = await sb.from('ata_perfis').select('user_id,email,nome').in('user_id', ids);
  return Object.fromEntries((data || []).map(p => [p.user_id, p]));
}

/* ================= ROTAS ================= */
async function rota(){
  const p = (location.hash.replace(/^#\/?/, '') || '').split('/');
  main.innerHTML = '<p class="empty">Carregando…</p>';
  try {
    if (p[0] === 'org' && p[1]) await telaOrg(p[1], p[2] || 'projetos');
    else if (p[0] === 'projeto' && p[1]) await telaProjeto(p[1]);
    else await telaInicio();
  } catch (e) { main.innerHTML = ''; main.append(erro(e)); }
  window.scrollTo(0, 0);
}

/* ---------- início: empresas e projetos ---------- */
async function telaInicio(){
  crumbs({ t: 'Empresas e projetos' });
  const orgs = await carregarOrgs();
  const { data: projs, error } = await sb.from('ata_projetos').select('id,org_id,codigo,nome,arquivado').order('codigo');
  if (error) throw error;
  main.innerHTML = '';
  main.append(h('div', { class: 'row' }, h('div', {}, h('h1', {}, 'Suas atas'), h('p', { class: 'sub' }, 'Escolha um projeto para ver ou criar atas.')), h('div', { class: 'spacer' }),
    h('button', { class: 'btn', onclick: novaOrg }, '+ Nova empresa')));
  if (!orgs.length) {
    main.append(h('div', { class: 'panel' }, h('h2', {}, 'Bem-vindo ao at2batas'),
      h('p', {}, 'Você ainda não participa de nenhuma empresa. Se alguém te convidou, peça para conferir se o convite foi feito para ' + user.email + '. Ou crie a sua empresa para começar.'),
      h('button', { class: 'btn pri', onclick: novaOrg }, 'Criar empresa')));
    return;
  }
  for (const o of orgs) {
    const ps = projs.filter(p => p.org_id === o.id && !p.arquivado);
    const pan = h('section', { class: 'panel' });
    pan.append(h('div', { class: 'row' }, h('h2', { style: 'margin:0' }, o.nome), o.papel ? h('span', { class: 'tag' }, PAPEIS[o.papel]) : h('span', { class: 'tag' }, 'Convidado'),
      h('div', { class: 'spacer' }), o.papel ? h('a', { class: 'btn sm', href: '#/org/' + o.id }, o.papel === 'admin' ? 'Gerenciar empresa' : 'Abrir') : null));
    const g = h('div', { class: 'grid', style: 'margin-top:14px' });
    ps.forEach(p => g.append(h('a', { class: 'card', href: '#/projeto/' + p.id }, h('small', {}, p.codigo), h('b', {}, p.nome))));
    if (!ps.length) g.append(h('p', { class: 'empty', style: 'text-align:left' }, (o.papel === 'admin' || o.papel === 'editor') ? 'Nenhum projeto ainda.' : 'Nenhum projeto visível.'));
    if (o.papel === 'admin' || o.papel === 'editor') g.append(h('button', { class: 'card', style: 'border-style:dashed;text-align:left;background:transparent', onclick: () => novoProjeto(o) }, h('b', {}, '+ Novo projeto'), h('small', {}, 'Contrato, obra ou cliente')));
    pan.append(g);
    main.append(pan);
  }
}

async function novaOrg(){
  const nome = prompt('Nome da empresa (aparece na emissão das atas):');
  if (!nome || !nome.trim()) return;
  const { data, error } = await sb.from('ata_orgs').insert({ nome: nome.trim() }).select('id').single();
  if (error) { alert('Não foi possível criar: ' + error.message); return; }
  toast('Empresa criada'); location.hash = '#/org/' + data.id + '/config';
}

function novoProjeto(org){
  main.innerHTML = '';
  crumbs({ t: 'Empresas e projetos', href: '#/' }, { t: org.nome }, { t: 'Novo projeto' });
  const codigo = h('input', { class: 'in', placeholder: 'Ex.: PTG-CAT-EAP1', required: true });
  const nome = h('input', { class: 'in', placeholder: 'Ex.: Museu Catavento · Revitalização e Expansão', required: true });
  const contrato = h('input', { class: 'in', placeholder: 'Ex.: Contrato Edital de Concorrência nº 02/2026 · ...' });
  const out = h('div');
  const f = h('form', { class: 'panel' }, h('h2', {}, 'Novo projeto em ' + org.nome),
    h('div', { class: 'row' }, h('label', { class: 'f' }, 'Código (base da numeração das atas)', codigo), h('label', { class: 'f' }, 'Nome', nome)),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('label', { class: 'f' }, 'Contrato (aparece no topo da ata)', contrato)),
    h('p', { class: 'sub', style: 'margin-top:10px' }, 'As atas serão numeradas como CÓDIGO-AT-001, CÓDIGO-AT-002…'),
    out, h('div', { class: 'row end' }, h('a', { class: 'btn ghost', href: '#/' }, 'Cancelar'), h('button', { class: 'btn pri', type: 'submit' }, 'Criar projeto')));
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const { data, error } = await sb.from('ata_projetos').insert({ org_id: org.id, codigo: codigo.value.trim(), nome: nome.value.trim(), contrato: contrato.value.trim() || null }).select('id').single();
    if (error) { out.innerHTML = ''; out.append(erro(error)); return; }
    location.hash = '#/projeto/' + data.id;
  };
  main.append(f);
  codigo.focus();
}

/* ---------- projeto: lista de atas ---------- */
async function telaProjeto(id){
  const { data: p, error } = await sb.from('ata_projetos').select('*, org:ata_orgs(id,nome)').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!p) { main.innerHTML = ''; main.append(msg('err', 'Projeto não encontrado ou sem acesso.')); return; }
  const { data: papel } = await sb.rpc('ata_papel_projeto', { p_projeto: id });
  const { data: papelOrg } = await sb.rpc('ata_papel_org', { p_org: p.org_id });
  const { data: atas, error: e2 } = await sb.from('ata_atas').select('id,numero,titulo,data,status,updated_at,updated_by').eq('projeto_id', id).order('numero', { ascending: false });
  if (e2) throw e2;
  const pf = await perfis([...new Set(atas.map(a => a.updated_by).filter(Boolean))]);
  const pode = papel === 'admin' || papel === 'editor';

  crumbs({ t: 'Empresas e projetos', href: '#/' }, papelOrg ? { t: p.org.nome, href: '#/org/' + p.org_id } : { t: p.org.nome }, { t: p.codigo });
  main.innerHTML = '';
  main.append(h('div', { class: 'row' }, h('div', {}, h('h1', {}, p.nome), h('p', { class: 'sub' }, p.codigo + (p.contrato ? ' · ' + p.contrato : ''))), h('div', { class: 'spacer' }),
    pode ? h('button', { class: 'btn pri', onclick: async (ev) => {
      ev.target.disabled = true;
      try { const nid = await AT2B.criarAta(p, p.org, null); location.href = 'ata.html?id=' + nid; }
      catch (e) { alert('Não foi possível criar: ' + e.message); ev.target.disabled = false; }
    } }, '+ Nova ata') : h('span', { class: 'tag' }, 'Somente leitura')));

  const pan = h('section', { class: 'panel' });
  if (!atas.length) pan.append(h('p', { class: 'empty' }, pode ? 'Nenhuma ata ainda. Clique em “Nova ata” para começar.' : 'Nenhuma ata ainda.'));
  else {
    const t = h('table', { class: 'list' }, h('thead', {}, h('tr', {}, h('th', {}, 'Número'), h('th', {}, 'Assunto'), h('th', {}, 'Data'), h('th', {}, 'Situação'), h('th', {}, 'Última alteração'))));
    const tb = h('tbody');
    atas.forEach(a => {
      const quem = a.updated_by && pf[a.updated_by] ? (pf[a.updated_by].nome || pf[a.updated_by].email) : '';
      tb.append(h('tr', { class: 'click', onclick: () => { location.href = 'ata.html?id=' + a.id; } },
        h('td', {}, h('b', {}, a.numero)), h('td', {}, a.titulo || '—'), h('td', {}, br(a.data)),
        h('td', {}, h('span', { class: 'tag ' + a.status }, STATUS[a.status])),
        h('td', { style: 'color:var(--muted);font-size:13px' }, quando(a.updated_at) + (quem ? ' · ' + quem : ''))));
    });
    t.append(tb); pan.append(t);
  }
  main.append(pan);

  if (papelOrg === 'admin') {
    const conv = h('section', { class: 'panel' });
    main.append(conv);
    await blocoPessoas(conv, { projeto: p });
    const ed = h('section', { class: 'panel' }, h('h2', {}, 'Dados do projeto'));
    const codigo = h('input', { class: 'in', value: p.codigo }), nome = h('input', { class: 'in', value: p.nome }), contrato = h('input', { class: 'in', value: p.contrato || '' });
    ed.append(h('div', { class: 'row' }, h('label', { class: 'f' }, 'Código', codigo), h('label', { class: 'f' }, 'Nome', nome)),
      h('div', { class: 'row', style: 'margin-top:10px' }, h('label', { class: 'f' }, 'Contrato', contrato)),
      h('div', { class: 'row end', style: 'margin-top:12px' },
        h('button', { class: 'btn danger', onclick: async () => {
          if (!confirm('Arquivar o projeto “' + p.nome + '”? Ele some da lista inicial, mas as atas continuam guardadas.')) return;
          await sb.from('ata_projetos').update({ arquivado: !p.arquivado }).eq('id', p.id); location.hash = '#/';
        } }, p.arquivado ? 'Desarquivar' : 'Arquivar projeto'),
        h('button', { class: 'btn pri', onclick: async () => {
          const { error } = await sb.from('ata_projetos').update({ codigo: codigo.value.trim(), nome: nome.value.trim(), contrato: contrato.value.trim() || null }).eq('id', p.id);
          if (error) alert(error.message); else { toast('Projeto salvo'); rota(); }
        } }, 'Salvar')));
    main.append(ed);
  }
}

/* ---------- empresa ---------- */
async function telaOrg(id, aba){
  const orgs = await carregarOrgs();
  const o = orgs.find(x => x.id === id);
  if (!o || !o.papel) { main.innerHTML = ''; main.append(msg('err', 'Empresa não encontrada ou sem acesso.')); return; }
  const admin = o.papel === 'admin';
  crumbs({ t: 'Empresas e projetos', href: '#/' }, { t: o.nome });
  main.innerHTML = '';
  main.append(h('h1', {}, o.nome), h('p', { class: 'sub' }, 'Seu papel: ' + PAPEIS[o.papel]));
  const abas = [['projetos', 'Projetos'], ['pessoas', 'Pessoas']]; if (admin) abas.push(['config', 'Timbrado e dados']);
  main.append(h('nav', { class: 'tabs' }, abas.map(([k, t]) => h('a', { href: '#/org/' + id + '/' + k, class: aba === k ? 'on' : '' }, t))));
  const pan = h('section', { class: 'panel' });
  main.append(pan);

  if (aba === 'pessoas') { await blocoPessoas(pan, { org: o, admin }); return; }

  if (aba === 'config' && admin) {
    const nome = h('input', { class: 'in', value: o.nome });
    const sigla = h('input', { class: 'in', value: o.sigla || '', placeholder: 'Ex.: PTG' });
    pan.append(h('h2', {}, 'Dados da empresa'), h('div', { class: 'row' }, h('label', { class: 'f' }, 'Nome (aparece na emissão das atas)', nome), h('label', { class: 'f' }, 'Sigla', sigla)),
      h('div', { class: 'row end', style: 'margin-top:12px' }, h('button', { class: 'btn pri', onclick: async () => {
        const { error } = await sb.from('ata_orgs').update({ nome: nome.value.trim(), sigla: sigla.value.trim() || null }).eq('id', o.id);
        if (error) alert(error.message); else toast('Salvo');
      } }, 'Salvar')));
    const tp = h('section', { class: 'panel' }, h('h2', {}, 'Papel timbrado'),
      h('p', { class: 'sub' }, 'Imagem de página A4 inteira (JPG ou PNG, em pé, de preferência 1654 × 2339 px) usada como fundo de todas as páginas do PDF das atas desta empresa.'));
    const prev = h('div');
    const url = await AT2B.timbradoDataURL(o);
    if (url) prev.append(h('img', { class: 'timbre', src: url, alt: 'Timbrado atual' })); else prev.append(h('p', { class: 'sub' }, 'Nenhum timbrado. As atas saem em folha branca.'));
    const file = h('input', { type: 'file', accept: 'image/jpeg,image/png', hidden: true });
    file.onchange = async () => {
      const f = file.files[0]; if (!f) return;
      if (f.size > 3 * 1024 * 1024) { alert('Imagem muito grande (máx. 3 MB).'); return; }
      const path = o.id + '/timbrado-' + Date.now() + (f.type === 'image/png' ? '.png' : '.jpg');
      const { error } = await sb.storage.from('ata-timbrados').upload(path, f, { contentType: f.type, upsert: true });
      if (error) { alert('Falha no envio: ' + error.message); return; }
      const old = o.timbrado_path;
      await sb.from('ata_orgs').update({ timbrado_path: path }).eq('id', o.id);
      if (old) await sb.storage.from('ata-timbrados').remove([old]);
      toast('Timbrado atualizado'); rota();
    };
    tp.append(prev, file, h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn pri', onclick: () => file.click() }, url ? 'Trocar imagem' : 'Enviar imagem'),
      url ? h('button', { class: 'btn danger', onclick: async () => {
        if (!confirm('Remover o timbrado?')) return;
        await sb.storage.from('ata-timbrados').remove([o.timbrado_path]);
        await sb.from('ata_orgs').update({ timbrado_path: null }).eq('id', o.id); rota();
      } }, 'Remover') : null));
    main.append(tp);
    return;
  }

  // projetos
  const { data: projs, error } = await sb.from('ata_projetos').select('id,codigo,nome,arquivado').eq('org_id', o.id).order('codigo');
  if (error) throw error;
  pan.append(h('div', { class: 'row' }, h('h2', { style: 'margin:0' }, 'Projetos'), h('div', { class: 'spacer' }),
    (admin || o.papel === 'editor') ? h('button', { class: 'btn pri', onclick: () => novoProjeto(o) }, '+ Novo projeto') : null));
  if (!projs.length) pan.append(h('p', { class: 'empty' }, 'Nenhum projeto.'));
  else {
    const tb = h('tbody');
    projs.forEach(p => tb.append(h('tr', { class: 'click', onclick: () => { location.hash = '#/projeto/' + p.id; } }, h('td', {}, h('b', {}, p.codigo)), h('td', {}, p.nome), h('td', {}, p.arquivado ? h('span', { class: 'tag' }, 'Arquivado') : ''))));
    pan.append(h('table', { class: 'list', style: 'margin-top:10px' }, h('thead', {}, h('tr', {}, h('th', {}, 'Código'), h('th', {}, 'Nome'), h('th', {}, ''))), tb));
  }
}

/* ---------- pessoas (empresa) ou convidados externos (projeto) ---------- */
async function blocoPessoas(pan, { org, projeto, admin }){
  const isProj = !!projeto;
  if (isProj) admin = true; // só chega aqui quem é admin da empresa do projeto
  const tabela = isProj ? 'ata_projeto_membros' : 'ata_org_membros';
  const chave = isProj ? 'projeto_id' : 'org_id';
  const alvo = isProj ? projeto.id : org.id;
  const papeis = isProj ? ['editor', 'leitor'] : ['admin', 'editor', 'leitor'];

  const { data: mem, error } = await sb.from(tabela).select('user_id,papel,created_at').eq(chave, alvo);
  if (error) throw error;
  const pf = await perfis(mem.map(m => m.user_id));
  let conv = [];
  if (admin) { const r = await sb.from('ata_convites').select('id,email,papel,created_at').eq(chave, alvo).is('aceito_em', null).order('created_at'); conv = r.data || []; }

  pan.innerHTML = '';
  pan.append(h('h2', {}, isProj ? 'Convidados externos deste projeto' : 'Pessoas da empresa'),
    h('p', { class: 'sub' }, isProj ? 'Pessoas de outras empresas (cliente, consultores) que veem ou editam só as atas deste projeto. A equipe da empresa já tem acesso.' :
      'Administradores gerenciam pessoas e o timbrado; editores criam e editam atas; leitores só consultam e imprimem.'));

  const tb = h('tbody');
  mem.sort((a, b) => ((pf[a.user_id] || {}).nome || '').localeCompare((pf[b.user_id] || {}).nome || ''));
  for (const m of mem) {
    const p = pf[m.user_id] || {};
    const eu = m.user_id === user.id;
    const sel = h('select', { class: 'in', style: 'width:auto', disabled: !admin || eu }, papeis.map(k => h('option', { value: k }, PAPEIS[k])));
    sel.value = m.papel;
    sel.onchange = async () => { const { error } = await sb.from(tabela).update({ papel: sel.value }).eq(chave, alvo).eq('user_id', m.user_id); if (error) alert(error.message); else toast('Papel alterado'); };
    tb.append(h('tr', {}, h('td', {}, h('b', {}, p.nome || '—'), eu ? ' (você)' : ''), h('td', {}, p.email || ''), h('td', {}, sel),
      h('td', {}, admin && !eu ? h('button', { class: 'btn sm danger', onclick: async () => {
        if (!confirm('Remover ' + (p.nome || p.email) + '?')) return;
        const { error } = await sb.from(tabela).delete().eq(chave, alvo).eq('user_id', m.user_id); if (error) alert(error.message); else blocoPessoas(pan, { org, projeto, admin });
      } }, 'Remover') : '')));
  }
  for (const c of conv) {
    tb.append(h('tr', {}, h('td', { style: 'color:var(--muted)' }, 'Convite pendente'), h('td', {}, c.email), h('td', {}, PAPEIS[c.papel]),
      h('td', {}, h('button', { class: 'btn sm danger', onclick: async () => { await sb.from('ata_convites').delete().eq('id', c.id); blocoPessoas(pan, { org, projeto, admin }); } }, 'Cancelar'))));
  }
  if (mem.length || conv.length) pan.append(h('table', { class: 'list' }, h('thead', {}, h('tr', {}, h('th', {}, 'Nome'), h('th', {}, 'E-mail'), h('th', {}, 'Papel'), h('th', {}, ''))), tb));
  else pan.append(h('p', { class: 'empty' }, 'Ninguém ainda.'));

  if (!admin) return;
  const email = h('input', { class: 'in', type: 'email', placeholder: 'email@empresa.com', required: true });
  const papel = h('select', { class: 'in' }, papeis.map(k => h('option', { value: k }, PAPEIS[k])));
  papel.value = isProj ? 'leitor' : 'editor';
  const out = h('div');
  const f = h('form', { style: 'margin-top:16px' }, h('h2', {}, 'Convidar'),
    h('div', { class: 'row', style: 'align-items:flex-end' }, h('label', { class: 'f' }, 'E-mail', email), h('label', { class: 'f', style: 'flex:0 0 160px' }, 'Papel', papel), h('button', { class: 'btn pri', type: 'submit' }, 'Convidar')), out);
  f.onsubmit = async (ev) => {
    ev.preventDefault(); out.innerHTML = '';
    const e = email.value.trim().toLowerCase();
    const { error } = await sb.from('ata_convites').insert({ email: e, papel: papel.value, [chave]: alvo });
    if (error) { out.append(erro(error)); return; }
    const link = SITE + 'index.html';
    const texto = 'Você foi convidado(a) para as atas de reunião' + (isProj ? ' do projeto ' + projeto.nome : ' da ' + org.nome) + ' no at2batas. Acesse ' + link + ' e entre ou crie sua conta com o e-mail ' + e + '.';
    const caixa = h('textarea', { class: 'in', rows: 3, readonly: true }, texto);
    out.append(msg('ok', 'Convite registrado. O acesso é liberado automaticamente quando ' + e + ' entrar no sistema com esse e-mail. Envie esta mensagem para a pessoa:'), caixa,
      h('button', { class: 'btn sm', type: 'button', onclick: () => { navigator.clipboard.writeText(texto).then(() => toast('Mensagem copiada')); } }, 'Copiar mensagem'));
    email.value = '';
    setTimeout(() => blocoPessoas(pan, { org, projeto, admin }).then(() => pan.append(out)), 50);
  };
  pan.append(f);
}

iniciar();
})();
