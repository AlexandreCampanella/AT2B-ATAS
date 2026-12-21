/* Tema claro ou escuro. Carregado no <head>, antes de a tela aparecer.
   Sem escolha da pessoa, segue o computador. A ata, no quadro, acompanha pelo evento storage. */
(function(){
  const CHAVE = 'at2batas.tema', sistema = matchMedia('(prefers-color-scheme: dark)');
  const atual = () => localStorage.getItem(CHAVE) || (sistema.matches ? 'escuro' : 'claro');
  const aplicar = () => { document.documentElement.dataset.tema = atual(); };
  window.TEMA = { atual, trocar(){ localStorage.setItem(CHAVE, atual() === 'escuro' ? 'claro' : 'escuro'); aplicar(); } };
  sistema.addEventListener('change', aplicar);
  window.addEventListener('storage', e => { if (e.key === CHAVE) aplicar(); });
  aplicar();
})();
