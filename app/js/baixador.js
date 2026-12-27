/* Baixa texto aos pedaços. Três caminhos, porque não se sabe qual a TV aceita: fetch, XHR e tizen.download (P1 e P8). */
var Baixador = (function () {
  'use strict';
  var LIMITE = 100 * 1024 * 1024, ESPERA = 20000, FATIA = 131072, usado = '';

  function erro(codigo, http) { var e = new Error(codigo); e.codigo = codigo; e.http = http || 0; return e; }
  function pausa() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /** UTF-8, ou Windows-1252 se o começo não for UTF-8 válido. */
  function decodificador(charset) {
    var d = null;
    return function (bytes, fim) {
      if (!d) {
        var nome = /8859-1|1252|latin/i.test(charset || '') ? 'windows-1252' : 'utf-8';
        if (nome === 'utf-8') try { new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, 65536), { stream: true }); } catch (e) { nome = 'windows-1252'; }
        d = new TextDecoder(nome);
      }
      return d.decode(bytes, { stream: !fim });
    };
  }

  /* Entrega em fatias e devolve a vez à tela a cada 30 ms. */
  function fatiar(bytes, texto, vivo, aoPedaco) {
    var i = 0;
    function passo() {
      var ate = Date.now() + 30;
      while (i < bytes.length && Date.now() < ate) {
        if (!vivo()) return Promise.resolve(false);
        var r = aoPedaco(texto(bytes.subarray(i, i + FATIA), false));
        if (r === false) return Promise.resolve(false);
        i += FATIA;
        if (r && r.then) return r.then(passo); /* quem grava pediu fôlego */
      }
      return i < bytes.length ? pausa().then(passo) : Promise.resolve(true);
    }
    return passo();
  }

  function comLimite(promessa, ms) {
    var t;
    return Promise.race([promessa, new Promise(function (_, n) { t = setTimeout(function () { n(erro('demora')); }, ms); })])
      .then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; });
  }

  function descomprimir(leitor, primeiro) {
    if (typeof DecompressionStream === 'undefined') throw erro('gzip');
    var fonte = new ReadableStream({
      start: function (c) { c.enqueue(primeiro); },
      pull: function (c) { return leitor.read().then(function (x) { if (x.done) c.close(); else c.enqueue(x.value); }); },
      cancel: function () { return leitor.cancel(); }
    });
    return fonte.pipeThrough(new DecompressionStream('gzip')).getReader();
  }

  function porFetch(url, o, vivo) {
    return comLimite(fetch(url, { cache: 'no-store', credentials: 'omit' }), ESPERA).then(function (r) {
      if (!r.ok) throw erro('http', r.status);
      if (!r.body || !r.body.getReader) throw erro('sem-fluxo');
      var leitor = r.body.getReader(), texto = decodificador(r.headers.get('content-type')), total = 0, tamanho = +r.headers.get('content-length') || 0, cifrado = !!r.headers.get('content-encoding'), primeiro = true;
      function largar() { try { leitor.cancel().catch(function () { /* a conexão já caiu */ }); } catch (e) { /* já fechado */ } }
      function ler() {
        return comLimite(leitor.read(), ESPERA).then(function (x) {
          if (!vivo()) { largar(); throw erro('cancelado'); }
          if (x.done) { o.aoPedaco(texto(new Uint8Array(0), true)); if (tamanho && !cifrado && total < tamanho) throw erro('metade'); return { limite: false }; }
          if (primeiro) {
            primeiro = false;
            if (x.value[0] === 0x1f && x.value[1] === 0x8b) { leitor = descomprimir(leitor, x.value); tamanho = 0; return ler(); }
          }
          total += x.value.length;
          return fatiar(x.value, texto, vivo, o.aoPedaco).then(function (seguir) {
            if (!seguir) { largar(); if (!vivo()) throw erro('cancelado'); return { limite: false }; }
            if (total > LIMITE) { largar(); return { limite: true }; }
            return ler();
          });
        }, function (e) { largar(); if (e.codigo) throw e; throw erro('metade'); });
      }
      return ler();
    });
  }

  function porXhr(url, o, vivo) {
    return new Promise(function (sim, nao) {
      var x = new XMLHttpRequest(), ultimo = Date.now(), t = setInterval(function () {
        if (!vivo() || Date.now() - ultimo > ESPERA) { clearInterval(t); x.abort(); nao(erro(vivo() ? 'demora' : 'cancelado')); }
      }, 500);
      x.open('GET', url);
      x.responseType = 'arraybuffer';
      x.onprogress = function (e) { ultimo = Date.now(); if (e.loaded > LIMITE) { clearInterval(t); x.abort(); nao(erro('grande')); } };
      x.onerror = function () { clearInterval(t); nao(erro('rede')); };
      x.onload = function () {
        clearInterval(t);
        if (x.status && (x.status < 200 || x.status > 299)) return nao(erro('http', x.status));
        sim(entregar(new Uint8Array(x.response), x.getResponseHeader('content-type'), o, vivo));
      };
      x.send();
    });
  }
  function entregar(bytes, tipo, o, vivo) {
    var texto = decodificador(tipo);
    return fatiar(bytes, texto, vivo, o.aoPedaco).then(function () {
      if (!vivo()) throw erro('cancelado');
      o.aoPedaco(texto(new Uint8Array(0), true));
      return { limite: false };
    });
  }

  function porDownload(url, o, vivo) {
    return new Promise(function (sim, nao) {
      if (typeof tizen === 'undefined' || !tizen.download) return nao(erro('rede'));
      var nome = 'lista' + Date.now() + '.txt', id;
      var t = setInterval(function () { if (!vivo()) { clearInterval(t); try { tizen.download.cancel(id); } catch (e) { /* já terminou */ } nao(erro('cancelado')); } }, 500);
      function falhar() { clearInterval(t); nao(erro('rede')); }
      try {
        id = tizen.download.start(new tizen.DownloadRequest(url, 'wgt-private-tmp', nome), {
          onprogress: function () {}, onpaused: falhar, oncanceled: falhar, onfailed: falhar,
          oncompleted: function (_, caminho) {
            clearInterval(t);
            tizen.filesystem.resolve(caminho, function (arq) {
              function limpar(fs) { fs.close(); try { arq.parent.deleteFile(arq.fullPath, null, function () {}); } catch (e) { /* some com o app */ } }
              arq.openStream('r', function (fs) {
                var texto = decodificador('');
                function ler() {
                  if (!vivo()) { limpar(fs); return nao(erro('cancelado')); }
                  if (fs.eof) { limpar(fs); o.aoPedaco(texto(new Uint8Array(0), true)); return sim({ limite: false }); }
                  if (o.aoPedaco(texto(new Uint8Array(fs.readBytes(FATIA)), false)) === false) { limpar(fs); return sim({ limite: false }); }
                  setTimeout(ler, 0);
                }
                try { ler(); } catch (e) { falhar(); }
              }, falhar, 'ISO-8859-1');
            }, falhar, 'r');
          }
        });
      } catch (e) { falhar(); }
    });
  }

  return {
    caminho: function () { return usado; },
    /** o: aoPedaco(texto) → false para parar. Devolve {promessa, cancelar}. */
    baixar: function (url, o) {
      var ativo = true, entregou = false, op = { aoPedaco: function (t) { if (t) entregou = true; return o.aoPedaco(t); } };
      function vivo() { return ativo; }
      function marcar(n) { return function (r) { usado = n; return r; }; }
      /* Só troca de caminho se nada foi entregue: repetir no meio duplicaria itens. */
      function seguinte(f, n) {
        return function (e) {
          if (entregou || !ativo || e.codigo === 'http' || e.codigo === 'cancelado' || e.codigo === 'gzip' || e.codigo === 'demora') throw e;
          Diario.anotar('download', 'tentando ' + n);
          return f(url, op, vivo).then(marcar(n));
        };
      }
      var p = porFetch(url, op, vivo).then(marcar('fetch')).catch(seguinte(porXhr, 'XHR')).catch(seguinte(porDownload, 'tizen.download'))
        .catch(function (e) { throw e.codigo ? e : erro('rede'); });
      return { promessa: p, cancelar: function () { ativo = false; } };
    },
    json: function (url) {
      var partes = [];
      return Baixador.baixar(url, { aoPedaco: function (t) { partes.push(t); } }).promessa.then(function () {
        try { return JSON.parse(partes.join('')); } catch (e) { throw erro('json'); }
      });
    },
    /** Alguém responde nesse endereço? Qualquer resposta HTTP conta. */
    sondar: function (url) {
      return comLimite(fetch(url, { cache: 'no-store', credentials: 'omit', mode: 'no-cors' }), 5000).then(function (r) {
        try { if (r.body) r.body.cancel().catch(function () {}); } catch (e) { /* sem corpo */ }
        return true;
      }, function () { return false; });
    },
    erro: erro
  };
})();
if (typeof module !== 'undefined') module.exports = { Baixador: Baixador };
