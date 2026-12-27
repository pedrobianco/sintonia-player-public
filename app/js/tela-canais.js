/* Categorias, canais, prévia e tela cheia. É uma tela só: passar da prévia para a tela cheia não reabre o canal. */
(function () {
  'use strict';
  var el = UI.el, PREVIA = [1220, 150, 640, 360], cat = 'todos', chave = null, busca = '';
  var cats, lista, zona, cheia, sobre, no, tFaixa = 0, tGuia = 0, tNumero = 0, tCat = 0, digitos = '', vezGuia = 0, desde = 0;

  function rep() { return window.reprodutor; }
  function carregar(id, foco) {
    var l = id === 'busca' ? Acervo.buscarCanais(busca) : Acervo.canais(id), i = 0, k;
    cat = id;
    for (k = 0; k < l.length; k++) if (l[k].chave === foco) { i = k; break; }
    lista.por(l, i);
    no.vazio.textContent = l.length ? '' : id === 'fav' ? 'Nenhum favorito. Aperte a seta direita num canal para marcar.' : id === 'busca' ? 'Nada encontrado para "' + busca + '".' : id === 'rec' ? 'Nada visto ainda.' : 'Nenhum canal aqui.';
    focou(lista.item());
  }
  function refazerCats() {
    var l = Partes.categorias('canais'), i = 0;
    l.forEach(function (c, k) { if (c.id === cat) i = k; });
    cats.por(l, i);
  }
  function zonear(z) { zona = z; cats.ativar(z === 'cats'); lista.ativar(z === 'canais'); }

  /* ---- guia e textos ---- */
  function programas(caixa, l, n) {
    caixa.innerHTML = '';
    l.slice(0, n).forEach(function (p, i) {
      var linha = el('div', { classe: 'prog' + (i ? '' : ' agora') }, el('span', { texto: Texto.hora(p.de) }), el('b', { texto: p.nome || 'Sem título' }));
      if (!i && p.de <= Date.now()) { var b = el('i'); b.style.width = Math.round((Date.now() - p.de) / (p.ate - p.de) * 100) + '%'; linha.appendChild(el('div', { classe: 'anda' }, b)); }
      caixa.appendChild(linha);
    });
  }
  function focou(c) {
    clearTimeout(tGuia);
    vezGuia++;
    var vez = vezGuia;
    no.guia.innerHTML = '';
    no.nomeFoco.textContent = c ? c.nome : '';
    if (c) { chave = c.chave; tGuia = UI.depois(500, function () { Guia.de(c).then(function (l) { if (vez === vezGuia && UI.naTela('canais')) programas(no.guia, l, 4); }); }); }
  }
  function faixa(fixa) {
    var c = rep().pendente() || rep().item();
    if (!cheia || !c) return;
    no.faixaNumero.textContent = c.numero || ''; no.faixaNome.textContent = c.nome; no.faixaGrupo.textContent = (c.grupos || []).join(', ');
    no.faixa.style.display = '';
    no.faixaGuia.innerHTML = '';
    if (!rep().pendente()) Guia.de(c).then(function (l) { if (rep().item() === c && !rep().pendente()) programas(no.faixaGuia, l, 2); });
    clearTimeout(tFaixa);
    if (!fixa) tFaixa = UI.depois(4000, function () { no.faixa.style.display = 'none'; });
  }
  function estado() {
    if (!UI.naTela('canais')) return;
    var s = rep().situacao(), m = Partes.mensagem(s, true);
    if (m && !desde) desde = Date.now();
    if (!m) desde = 0;
    no.msg.textContent = m;
    no.msg.className = 'msg ' + (cheia ? 'cheia' : 'previa');
    no.dicaPrevia.style.display = rep().item() ? 'none' : '';
  }

  /* ---- modos ---- */
  function desenharModo() {
    no.raiz.className = cheia ? (sobre ? 'canais cheia sobre' : 'canais cheia') : 'canais';
    if (cheia) Player.janela(0, 0, 1920, 1080); else Player.janela.apply(null, PREVIA);
    if (!cheia || sobre) no.faixa.style.display = 'none';
    estado();
  }
  function tocar(c) { Legendas.ligar(false); Player.modo(Partes.modoDe(c)); rep().ir(c); }
  function abrirCheia() { cheia = true; sobre = false; desenharModo(); faixa(); }
  function sairCheia() {
    var c = rep().item();
    cheia = sobre = false;
    refazerCats();
    carregar(cat, c && c.chave);
    zonear('canais');
    desenharModo();
    if (!Prefs.ler('previa')) rep().parar();
  }
  function vizinho(d) {
    var l = lista.itens(), c = rep().pendente() || rep().item(), i = -1, k;
    if (!l.length) return;
    for (k = 0; k < l.length; k++) if (c && l[k].chave === c.chave) { i = k; break; }
    if (i < 0) i = d > 0 ? -1 : 0;
    var n = l[(i + d + l.length) % l.length];
    Legendas.ligar(false);
    Player.modo(Partes.modoDe(n));
    rep().escolher(n);
    faixa(true);
  }
  function numero(k) {
    digitos = (digitos + k).slice(-5);
    no.numero.textContent = digitos;
    clearTimeout(tNumero);
    tNumero = UI.depois(1500, irNumero);
  }
  function irNumero() {
    clearTimeout(tNumero);
    var n = +digitos, c = Acervo.numero(n), i = -1;
    digitos = ''; no.numero.textContent = '';
    if (!c) return UI.aviso('Não há canal ' + n + '.');
    lista.itens().forEach(function (x, k) { if (x.chave === c.chave) i = k; });
    if (i < 0) { cat = 'todos'; refazerCats(); carregar('todos', c.chave); } else lista.ir(i);
    if (cheia) { sobre = false; tocar(c); desenharModo(); faixa(); } else zonear('canais');
  }
  function pesquisar() {
    UI.digitar('Buscar canal', busca, function (v) {
      if (!v) return;
      busca = v; cat = 'busca';
      refazerCats(); carregar('busca');
      zonear(lista.itens().length ? 'canais' : 'cats');
    });
  }
  function escolherCat() {
    var c = cats.item();
    clearTimeout(tCat);
    if (c.id === 'busca') return pesquisar();
    if (c.travada) return Partes.destravar(function () { cat = c.id; refazerCats(); carregar(c.id); zonear('canais'); });
    if (cat !== c.id) carregar(c.id);
    if (lista.itens().length) zonear('canais');
  }
  function escolherCanal() {
    var c = lista.item(), a = rep().item();
    if (!c) return;
    if (a && a.chave === c.chave) {
      if (rep().estado() === 'falhou') { rep().recarregar(); if (cheia) { sobre = false; desenharModo(); } return; }
      return abrirCheia();
    }
    tocar(c);
    if (cheia || !Prefs.ler('previa')) return abrirCheia();
    if (cat === 'rec') carregar('rec', c.chave); /* o canal aberto sobe para o topo na hora */
    estado();
  }

  UI.telas.canais = {
    /* d: {tocar: item} abre direto em tela cheia */
    abrir: function (d) {
      cheia = sobre = false; digitos = '';
      cats = Partes.listaCategorias(13, function (c) {
        clearTimeout(tCat);
        if (c.id !== 'busca' && !c.travada) tCat = UI.depois(250, function () { if (zona === 'cats') carregar(c.id); });
      });
      lista = criarLista({ classe: 'cans', linhas: 12, largura: 720, altura: 74, aoFocar: focou,
        montar: function () { var c = el('div', { classe: 'can' }); c.n = el('span', { classe: 'num' }); c.im = Capas.criar(); c.a = el('b'); c.f = el('i'); [c.n, c.im, c.a, c.f].forEach(function (x) { c.appendChild(x); }); return c; },
        preencher: function (c, x) { c.n.textContent = x.numero || ''; c.a.textContent = x.nome; c.f.textContent = Acervo.favorito(x) ? '★' : ''; Capas.por(c.im, x.logo, x.nome); } });
      no = { guia: el('div', { classe: 'guia' }), nomeFoco: el('h3'), vazio: el('p', { classe: 'vazio fraco' }), msg: el('div', { classe: 'msg' }), numero: el('div', { classe: 'numero' }), dicaPrevia: el('p', { classe: 'dicaprevia fraco', texto: 'OK toca aqui. OK de novo abre em tela cheia.' }),
        faixaNumero: el('span', { classe: 'num' }), faixaNome: el('b'), faixaGrupo: el('small'), faixaGuia: el('div', { classe: 'guia' }) };
      no.faixa = el('div', { classe: 'faixa' }, no.faixaNumero, el('div', { classe: 'texto' }, no.faixaNome, no.faixaGrupo), no.faixaGuia);
      no.faixa.style.display = 'none';
      no.raiz = el('div', { classe: 'canais' }, el('div', { classe: 'janela' }), el('div', { classe: 'col1' }, cats.caixa), el('div', { classe: 'col2' }, lista.caixa, no.vazio),
        el('div', { classe: 'col3' }, no.nomeFoco, no.guia), no.dicaPrevia, no.msg, no.faixa, no.numero,
        el('div', { classe: 'ajuda fraco', texto: 'OK: assistir   ·   Direita: favoritar   ·   Esquerda: categorias   ·   Números: ir ao canal' }));
      UI.mostrar(no.raiz, true);
      if (d.tocar) { cat = 'todos'; chave = d.tocar.chave; }
      if (cat === 'busca' && !busca || cat !== 'busca' && !Partes.categorias('canais').some(function (c) { return c.id === cat && !c.travada; })) cat = 'todos';
      var rec = Acervo.guardados('recentes', 'canais')[0];
      refazerCats();
      carregar(cat, chave || (rec && rec.chave));
      zonear(lista.itens().length ? 'canais' : 'cats');
      rep().ouvir(function (e) { estado(); if (cheia && e === 'tocando' && !sobre) faixa(); });
      desenharModo();
      if (d.tocar) { tocar(d.tocar); abrirCheia(); }
      if (d.buscar) pesquisar();
      UI.cada(30000, function () { if (!cheia) focou(lista.item()); });
    },
    tecla: function (k) {
      if (/^\d$/.test(k)) { numero(k); return true; }
      if (digitos && k === 'ok') { irNumero(); return true; }
      if (digitos && k === 'voltar') { digitos = ''; no.numero.textContent = ''; clearTimeout(tNumero); return true; }
      if (cheia && !sobre) {
        if (k === 'cima' || k === 'canal+') vizinho(1);
        else if (k === 'baixo' || k === 'canal-') vizinho(-1);
        else if (k === 'esquerda' || k === 'canal-anterior') { var a = rep().anterior(); if (a) { tocar(a); faixa(); } }
        else if (k === 'direita') Partes.opcoes(rep(), Legendas, function () { lista.refazer(); });
        else if (k === 'info') faixa();
        else if (k === 'ok') {
          if (rep().estado() === 'falhou') rep().recarregar();
          else { var c = rep().item(); refazerCats(); carregar(cat, c && c.chave); zonear('canais'); sobre = true; desenharModo(); }
        } else if (k === 'voltar' || k === 'parar') sairCheia();
        return true;
      }
      if (k === 'voltar') {
        if (sobre) { sobre = false; desenharModo(); }
        else if (zona === 'canais') zonear('cats');
        else UI.ir('inicio');
        return true;
      }
      if (k === 'parar' && !cheia) { rep().parar(); return true; }
      if (zona === 'cats') {
        if (k === 'ok' || k === 'direita') escolherCat();
        else cats.tecla(k);
        return true;
      }
      if (k === 'ok') escolherCanal();
      else if (k === 'esquerda') zonear('cats');
      else if (k === 'direita') { if (lista.item()) { Acervo.favoritar(lista.item()); lista.refazer(); } }
      else lista.tecla(k);
      return true;
    },
    sair: function () { rep().ouvir(null); rep().parar(); Legendas.ligar(false); clearTimeout(tFaixa); clearTimeout(tNumero); clearTimeout(tCat); },
    voltar: function () { UI.ir('inicio'); }
  };
})();
