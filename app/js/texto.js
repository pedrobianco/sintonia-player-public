/* Texto, endereços e diagnóstico. Nenhum endereço completo aparece em tela ou registro: ele contém a senha da lista. */
var Texto = (function () {
  'use strict';
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function mascarar(s) {
    return String(s).replace(/(https?:\/\/)(?:[^\/\s@]*@)?([^\/\s?#]+)[^\s]*/gi, '$1$2/***');
  }
  function servidor(url) {
    var m = /^https?:\/\/(?:[^\/@]*@)?([^\/?#]+)/i.exec(url || '');
    return m ? m[1] : '';
  }
  function web(url) { return /^https?:\/\/[^\s\/]+/i.test(url || ''); }
  function dois(n) { return (n < 10 ? '0' : '') + n; }
  return {
    norm: norm, mascarar: mascarar, servidor: servidor, web: web, dois: dois,
    /** Completa o que a pessoa digitou. Devolve '' se não for um endereço. */
    endereco: function (s) {
      s = String(s || '').replace(/\s+/g, '');
      if (s && !/^[a-z]+:\/\//i.test(s)) s = 'http://' + s;
      return web(s) ? s : '';
    },
    hora: function (ms) { var d = new Date(ms); return dois(d.getHours()) + ':' + dois(d.getMinutes()); },
    data: function (ms) { var d = new Date(ms); return dois(d.getDate()) + '/' + dois(d.getMonth() + 1); },
    tempo: function (ms) {
      var s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600);
      return (h ? h + ':' : '') + (h ? dois(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + dois(s % 60);
    },
    mil: function (n) { return String(n).replace(/\B(?=(\d{3})+$)/g, '.'); },
    iniciais: function (s) {
      var p = String(s || '?').replace(/[^0-9A-Za-zÀ-ÿ ]/g, ' ').trim().split(/\s+/);
      return ((p[0] || '?').charAt(0) + (p[1] ? p[1].charAt(0) : '')).toUpperCase();
    }
  };
})();

/* RF10 e RF48: comparação de nomes. Sinais viram espaço, porque as listas escrevem "Homem-Aranha", "Vingadores: Ultimato" e "Velozes & Furiosos". */
var Nomes = (function () {
  'use strict';
  var SINAIS = /[\s!-\/:-@\[-`{-~\u00a0-\u00bf\u2010-\u2027\u2030-\u205e]+/g, VAZIAS = {};
  'a o as os e de da do das dos em no na nos nas um uma the of and'.split(' ').forEach(function (p) { VAZIAS['p' + p] = 1; });
  function palavras(s) { return Texto.norm(String(s || '').replace(/&/g, ' e ')).replace(SINAIS, ' ').trim(); }
  function fortes(t) { return t ? t.split(' ').filter(function (p) { return !VAZIAS['p' + p]; }) : []; }
  return {
    palavras: palavras,
    consulta: function (s) { var t = palavras(s), f = fortes(t); return { frase: t, lista: f.length ? f : t ? t.split(' ') : [], junto: t.replace(/ /g, '') }; },
    /** 0 é o nome igual; 5, o mais distante; -1, não serve. n vem de palavras(). */
    nota: function (n, q) {
      var m = ' ' + n + ' ', i;
      if (!q.frase) return -1;
      i = m.indexOf(' ' + q.frase);
      if (i === 0) return /^( (19|20)\d\d)?( leg| dub)? $/.test(m.slice(q.frase.length + 1)) ? 0 : m.charAt(q.frase.length + 1) === ' ' ? 1 : 2;
      if (i > 0) return 3;
      for (i = 0; i < q.lista.length; i++) if (m.indexOf(' ' + q.lista[i]) < 0) break;
      if (i === q.lista.length) return 4;
      return q.junto.length >= 3 && n.replace(/ /g, '').indexOf(q.junto) >= 0 ? 5 : -1;
    },
    /** Separa "[MCU] Homem-Aranha 2: Longe de Casa (2019)" em título inteiro, nome da franquia e ano. */
    titulo: function (s) {
      var a = /[(\[]((?:19|20)\d\d)[)\]]/.exec(s = String(s || '')), limpo = s.replace(/\[[^\]]*\]|\([^)]*\)/g, ' '), nuc;
      nuc = palavras(limpo.split(/:| [-\u2013] /)[0]).replace(/( (\d+|ii|iii|iv|v|vi|vii|viii|ix))+$/, '');
      limpo = palavras(limpo) || palavras(s);
      return { limpo: limpo, ano: a ? +a[1] : 0, nucleo: fortes(nuc || limpo), todas: fortes(limpo) };
    },
    /** 100 ou mais: mesma franquia. Abaixo disso, quantas palavras têm em comum. */
    parecido: function (a, b) {
      function dentro(x, y) { return x.length > 0 && x.every(function (p) { return y.indexOf(p) >= 0; }); }
      var comum = a.todas.filter(function (p) { return p.length > 3 && b.todas.indexOf(p) >= 0; }).length, um = a.nucleo.length === 1;
      if (um ? a.nucleo[0].length > 2 && b.nucleo[0] === a.nucleo[0] : dentro(a.nucleo, b.todas) || b.nucleo.length > 1 && dentro(b.nucleo, a.todas)) return 100 + comum;
      return comum;
    }
  };
})();

/* RF26 e RF44: últimos eventos e travamentos, sempre mascarados. */
var Diario = (function () {
  'use strict';
  var eventos = [], travas = [], MAX = 50;
  return {
    anotar: function (tipo, detalhe) {
      eventos.push({ em: Date.now(), tipo: tipo, detalhe: Texto.mascarar(detalhe === undefined ? '' : detalhe) });
      if (eventos.length > MAX) eventos.shift();
    },
    travou: function (nome, causa) {
      var t = { em: Date.now(), nome: nome, causa: causa, voltou: null };
      travas.push(t);
      if (travas.length > MAX) travas.shift();
      return t;
    },
    eventos: function () { return eventos.slice().reverse(); },
    travas: function () { return travas.slice().reverse(); }
  };
})();
if (typeof module !== 'undefined') module.exports = { Texto: Texto, Nomes: Nomes, Diario: Diario };
