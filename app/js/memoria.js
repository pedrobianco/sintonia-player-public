/* Única parte que grava na TV. Sem IndexedDB ou sem espaço, guarda na memória até o app fechar. */
var Memoria = (function () {
  'use strict';
  var LOJAS = ['itens', 'meta', 'guia'], abrindo = null, ram = {}, pendentes = 0, espera = null, cheia = false;
  LOJAS.forEach(function (l) { ram[l] = new Map(); });

  function banco() {
    if (abrindo) return abrindo;
    abrindo = new Promise(function (sim) {
      if (typeof indexedDB === 'undefined') return sim(null);
      try {
        var r = indexedDB.open('sintonia', 1);
        r.onupgradeneeded = function () { LOJAS.forEach(function (l) { r.result.createObjectStore(l); }); };
        r.onsuccess = function () { r.result.onclose = function () { abrindo = null; }; sim(r.result); };
        r.onerror = r.onblocked = function () { sim(null); };
      } catch (e) { sim(null); }
    });
    return abrindo;
  }
  function faixa(p) { return IDBKeyRange.bound(p, p + '\uffff'); }
  function pedido(loja, modo, f) {
    return banco().then(function (b) {
      if (!b) return undefined;
      return new Promise(function (sim, nao) {
        var t = b.transaction(loja, modo), r = f(t.objectStore(loja));
        t.oncomplete = function () { sim(r && r.result); };
        t.onerror = t.onabort = function () { nao(t.error || new Error('banco')); };
      });
    });
  }
  /* O Chromium 47 (TV de 2017) não tem getAll nem getAllKeys. */
  function porCursor(o, f, pegar) {
    var s = { result: [] }, r = o.openCursor(f);
    r.onsuccess = function () { var c = r.result; if (c) { s.result.push(pegar(c)); c.continue(); } };
    return s;
  }
  function daRam(loja, p) {
    var r = [];
    ram[loja].forEach(function (v, k) { if (k.indexOf(p) === 0) r.push([k, v]); });
    return r.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }).map(function (x) { return x[1]; });
  }
  function soltar() { if (pendentes < 6 && espera) { var f = espera.f; espera = null; f(); } }

  return {
    por: function (loja, chave, valor) {
      pendentes++;
      return banco().then(function (b) {
        if (!b) { ram[loja].set(chave, valor); return; }
        ram[loja].delete(chave);
        return pedido(loja, 'readwrite', function (o) { return o.put(valor, chave); }).catch(function (e) {
          cheia = true;
          Diario.anotar('memória', 'sem espaço na TV: ' + (e && e.name));
          ram[loja].set(chave, valor);
        });
      }).then(function () { pendentes--; soltar(); });
    },
    /** Promessa quando há gravação demais na fila; senão, nada. */
    folga: function () {
      if (pendentes < 6) return undefined;
      if (!espera) { espera = {}; espera.p = new Promise(function (f) { espera.f = f; }); }
      return espera.p;
    },
    ler: function (loja, chave) {
      if (ram[loja].has(chave)) return Promise.resolve(ram[loja].get(chave));
      return pedido(loja, 'readonly', function (o) { return o.get(chave); }).catch(function () { return undefined; });
    },
    todos: function (loja, prefixo) {
      return pedido(loja, 'readonly', function (o) { return o.getAll ? o.getAll(faixa(prefixo)) : porCursor(o, faixa(prefixo), function (c) { return c.value; }); }).catch(function () { return []; }).then(function (r) { return (r || []).concat(daRam(loja, prefixo)); });
    },
    /** Um bloco por vez, sem juntar tudo na memória. f devolve false para parar. */
    percorrer: function (loja, prefixo, f) {
      return banco().then(function (b) {
        if (!b) return true;
        return new Promise(function (sim, nao) {
          var r = b.transaction(loja, 'readonly').objectStore(loja).openCursor(faixa(prefixo));
          r.onsuccess = function () { var c = r.result; if (!c) return sim(true); if (f(c.value) === false) return sim(false); c.continue(); };
          r.onerror = function () { nao(r.error); };
        });
      }).then(function (seguir) { if (seguir) daRam(loja, prefixo).every(function (v) { return f(v) !== false; }); });
    },
    apagar: function (loja, prefixo) {
      Array.from(ram[loja].keys()).forEach(function (k) { if (k.indexOf(prefixo) === 0) ram[loja].delete(k); });
      return pedido(loja, 'readwrite', function (o) { return o.delete(faixa(prefixo)); }).catch(function () { /* fica para a próxima limpeza */ });
    },
    chaves: function (loja) { return pedido(loja, 'readonly', function (o) { return o.getAllKeys ? o.getAllKeys() : porCursor(o, null, function (c) { return c.key; }); }).catch(function () { return []; }).then(function (r) { return r || []; }); },
    semEspaco: function () { return cheia; },
    local: function (k, padrao) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? padrao : v; } catch (e) { return padrao; } },
    gravarLocal: function (k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { Diario.anotar('memória', 'preferência não gravada'); } },
    zerar: function () {
      try { localStorage.clear(); } catch (e) { /* nada a apagar */ }
      return Promise.all(LOJAS.map(function (l) { return Memoria.apagar(l, ''); }));
    }
  };
})();

var Prefs = (function () {
  'use strict';
  var PADRAO = { listaAtual: '', abrirTocando: false, previa: true, senha: '', travadas: [], telas: {} }, p = null;
  function tudo() { if (!p) p = Memoria.local('prefs', {}); return p; }
  return {
    ler: function (k) { var v = tudo()[k]; return v === undefined ? PADRAO[k] : v; },
    gravar: function (k, v) { tudo()[k] = v; Memoria.gravarLocal('prefs', p); }
  };
})();
if (typeof module !== 'undefined') module.exports = { Memoria: Memoria, Prefs: Prefs };
