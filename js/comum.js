/* at2batas · funções compartilhadas entre o painel de atas e a lista */
(function(){
'use strict';
const C = window.AT2B_CONFIG || {};
const sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
window.sb = sb;

const uid = () => Math.random().toString(36).slice(2, 10);
const pad = (n, l) => String(n).padStart(l, '0');
const hoje = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); };

function novoItem(assunto, adicional){ return { id: uid(), assunto: assunto || '', adicional: !!adicional, registros: [{ id: uid(), t: '' }], encs: [] }; }

function notaPadrao(org){
  return 'Ata emitida pela ' + (org || 'organização') + ' em até 2 dias úteis após a reunião e aprovada na reunião seguinte. Decisões e ações valem a partir do registro.';
}

/* Ata em branco no mesmo formato JSON do painel original (v1). */
function ataVazia(o){
  o = o || {};
  return {
    v: 1,
    meta: {
      contrato: o.contrato || '', numero: o.numero || '', titulo: '',
      tipos: [], tipoOutra: '', etapas: [], data: hoje(), inicio: '', termino: '',
      presencial: true, localPres: '', online: false, localOnline: '',
      convocada: '', redigida: ''
    },
    participantes: [],
    itens: [novoItem('', false)],
    riscos: [], docs: [],
    prox: { quando: '', presencial: false, online: false, pauta: '' },
    emissao: { orgA: o.org || '', orgB: '', nomeA: '', nomeB: '', funcA: '', funcB: '', dataA: '', dataB: '', nota: notaPadrao(o.org) }
  };
}

/* Nova ata a partir de uma anterior: mantém contrato, participantes (presença zerada),
   quem convoca/redige, local e emissão; a pauta vem da "Pauta prevista" da anterior. */
function derivarAta(old, numero, org){
  const N = ataVazia({ contrato: old.meta.contrato, numero, org });
  N.meta.convocada = old.meta.convocada; N.meta.redigida = old.meta.redigida;
  N.meta.etapas = [...(old.meta.etapas || [])];
  N.meta.presencial = !!(old.prox && old.prox.presencial) || old.meta.presencial;
  N.meta.online = !!(old.prox && old.prox.online);
  N.meta.localPres = old.meta.localPres || ''; N.meta.localOnline = old.meta.localOnline || '';
  N.participantes = (old.participantes || []).map(p => ({ ...p, presente: false }));
  const pa = ((old.prox && old.prox.pauta) || '').split('\n').map(s => s.trim()).filter(Boolean);
  N.itens = pa.length ? pa.map(s => novoItem(s, false)) : [novoItem('', false)];
  N.emissao = { ...ataVazia({ org }).emissao, ...(old.emissao || {}), dataA: '', dataB: '' };
  return N;
}

/* Numeração D-xx / P-xx: cada ata pode começar de um número (meta.iniD, meta.iniP) para seguir a sequência do contrato. */
function inicioNumeracao(C){
  const M = (C && C.meta) || {};
  return { d: Math.max(1, parseInt(M.iniD, 10) || 1), p: Math.max(1, parseInt(M.iniP, 10) || 1) };
}
function proximaNumeracao(conteudos){
  const r = { d: 1, p: 1 };
  for (const C of conteudos) {
    const ini = inicioNumeracao(C), encs = ((C && C.itens) || []).flatMap(it => it.encs || []);
    const nD = encs.filter(e => e.tipo === 'D').length;
    r.d = Math.max(r.d, ini.d + nD); r.p = Math.max(r.p, ini.p + encs.length - nD);
  }
  return r;
}

function proximoNumero(codigo, numeros){
  let max = 0;
  for (const n of numeros || []) { const m = /(\d+)\s*$/.exec(n || ''); if (m) max = Math.max(max, +m[1]); }
  return (codigo ? codigo + '-AT-' : 'AT-') + pad(max + 1, 3);
}

/* Cria uma ata no projeto, baseada na mais recente (ou em branco). Retorna o id. */
async function criarAta(projeto, org, base){
  const { data: lista, error: e1 } = await sb.from('ata_atas').select('id,numero,data,conteudo,created_at').eq('projeto_id', projeto.id).order('data', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
  if (e1) throw e1;
  const numero = proximoNumero(projeto.codigo, (lista || []).map(a => a.numero));
  let conteudo;
  if (base) conteudo = derivarAta(base, numero, org.nome);
  else if (lista && lista.length && lista[0].conteudo && lista[0].conteudo.meta) conteudo = derivarAta(lista[0].conteudo, numero, org.nome);
  else conteudo = ataVazia({ contrato: projeto.contrato || '', numero, org: org.nome });
  if (!conteudo.meta.contrato) conteudo.meta.contrato = projeto.contrato || '';
  const seq = proximaNumeracao((lista || []).map(a => a.conteudo));
  conteudo.meta.iniD = String(seq.d); conteudo.meta.iniP = String(seq.p);
  const { data, error } = await sb.from('ata_atas').insert({ projeto_id: projeto.id, numero, titulo: '', data: conteudo.meta.data || null, conteudo }).select('id').single();
  if (error) throw error;
  return data.id;
}

/* Timbrado da empresa como data URL (para o fundo de página na impressão). */
async function timbradoDataURL(org){
  if (!org || !org.timbrado_path) return null;
  const { data, error } = await sb.storage.from('ata-timbrados').download(org.timbrado_path);
  if (error || !data) return null;
  return await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(data); });
}

async function sessao(){
  const { data: { session } } = await sb.auth.getSession();
  return session;
}

window.AT2B = { sb, uid, hoje, novoItem, notaPadrao, ataVazia, derivarAta, proximoNumero, inicioNumeracao, proximaNumeracao, criarAta, timbradoDataURL, sessao };
})();
