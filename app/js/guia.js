/* RF27: programação. Xtream por canal; M3U por XMLTV, guardando só os canais da lista, de 2 h atrás até 24 h à frente. */
var Guia = (function () {
  'use strict';
  var cache = new Map(), tarefa = null;
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function texto(s) {
    return s.replace(/<!\[CDATA\[([^]*?)\]\]>/g, '$1').replace(/&(#x?[0-9a-f]+|\w+);/gi, function (t, c) {
      if (c.charAt(0) !== '#') return ENT[c] || t;
      var n = /^#x/i.test(c) ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
      try { return String.fromCodePoint(n); } catch (e) { return ''; }
    }).trim();
  }
  function data(s) {
    var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*(?:([+-])(\d\d):?(\d\d))?/.exec(s || '');
    if (!m) return 0;
    var t = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    return m[7] ? t - (m[7] === '-' ? -1 : 1) * (m[8] * 60 + +m[9]) * 60000 : t;
  }
  function agora(l) { var t = Date.now(); return l.filter(function (p) { return p.ate > t; }).sort(function (a, b) { return a.de - b.de; }).slice(0, 5); }

  /** Leitor XMLTV aos pedaços. quer: {id: 1} em minúsculas. */
  function leitor(quer, de, ate) {
    var buf = '', r = {};
    return {
      receber: function (t) {
        buf += t;
        var i = 0, f, a, x, c, ini, fim, n;
        while ((f = buf.indexOf('</programme>', i)) >= 0) {
          a = buf.indexOf('<programme', i);
          if (a >= 0 && a < f) {
            x = buf.slice(a, f);
            c = /\schannel="([^"]*)"/.exec(x);
            c = c && texto(c[1]).toLowerCase();
            if (c && quer[c]) {
              ini = data((/\sstart="([^"]*)"/.exec(x) || [])[1]);
              fim = data((/\sstop="([^"]*)"/.exec(x) || [])[1]) || ini + 3600000;
              if (ini && fim > de && ini < ate) { n = /<title[^>]*>([^]*?)<\/title>/.exec(x); (r[c] = r[c] || []).push({ de: ini, ate: fim, nome: n ? texto(n[1]) : '' }); }
            }
          }
          i = f + 12;
        }
        if (i) buf = buf.slice(i);
        else if (buf.length > 1000000) { a = buf.lastIndexOf('<programme'); buf = a > 0 ? buf.slice(a) : buf.slice(-20); }
      },
      fim: function () { return r; }
    };
  }

  return {
    leitor: leitor,
    /** Programas de agora em diante. Lista vazia quando não há guia. */
    de: function (canal) {
      var k = canal.chave, c = cache.get(k), f = Acervo.fonte(), p;
      if (c && Date.now() - c.em < 600000) return Promise.resolve(agora(c.l));
      if (f && canal.xid) p = f.guia(canal);
      else if (canal.guiaId && Acervo.atual()) p = Memoria.ler('guia', Acervo.atual().id + '|' + canal.guiaId.toLowerCase());
      else return Promise.resolve([]);
      return p.then(function (l) { l = l || []; if (cache.size > 200) cache.clear(); cache.set(k, { em: Date.now(), l: l }); return agora(l); }, function () { return []; });
    },
    atualizar: function () {
      var l = Acervo.atual(), g = Acervo.guias(), quer = {}, chave, p;
      if (tarefa || !l || !g.length || Acervo.tipo() !== 'm3u') return Promise.resolve(false);
      chave = 'guiaEm:' + l.id;
      if (Date.now() - Memoria.local(chave, 0) < 12 * 3600000) return Promise.resolve(false);
      Acervo.canais('todos').forEach(function (c) { if (c.guiaId) quer[c.guiaId.toLowerCase()] = 1; });
      p = leitor(quer, Date.now() - 2 * 3600000, Date.now() + 24 * 3600000);
      tarefa = Baixador.baixar(g[0], { aoPedaco: function (t) { p.receber(t); } });
      return tarefa.promessa.then(function () {
        var r = p.fim(), ids = Object.keys(r);
        tarefa = null;
        if (!ids.length) { Diario.anotar('guia', 'sem programas para os canais da lista'); return false; }
        return Memoria.apagar('guia', l.id + '|').then(function () {
          return ids.reduce(function (a, id) { return a.then(function () { return Memoria.por('guia', l.id + '|' + id, r[id]); }); }, Promise.resolve());
        }).then(function () { cache.clear(); Memoria.gravarLocal(chave, Date.now()); Diario.anotar('guia', ids.length + ' canais com programação'); return true; });
      }).catch(function (e) { tarefa = null; Diario.anotar('guia', 'falhou: ' + (e.codigo || e.message)); return false; });
    },
    cancelar: function () { if (tarefa) tarefa.cancelar(); tarefa = null; },
    soltar: function () { cache.clear(); }
  };
})();
if (typeof module !== 'undefined') module.exports = { Guia: Guia };
