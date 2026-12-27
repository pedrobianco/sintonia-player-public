/* Elementos, foco pelo controle, diálogos e troca de telas. Texto entra sempre como texto, nunca como HTML. */
var UI = (function () {
  'use strict';
  var app = document.getElementById('app'), camada = document.getElementById('camada'), telas = {}, atual = null, foco = null, dialogo = null, relogios = [], tAviso = 0, ultimaTecla = Date.now();

  function el(tag, props) {
    var e = document.createElement(tag), i, f;
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined) return;
      if (k === 'texto') e.textContent = v;
      else if (k === 'classe') e.className = v;
      else if (k === 'acao') { e.acao = v; e.setAttribute('data-f', ''); }
      else e.setAttribute(k, v);
    });
    for (i = 2; i < arguments.length; i++) {
      f = arguments[i];
      if (Array.isArray(f)) f.forEach(function (x) { if (x) e.appendChild(x); });
      else if (f) e.appendChild(f);
    }
    return e;
  }
  function botao(id, texto, acao, classe) { return el('div', { id: id, texto: texto, acao: acao, classe: 'b ' + (classe || '') }); }
  function campo(id, dica, valor, tipo) {
    var c = el('input', { id: id, type: tipo || 'text', placeholder: dica, autocomplete: 'off', spellcheck: 'false', classe: 'campo' });
    c.value = valor || '';
    c.acao = function () { c.focus(); };
    c.setAttribute('data-f', '');
    return c;
  }
  function area() { return dialogo || app; }
  function focar(e) {
    if (typeof e === 'string') e = document.getElementById(e);
    if (e && (!e.hasAttribute('data-f') || !area().contains(e))) e = null;
    if (!e) e = area().querySelector('.principal[data-f]') || area().querySelector('[data-f]');
    if (foco) foco.classList.remove('on');
    foco = e;
    if (e) { e.classList.add('on'); rolar(e); }
  }
  /* Telas mais altas que a TV acompanham o foco. */
  function rolar(e) {
    var y = 0, n = e, base = area();
    while (n && n !== base) { y += n.offsetTop; n = n.offsetParent; }
    if (y + e.offsetHeight > base.scrollTop + 1010) base.scrollTop = y + e.offsetHeight - 1010;
    else if (y < base.scrollTop + 170) base.scrollTop = Math.max(0, y - 170);
  }
  function mover(d) {
    if (!foco || !document.body.contains(foco)) return focar(null);
    var a = foco.getBoundingClientRect(), lado = d === 'esquerda' || d === 'direita', mais = d === 'direita' || d === 'baixo', melhor = null, valor = 1e9;
    Array.prototype.forEach.call(area().querySelectorAll('[data-f]'), function (e) {
      if (e === foco) return;
      var b = e.getBoundingClientRect();
      if (!b.width) return;
      var dist = lado ? (mais ? b.left - a.right : a.left - b.right) : (mais ? b.top - a.bottom : a.top - b.bottom);
      if (dist < -3) return;
      var desvio = lado ? Math.max(b.top - a.bottom, a.top - b.bottom, 0) : Math.max(b.left - a.right, a.left - b.right, 0);
      if (lado && desvio > 0) return;
      var v = dist * 4 + desvio + Math.abs(lado ? b.top - a.top : b.left - a.left) * 0.2;
      if (v < valor) { valor = v; melhor = e; }
    });
    if (melhor) focar(melhor);
  }
  function parar() { relogios.forEach(function (r) { clearInterval(r); clearTimeout(r); }); relogios = []; }
  function abrirDialogo(e, inicial, aoVoltar) {
    var volta = dialogo ? null : foco;
    camada.innerHTML = '';
    if (foco) foco.classList.remove('on');
    dialogo = e;
    dialogo.origem = volta;
    dialogo.voltar = aoVoltar || fecharDialogo;
    camada.appendChild(e);
    focar(inicial || null);
  }
  function fecharDialogo() {
    if (!dialogo) return;
    var o = dialogo.origem;
    dialogo = null; foco = null; camada.innerHTML = '';
    if (o && document.body.contains(o)) focar(o);
  }

  return {
    el: el, botao: botao, campo: campo, focar: focar, mover: mover, telas: telas, fecharDialogo: fecharDialogo, dialogo: abrirDialogo,
    foco: function () { return foco; },
    comDialogo: function () { return !!dialogo; },
    /** Troca o conteúdo da tela. video deixa o fundo transparente para a imagem do AVPlay aparecer. */
    mostrar: function (nos, video) {
      app.innerHTML = '';
      app.scrollTop = 0;
      foco = null;
      [].concat(nos).forEach(function (n) { if (n) app.appendChild(n); });
      document.documentElement.classList.toggle('video', !!video);
    },
    ir: function (nome, dados) {
      fecharDialogo();
      if (atual && atual.sair) atual.sair();
      parar();
      Capas.limpar();
      atual = telas[nome];
      atual.abrir(dados || {});
    },
    naTela: function (nome) { return atual === telas[nome]; },
    /* Temporizadores da tela: morrem quando ela fecha. */
    cada: function (ms, f) { var r = setInterval(f, ms); relogios.push(r); return r; },
    depois: function (ms, f) { var r = setTimeout(f, ms); relogios.push(r); return r; },
    paradoHa: function () { return Date.now() - ultimaTecla; },
    aviso: function (texto) {
      var a = document.getElementById('aviso');
      a.textContent = texto; a.className = 'visivel';
      clearTimeout(tAviso);
      tAviso = setTimeout(function () { a.className = ''; }, 4000);
    },
    /** botoes: [{texto, acao}]. O foco começa no primeiro. */
    perguntar: function (titulo, texto, botoes) {
      abrirDialogo(el('div', { classe: 'centro escuro' }, el('h2', { texto: titulo }), texto ? el('p', { texto: texto }) : null,
        el('div', {}, botoes.map(function (b, i) { return botao('d' + i, b.texto, function () { fecharDialogo(); if (b.acao) b.acao(); }, i ? '' : 'principal'); }))), 'd0');
    },
    digitar: function (titulo, valor, pronto) {
      var c = campo('texto', '', valor);
      function ok() { var v = c.value.trim(); fecharDialogo(); pronto(v); }
      c.confirmar = ok;
      abrirDialogo(el('div', { classe: 'centro escuro' }, el('h2', { texto: titulo }), c, el('div', {}, botao('d0', 'Confirmar', ok, 'principal'), botao('d1', 'Cancelar', fecharDialogo))), 'texto');
      c.focus();
    },
    senha: function (titulo, pronto) {
      var v = '', p = el('p', { classe: 'pontos', texto: '○ ○ ○ ○' });
      function tecla(k) {
        v = k === 'Apagar' ? v.slice(0, -1) : v + k;
        p.textContent = [0, 1, 2, 3].map(function (i) { return i < v.length ? '●' : '○'; }).join(' ');
        if (v.length === 4) { fecharDialogo(); pronto(v); }
      }
      var d = el('div', { classe: 'centro escuro' }, el('h2', { texto: titulo }), p, el('div', { classe: 'teclas' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Apagar', '0'].map(function (k) { return botao('k' + k, k, function () { tecla(k); }); })));
      d.numero = tecla;
      abrirDialogo(d, 'k1');
    },
    /** Painel lateral sobre o vídeo. itens: [{texto, acao}] */
    opcoes: function (titulo, itens) {
      abrirDialogo(el('div', { classe: 'lateral' }, el('h3', { texto: titulo }), itens.map(function (i, n) { return botao('d' + n, i.texto, function () { fecharDialogo(); i.acao(); }); })), 'd0');
    },
    confirmarSaida: function () {
      UI.perguntar('Sair do Sintonia Player?', '', [{ texto: 'Ficar' }, { texto: 'Sair', acao: function () { tizen.application.getCurrentApplication().exit(); } }]);
    },
    tecla: function (k) {
      ultimaTecla = Date.now();
      if (dialogo) {
        if (k === 'voltar') return dialogo.voltar();
        if (/^\d$/.test(k)) { if (dialogo.numero) dialogo.numero(k); return; }
      } else if (!atual || atual.tecla && atual.tecla(k)) return;
      else if (k === 'voltar') return atual.voltar();
      if (k === 'ok') { if (foco && foco.acao) foco.acao(); }
      else if (/^(cima|baixo|esquerda|direita)$/.test(k)) mover(k);
    }
  };
})();

/* Imagens de terceiros: só as visíveis, com o foco parado, no máximo 4 por vez. */
var Capas = (function () {
  'use strict';
  var fila = [], ativas = 0, t = null, ruins = new Set();
  function soltar(c) {
    if (c.baixando) { c.baixando = false; ativas--; clearTimeout(c.limite); }
    c.img.onload = c.img.onerror = null;
    c.img.removeAttribute('src');
    c.img.style.display = 'none';
  }
  function andar() {
    while (ativas < 4 && fila.length) (function (c) {
      var url = c.url;
      if (!url || !document.body.contains(c)) return;
      ativas++; c.baixando = true;
      function fim(ok) {
        if (!c.baixando || c.url !== url) return;
        c.baixando = false; ativas--; clearTimeout(c.limite);
        c.img.onload = c.img.onerror = null;
        if (ok) c.img.style.display = 'block';
        else { c.img.removeAttribute('src'); if (ruins.size > 500) ruins.clear(); ruins.add(url); }
        andar();
      }
      c.img.onload = function () { fim(true); };
      c.img.onerror = function () { fim(false); };
      c.limite = setTimeout(function () { fim(false); }, 8000);
      c.img.src = url;
    })(fila.shift());
  }
  return {
    criar: function (classe) {
      var c = UI.el('div', { classe: 'im ' + (classe || '') });
      c.letras = UI.el('span'); c.img = UI.el('img', { alt: '' }); c.img.style.display = 'none';
      c.appendChild(c.letras); c.appendChild(c.img);
      return c;
    },
    por: function (c, url, nome, inteiro) {
      var i = fila.indexOf(c);
      if (i >= 0) fila.splice(i, 1);
      soltar(c);
      c.letras.textContent = inteiro ? nome : Texto.iniciais(nome);
      c.url = url && !ruins.has(url) ? url : '';
      if (c.url) fila.push(c);
      clearTimeout(t);
      t = setTimeout(andar, 200);
    },
    limpar: function () { fila = []; clearTimeout(t); Array.prototype.forEach.call(document.querySelectorAll('.im'), function (c) { if (c.img) { c.url = ''; soltar(c); } }); }
  };
})();

/* RF45: só as células visíveis existem. o: {classe, colunas, linhas, largura, altura, montar() → célula, preencher(célula, item, i), aoFocar(item, i)} */
function criarLista(o) {
  'use strict';
  var col = o.colunas || 1, caixa = UI.el('div', { classe: 'virtual ' + (o.classe || '') }), n = col * (o.linhas + 1), celulas = [], itens = [], i = 0, topo = 0, ativo = false, c;
  caixa.style.height = o.linhas * o.altura + 'px';
  caixa.style.width = col * o.largura + 'px';
  while (celulas.length < n) { c = o.montar(); c.classList.add('cel'); c.pos = -1; c.style.display = 'none'; celulas.push(c); caixa.appendChild(c); }
  function desenhar(tudo) {
    var l = Math.floor(i / col), k, x, cel, usadas = {};
    if (l < topo) topo = l;
    if (l >= topo + o.linhas) topo = l - o.linhas + 1;
    topo = Math.max(0, Math.min(topo, Math.ceil(itens.length / col) - o.linhas));
    for (k = topo * col; k < Math.min(itens.length, (topo + o.linhas) * col); k++) {
      x = k % n; cel = celulas[x]; usadas[x] = 1;
      if (tudo || cel.pos !== k) { cel.pos = k; cel.style.display = ''; o.preencher(cel, itens[k], k); }
      cel.style.top = (Math.floor(k / col) - topo) * o.altura + 'px';
      cel.style.left = (k % col) * o.largura + 'px';
      cel.classList.toggle('on', ativo && k === i);
      cel.classList.toggle('sel', !ativo && k === i);
    }
    for (k = 0; k < n; k++) if (!usadas[k] && celulas[k].pos !== -1) { celulas[k].pos = -1; celulas[k].style.display = 'none'; }
  }
  function ir(k) {
    k = Math.max(0, Math.min(itens.length - 1, k));
    if (k === i) return;
    i = k; desenhar();
    if (o.aoFocar) o.aoFocar(itens[i], i);
  }
  return {
    caixa: caixa,
    por: function (l, indice) { itens = l; i = Math.max(0, Math.min(indice || 0, l.length - 1)); topo = Math.max(0, Math.floor(i / col) - Math.floor(o.linhas / 2)); desenhar(true); },
    ativar: function (s) { ativo = s; desenhar(); },
    refazer: function () { desenhar(true); },
    item: function () { return itens[i]; },
    itens: function () { return itens; },
    indice: function () { return i; },
    ir: ir,
    /** true se a tecla foi usada; nas bordas laterais devolve false. */
    tecla: function (k) {
      if (k === 'cima') { if (i - col >= 0) ir(i - col); return true; }
      if (k === 'baixo') { if (i + col < itens.length || Math.floor(i / col) < Math.floor((itens.length - 1) / col)) ir(i + col); return true; }
      if (k === 'canal+' || k === 'canal-') { ir(i + (k === 'canal+' ? -1 : 1) * o.linhas * col); return true; }
      if (col > 1 && k === 'esquerda' && i % col) { ir(i - 1); return true; }
      if (col > 1 && k === 'direita' && i % col < col - 1 && i + 1 < itens.length) { ir(i + 1); return true; }
      return false;
    }
  };
}
