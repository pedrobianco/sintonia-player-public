/* Teclas do controle, ciclo de vida e início. */
(function () {
  'use strict';
  window.VERSAO = '1.3.0';
  var TECLAS = { 37: 'esquerda', 38: 'cima', 39: 'direita', 40: 'baixo', 13: 'ok', 10009: 'voltar', 415: 'tocar', 19: 'pausar', 10252: 'tocar-pausar', 413: 'parar', 412: 'retroceder', 417: 'avancar', 427: 'canal+', 428: 'canal-', 10190: 'canal-anterior', 457: 'info' };
  ['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop', 'MediaRewind', 'MediaFastForward', 'ChannelUp', 'ChannelDown', 'PreviousChannel', 'Info', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach(function (t) {
    try { tizen.tvinputdevice.registerKey(t); } catch (e) { /* controle sem essa tecla */ }
  });
  document.addEventListener('keydown', function (e) {
    var c = e.keyCode, a = document.activeElement, k = TECLAS[c] || (c >= 48 && c <= 57 ? String(c - 48) : null);
    if (a && a.tagName === 'INPUT') { /* teclado da TV aberto */
      if (c === 13 || c === 65376) { a.blur(); if (a.confirmar) a.confirmar(); else UI.mover('baixo'); }
      else if (c === 65385 || c === 10009) { a.blur(); e.preventDefault(); }
      else if (c === 38 || c === 40) { a.blur(); e.preventDefault(); UI.mover(k); }
      return;
    }
    if (!k) return;
    e.preventDefault();
    UI.tecla(k);
  });
  window.addEventListener('error', function (e) { Diario.anotar('defeito', (e.message || '?') + ' ' + String(e.filename || '').split('/').pop() + ':' + e.lineno); });
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason || {}; Diario.anotar('defeito', r.codigo || r.message || String(r)); });

  window.APARELHO = {};
  try { window.APARELHO.tizen = tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version'); } catch (e) { /* só diagnóstico */ }
  try { window.APARELHO.modelo = tizen.systeminfo.getCapability('http://tizen.org/system/model_name'); } catch (e) { /* só diagnóstico */ }

  window.reprodutor = criarReprodutor({
    player: Player, acervo: Acervo, diario: Diario, rede: Rede, reiniciar: Saude.reiniciar, aoLegenda: Legendas.receber,
    agora: function () { return Date.now(); }, depois: function (f, ms) { return setTimeout(f, ms); }, cancelar: clearTimeout.bind(window), cada: function (f, ms) { return setInterval(f, ms); }, pararCada: clearInterval.bind(window)
  });
  Rede.iniciar();
  Rede.ouvir(function (on) { if (on) window.reprodutor.redeVoltou(); else { window.reprodutor.redeCaiu(); UI.aviso('A TV está sem internet.'); } });
  Saude.iniciar();
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { window.reprodutor.ocultar(); Acervo.liberar(false); }
    else { Rede.conferir(); window.reprodutor.mostrar(); }
  });

  var volta = Saude.retomar(), nova = Acervo.receber(window.LISTA_INICIAL), ls = Acervo.listas(), id = Prefs.ler('listaAtual');
  if (nova) return UI.ir('carregando', { id: nova, forcar: true });
  if (!ls.length) return UI.ir('cadastro');
  if (!ls.some(function (l) { return l.id === id; })) id = ls[0].id;
  Acervo.abrir(id).then(function (tem) {
    if (!tem) return UI.ir('carregando', { id: id });
    if (volta) { Diario.anotar('recarga', 'voltando a ' + volta.item.nome); if (volta.item.secao !== 'canais') return UI.ir('video', { item: volta.item, pos: volta.pos, origem: 'inicio' }); }
    var c = volta ? volta.item : Prefs.ler('abrirTocando') && Acervo.guardados('recentes', 'canais')[0];
    if (c) return UI.ir('canais', { tocar: Acervo.canal(c.chave) || c });
    UI.ir('inicio');
  });
})();
