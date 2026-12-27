/* Rede e memória. A limpeza evita que o app fique lento depois de horas; a recarga só acontece parado no Início. */
var Rede = (function () {
  'use strict';
  var on = true, ouvintes = [];
  function mudou(v) { if (v === on) return; on = v; Diario.anotar('rede', v ? 'voltou' : 'caiu'); ouvintes.forEach(function (f) { f(v); }); }
  function conferir() { try { mudou(!!webapis.network.isConnectedToGateway()); } catch (e) { mudou(navigator.onLine !== false); } }
  return {
    iniciar: function () {
      conferir();
      try { webapis.network.addNetworkStateChangeListener(function () { conferir(); }); } catch (e) { /* vale a conferência periódica */ }
      window.addEventListener('online', conferir);
      window.addEventListener('offline', conferir);
      setInterval(conferir, 5000);
    },
    conferir: conferir,
    ligada: function () { return on; },
    ouvir: function (f) { ouvintes.push(f); },
    sondar: function (u) { var m = /^https?:\/\/[^\/]+/i.exec(u || ''); return m ? Baixador.sondar(m[0] + '/') : Promise.resolve(false); }
  };
})();

var Saude = (function () {
  'use strict';
  var RECARGA = 'recarga', inicio = 0;
  function memoria() { var m = window.performance && performance.memory; return m && m.usedJSHeapSize ? { usada: m.usedJSHeapSize, teto: m.jsHeapSizeLimit } : null; }
  function limpar() { Acervo.soltar(); Guia.soltar(); Diario.anotar('memória', 'sobras limpas'); }
  function reiniciar(dados) {
    if (Date.now() - Memoria.local('recarregouEm', 0) < 600000) return false;
    Memoria.gravarLocal('recarregouEm', Date.now());
    Memoria.gravarLocal(RECARGA, { em: Date.now(), item: dados && dados.item, pos: dados && dados.pos });
    try { webapis.avplay.close(); } catch (e) { /* já fechado */ }
    location.reload();
    return true;
  }
  return {
    memoria: memoria,
    iniciar: function () {
      inicio = Date.now();
      setInterval(function () {
        var m = memoria();
        if (!m || m.usada < m.teto * 0.6) return;
        limpar();
        if (m.usada > m.teto * 0.75 && UI.naTela('inicio') && UI.paradoHa() > 300000) reiniciar(null);
      }, 60000);
    },
    ligadoHa: function () { return Date.now() - inicio; },
    reiniciar: reiniciar,
    /** O que tocava antes da recarga de emergência, se foi agora há pouco. */
    retomar: function () { var r = Memoria.local(RECARGA, null); Memoria.gravarLocal(RECARGA, null); return r && r.item && Date.now() - r.em < 60000 ? r : null; }
  };
})();
