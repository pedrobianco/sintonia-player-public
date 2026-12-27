/* Única parte que fala com o AVPlay. Só executa; quem decide é o Reprodutor. */
var Player = (function () {
  'use strict';
  var geracao = 0, ev = {}, emSalto = false, proximo = null, rect = [0, 0, 1920, 1080], modo = 'LETTER_BOX';

  function av() { return webapis.avplay; }
  function estado() { try { return av().getState(); } catch (e) { return 'NONE'; } }
  function objeto() { return document.getElementById('avplayer'); }
  function protetor(ligado) {
    try {
      var s = webapis.appcommon.AppCommonScreenSaverState;
      webapis.appcommon.setScreenSaver(ligado ? s.SCREEN_SAVER_ON : s.SCREEN_SAVER_OFF);
    } catch (e) { /* sem efeito fora da TV */ }
  }
  function tentar(nome, f) { try { f(); return true; } catch (e) { Diario.anotar('player', nome + ': ' + (e.name || e)); return false; } }
  function posicionar() {
    var o = objeto();
    if (o) { o.style.left = rect[0] + 'px'; o.style.top = rect[1] + 'px'; o.style.width = rect[2] + 'px'; o.style.height = rect[3] + 'px'; }
    if (estado() !== 'NONE') tentar('janela', function () { av().setDisplayRect(rect[0], rect[1], rect[2], rect[3]); });
  }
  function aplicarModo() { if (estado() !== 'NONE') tentar('formato', function () { av().setDisplayMethod('PLAYER_DISPLAY_MODE_' + modo); }); }
  function fechar() {
    geracao++;
    emSalto = false;
    proximo = null;
    try { var e = estado(); if (e !== 'NONE') { if (e !== 'IDLE') av().stop(); av().close(); } } catch (x) { try { av().close(); } catch (y) { /* já fechado */ } }
    protetor(true);
  }
  function saltar(ms) {
    if (emSalto) { proximo = ms; return; }
    var minha = geracao;
    emSalto = true;
    function fim() {
      if (minha !== geracao) return;
      emSalto = false;
      if (proximo !== null) { var p = proximo; proximo = null; return saltar(p); }
      if (ev.salto) ev.salto();
    }
    try { av().seekTo(Math.max(0, Math.round(ms)), fim, fim); } catch (e) { fim(); }
  }

  return {
    /** o: {agente, reserva (s), posicao (ms)}. Eventos: pronto, espera(bool), fim, erro(nome), http(codigo), legenda(texto, ms), salto. */
    abrir: function (url, o, eventos) {
      fechar();
      var minha = geracao;
      function vivo(f) { return function (a, b, c) { if (minha === geracao) f(a, b, c); }; }
      ev = eventos;
      try {
        av().open(url);
        av().setListener({
          onbufferingstart: vivo(function () { ev.espera(true); }),
          onbufferingcomplete: vivo(function () { ev.espera(false); }),
          onstreamcompleted: vivo(function () { ev.fim(); }),
          onerror: vivo(function (e) { ev.erro(String(e && e.name || e)); }),
          onevent: vivo(function (t, d) { if (/HTTP_ERROR/.test(String(t))) { var m = /\b([45]\d\d)\b/.exec(String(d)); Diario.anotar('player', 'http ' + d); if (m) ev.http(+m[1]); } }),
          onsubtitlechange: vivo(function (ms, t) { ev.legenda(String(t || ''), Number(ms) || 0); })
        });
        /* A documentação da Samsung usa os dois nomes. */
        if (o.agente && !tentar('USER_AGENT', function () { av().setStreamingProperty('USER_AGENT', o.agente); })) tentar('USERAGENT', function () { av().setStreamingProperty('USERAGENT', o.agente); });
        if (o.reserva) {
          tentar('reserva', function () { av().setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', o.reserva); });
          tentar('reserva', function () { av().setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', o.reserva); });
        }
        posicionar();
        aplicarModo();
        var tocar = vivo(function () { try { av().play(); protetor(false); ev.pronto(); } catch (e) { ev.erro('INTERNO ' + (e.name || e)); } });
        av().prepareAsync(vivo(function () {
          if (!o.posicao) return tocar();
          try { av().seekTo(o.posicao, tocar, tocar); } catch (e) { tocar(); }
        }), vivo(function (e) { ev.erro(String((e && e.name) || e)); }));
      } catch (e) { if (minha === geracao) ev.erro(/InvalidValues|TypeMismatch/.test(e.name) ? 'PLAYER_ERROR_INVALID_URI' : 'INTERNO ' + (e.name || e)); }
    },
    fechar: fechar,
    /** Tempo atual em ms, ou -1 se não houver. */
    posicao: function () { try { return estado() === 'NONE' || estado() === 'IDLE' ? -1 : Number(av().getCurrentTime()); } catch (e) { return -1; } },
    duracao: function () { try { return Number(av().getDuration()) || 0; } catch (e) { return 0; } },
    pausar: function (sim) {
      return tentar('pausa', function () { if (sim) av().pause(); else av().play(); protetor(sim); });
    },
    saltar: saltar,
    saltando: function () { return emSalto; },
    janela: function (x, y, l, a) { rect = [x, y, l, a]; posicionar(); },
    modo: function (m) { modo = m; aplicarModo(); },
    /** [{ordem, nome}] das faixas AUDIO ou TEXT. */
    faixas: function (tipo) {
      try {
        return av().getTotalTrackInfo().filter(function (t) { return t.type === tipo; }).map(function (t, n) {
          var x = {}; try { x = JSON.parse(t.extra_info) || {}; } catch (e) { /* sem detalhe */ }
          var l = String(x.language || x.track_lang || '').trim();
          return { indice: Number(t.index), nome: (l && l !== 'und' ? l.toUpperCase() : 'Faixa ' + (n + 1)) + (+x.channels > 2 ? ' 5.1' : '') };
        });
      } catch (e) { return []; }
    },
    escolher: function (tipo, indice) { return tentar('faixa', function () { av().setSelectTrack(tipo, indice); }); },
    /** Nível 4: troca o objeto do AVPlay por um novo. */
    recriar: function () {
      fechar();
      tentar('recriar', function () {
        var o = objeto(), n = document.createElement('object');
        n.id = 'avplayer'; n.type = 'application/avplayer';
        o.parentNode.replaceChild(n, o);
        posicionar();
      });
    }
  };
})();
