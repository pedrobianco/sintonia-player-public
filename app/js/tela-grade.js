/* RF33 e RF34: capas de filmes e séries, ficha do filme e episódios. */
(function () {
  'use strict';
  var el = UI.el, botao = UI.botao, NOMES = { filmes: 'Filmes', series: 'Séries' };
  var lembra = { filmes: { cat: null, i: 0, busca: '' }, series: { cat: null, i: 0, busca: '' } };
  var secao, m, cats, grade, zona, titulo, vazio, moveu = false, vez = 0, tarefa = null, tCat = 0;

  function zonear(z) { zona = z; cats.ativar(z === 'cats'); grade.ativar(z === 'grade'); }
  function dizer(l) {
    var c = cats.item();
    vazio.textContent = l.length ? '' : m.cat === 'busca' ? 'Nada encontrado para "' + m.busca + '".' : m.cat === 'fav' ? 'Nenhum favorito ainda.' : m.cat === 'rec' ? 'Nada visto ainda.' : 'Categoria vazia.';
    titulo.textContent = m.cat === 'busca' ? 'Busca: ' + m.busca : c ? c.nome : '';
  }
  function carregar(id, i, depois) {
    var minha = ++vez;
    if (tarefa) tarefa.cancelar();
    tarefa = null;
    var alvo = i ? m.chave : null;
    m.cat = id; m.i = i || 0; moveu = false;
    grade.por([], 0);
    vazio.textContent = 'Carregando…';
    if (id === 'busca') {
      titulo.textContent = 'Busca: ' + m.busca;
      tarefa = Acervo.buscar(secao, m.busca, function (l, n, t, falhas) {
        if (minha !== vez) return;
        /* Os resultados mudam de lugar conforme chegam: o foco segue o título, não a posição. */
        var tinha = grade.itens().length, chave = moveu && grade.item() ? grade.item().chave : alvo, k = 0, x;
        for (x = 0; chave && x < l.length; x++) if (l[x].chave === chave) { k = x; break; }
        grade.por(l, k); m.i = k;
        if (n < t) vazio.textContent = l.length ? '' : 'Procurando… ' + n + ' de ' + t + ' categorias'; else dizer(l);
        if (n < t) titulo.textContent = 'Busca: ' + m.busca + ' (' + n + ' de ' + t + ' categorias)';
        else if (falhas) titulo.textContent += ' (' + falhas + (falhas > 1 ? ' categorias não responderam)' : ' categoria não respondeu)');
        if (!tinha && l.length && depois) depois();
      });
      return;
    }
    Acervo.itens(secao, id).then(function (l) { if (minha !== vez) return; grade.por(l, m.i); dizer(l); if (l.length && depois) depois(); },
      function (e) { if (minha === vez) { vazio.textContent = Erros.lista(e).titulo + '. Aperte OK na categoria para tentar de novo.'; } });
  }
  function refazerCats() { var l = Partes.categorias(secao), i = 0; l.forEach(function (c, k) { if (c.id === m.cat) i = k; }); cats.por(l, i); }
  function entrar() { zonear('grade'); }
  function escolherCat() {
    var c = cats.item();
    clearTimeout(tCat);
    if (c.id === 'busca') return UI.digitar('Buscar em ' + NOMES[secao], m.busca, function (v) { if (v) { m.busca = v; carregar('busca', 0, entrar); } });
    if (c.travada) return Partes.destravar(function () { m.cat = c.id; refazerCats(); carregar(c.id, 0, entrar); });
    if (m.cat === c.id && grade.itens().length) return entrar();
    carregar(c.id, 0, entrar);
  }

  UI.telas.grade = {
    abrir: function (d) {
      secao = d.secao; m = lembra[secao];
      cats = Partes.listaCategorias(13, function (c) { clearTimeout(tCat); if (c.id !== 'busca' && !c.travada) tCat = UI.depois(600, function () { if (zona === 'cats') carregar(c.id); }); });
      grade = criarLista({ classe: 'capas', colunas: 6, linhas: 2, largura: 232, altura: 430, aoFocar: function (x, i) { m.i = i; moveu = true; },
        montar: function () { var c = el('div', { classe: 'capa' }); c.im = Capas.criar(); c.a = el('b'); c.p = el('i', { classe: 'barra' }); c.appendChild(c.im); c.appendChild(c.a); c.im.appendChild(c.p); return c; },
        preencher: function (c, x) { var p = Acervo.progresso(x); c.a.textContent = x.nome; c.p.style.width = p ? Math.min(100, p.pos / p.dur * 100) + '%' : '0'; Capas.por(c.im, x.logo, x.nome, true); } });
      titulo = el('span', { classe: 'fraco' }); vazio = el('p', { classe: 'vazio fraco' });
      UI.mostrar(el('div', { classe: 'telagrade' }, el('div', { classe: 'topo' }, el('strong', { texto: NOMES[secao] }), titulo), el('div', { classe: 'col1' }, cats.caixa), el('div', { classe: 'col2' }, grade.caixa, vazio)));
      var l = Partes.categorias(secao), livre = l.filter(function (c) { return !c.travada && typeof c.id === 'number'; })[0];
      if (m.lista !== Acervo.em() || !l.some(function (c) { return c.id === m.cat && !c.travada; })) { m.cat = livre ? livre.id : 'fav'; m.i = 0; }
      m.lista = Acervo.em();
      refazerCats();
      zonear('cats');
      carregar(m.cat, m.i, d.voltou ? entrar : null);
    },
    tecla: function (k) {
      if (k === 'voltar') { if (zona === 'grade') zonear('cats'); else UI.ir('inicio'); return true; }
      if (zona === 'cats') { if (k === 'ok' || k === 'direita') escolherCat(); else cats.tecla(k); return true; }
      if (k === 'ok') { if (grade.item()) { m.chave = grade.item().chave; UI.ir(secao === 'filmes' ? 'filme' : 'serie', { item: grade.item() }); } }
      else if (!grade.tecla(k) && k === 'esquerda') zonear('cats');
      return true;
    },
    sair: function () { vez++; if (tarefa) tarefa.cancelar(); tarefa = null; clearTimeout(tCat); if (m.cat !== 'busca') Acervo.soltar(); },
    voltar: function () { UI.ir('inicio'); }
  };

  function linhaInfo(i) { return [i.ano, i.genero, i.nota ? 'Nota ' + i.nota : '', i.duracao ? Math.round(i.duracao / 60000) + ' min' : ''].filter(Boolean).join('  ·  '); }
  function voltarGrade(s) { UI.ir('grade', { secao: s, voltou: true }); }

  /* RF48: fileira de títulos parecidos, no pé da ficha. */
  function criarSemelhantes(d, tela, aoTer) {
    var tarefa = null, nome = el('h3', { texto: 'Semelhantes' }), no = el('div', { classe: 'semelhantes' }, nome), ativa = false, moveu = false;
    var l = criarLista({ classe: 'minis', colunas: 10, linhas: 1, largura: 174, altura: 272, aoFocar: function () { moveu = true; dizer(); },
      montar: function () { var c = el('div', { classe: 'mini' }); c.im = Capas.criar(); c.a = el('b'); c.appendChild(c.im); c.appendChild(c.a); return c; },
      preencher: function (c, x) { c.a.textContent = x.nome; Capas.por(c.im, x.logo, x.nome, true); } });
    function dizer() { nome.textContent = 'Semelhantes' + (ativa && l.item() ? ':  ' + l.item().nome : ''); }
    no.appendChild(l.caixa);
    no.style.display = 'none';
    return {
      no: no,
      procurar: function () {
        if (tarefa) return;
        tarefa = Acervo.semelhantes(d.item, function (r) {
          var chave = moveu && l.item() ? l.item().chave : null, k = 0, x, antes = l.itens();
          if (r.length === antes.length && r.every(function (y, n) { return y.chave === antes[n].chave; })) return;
          for (x = 0; chave && x < r.length; x++) if (r[x].chave === chave) { k = x; break; }
          l.por(r, k);
          dizer();
          no.style.display = r.length ? '' : 'none';
          if (aoTer && r.length) aoTer();
        });
      },
      parar: function () { if (tarefa) tarefa.cancelar(); },
      ativa: function () { return ativa; },
      entrar: function () { if (!l.itens().length) return false; ativa = true; if (UI.foco()) UI.foco().classList.remove('on'); l.ativar(true); dizer(); return true; },
      sair: function () { ativa = false; l.ativar(false); dizer(); },
      /** false quando a tecla sai da fileira por cima. */
      tecla: function (k) {
        if (k === 'cima' && l.indice() < 10) return false;
        if (k === 'ok') UI.ir(tela, { item: l.item(), anterior: d });
        else l.tecla(k);
        return true;
      }
    };
  }
  function voltarFicha(d, tela, s) { if (d && d.anterior) UI.ir(tela, d.anterior); else voltarGrade(s); }

  var sem = null, dFilme = null;
  UI.telas.filme = {
    abrir: function (d) {
      var f = d.item, p = Acervo.progresso(f), im = Capas.criar('grande'), info = el('p', { classe: 'fraco' }), sin = el('p', { classe: 'sinopse' }), elenco = el('p', { classe: 'fraco elenco' }), fav;
      function assistir(pos) { UI.ir('video', { item: f, pos: pos, origem: 'filme', dados: d }); }
      fav = botao('fav', '', function () { Acervo.favoritar(f); rotulo(); });
      function rotulo() { fav.textContent = Acervo.favorito(f) ? '★ Favorito' : '☆ Favoritar'; }
      rotulo();
      dFilme = d; sem = criarSemelhantes(d, 'filme');
      var minha = sem;
      UI.mostrar(el('div', { classe: 'ficha filme' }, im, el('div', { classe: 'dados' }, el('h1', { texto: f.nome }), info, sin, elenco, el('div', {},
        p && !p.visto && p.pos > 30000 ? [botao('cont', 'Continuar de ' + Texto.tempo(p.pos), function () { assistir(p.pos); }, 'principal'), botao('zero', 'Do começo', function () { assistir(0); })] : botao('cont', 'Assistir', function () { assistir(0); }, 'principal'), fav)), sem.no));
      Capas.por(im, f.logo, f.nome, true);
      UI.focar('cont');
      Acervo.filme(f).then(function (i) { if (!UI.naTela('filme')) return; info.textContent = linhaInfo(i); sin.textContent = i.sinopse || ''; elenco.textContent = i.elenco ? 'Com ' + i.elenco : ''; }, function () { /* a ficha é um extra */ }).then(function () { if (UI.naTela('filme') && sem === minha) minha.procurar(); });
    },
    tecla: function (k) {
      if (k === 'voltar' || !sem) return false;
      if (sem.ativa()) { if (!sem.tecla(k)) { sem.sair(); UI.focar('cont'); } return true; }
      return k === 'baixo' && sem.entrar();
    },
    sair: function () { if (sem) sem.parar(); sem = null; },
    voltar: function () { voltarFicha(dFilme, 'filme', 'filmes'); }
  };

  var sl, sz, temps, eps, tAtual, serie, semS = null, dSerie = null;
  function mostrarTemporada(t, i) {
    tAtual = t;
    var l = eps.filter(function (e) { return e.temporada === t; });
    Array.prototype.forEach.call(document.querySelectorAll('.temps .b'), function (b) { b.classList.toggle('marcado', b.id === 't' + t); });
    sl.vistos = Acervo.progressos();
    sl.por(l, i || 0);
  }
  function zonaSerie(z) { if (semS) semS.sair(); sz = z; sl.ativar(z === 'eps'); if (z === 'eps') { if (UI.foco()) UI.foco().classList.remove('on'); } else { UI.focar(z === 'temps' ? 't' + tAtual : 'fav'); verBotao(); } }
  /* Muitas temporadas não cabem na largura: a linha acompanha o foco. */
  function verBotao() { var b = UI.foco(); if (b && b.parentNode.className === 'temps') b.parentNode.scrollLeft = Math.max(0, b.offsetLeft - 600); }
  UI.telas.serie = {
    abrir: function (d) {
      var s = serie = d.item, im = Capas.criar('grande'), info = el('p', { classe: 'fraco' }), sin = el('p', { classe: 'sinopse curta' }), linha = el('div', { classe: 'temps' }), aviso = el('p', { classe: 'fraco', texto: 'Carregando episódios…' }), fav, eu = this;
      eps = []; sz = 'temps'; tAtual = null;
      var atalho = botao('sem', 'Semelhantes', function () { minha.entrar(); });
      atalho.style.display = 'none';
      fav = botao('fav', '', function () { Acervo.favoritar(s); rotulo(); });
      function rotulo() { fav.textContent = Acervo.favorito(s) ? '★ Favorito' : '☆ Favoritar'; }
      rotulo();
      sl = criarLista({ classe: 'eps', linhas: 4, largura: 1200, altura: 78,
        montar: function () { var c = el('div', { classe: 'ep' }); c.a = el('b'); c.t = el('span'); c.v = el('i'); c.appendChild(c.a); c.appendChild(c.t); c.appendChild(c.v); return c; },
        preencher: function (c, e) { var p = sl.vistos && sl.vistos[e.chave]; c.a.textContent = e.episodio || '•'; c.t.textContent = e.titulo && Texto.norm(e.titulo) !== Texto.norm(s.nome) ? e.titulo : 'Episódio ' + (e.episodio || ''); c.v.textContent = p ? (p.visto ? '✓ Visto' : Math.round(p.pos / p.dur * 100) + '%') : ''; } });
      sl.vistos = {};
      dSerie = d; semS = criarSemelhantes(d, 'serie', function () { atalho.style.display = ''; });
      var minha = semS;
      UI.mostrar(el('div', { classe: 'ficha serie' }, im, el('div', { classe: 'dados' }, el('h1', { texto: s.nome }), info, sin, linha, aviso, sl.caixa), semS.no));
      Capas.por(im, s.logo, s.nome, true);
      linha.appendChild(fav);
      linha.appendChild(atalho); /* sem descer por todos os episódios */
      UI.focar('fav');
      Acervo.serie(s).then(function (r) {
        if (!UI.naTela('serie') || serie !== s) return;
        eps = r.episodios; info.textContent = linhaInfo(r.info); sin.textContent = r.info.sinopse || '';
        aviso.textContent = eps.length ? '' : 'Nenhum episódio encontrado.';
        if (!eps.length) return;
        temps = eps.map(function (e) { return e.temporada; }).filter(function (t, i, l) { return l.indexOf(t) === i; });
        temps.forEach(function (t) { linha.appendChild(botao('t' + t, 'Temporada ' + t, function () { zonaSerie('eps'); })); });
        var v = Acervo.progressos(), alvo = eps[0], melhor = 0;
        eps.forEach(function (e, i) { var p = v[e.chave]; if (p && p.em > melhor) { melhor = p.em; alvo = p.visto && eps[i + 1] ? eps[i + 1] : e; } });
        mostrarTemporada(alvo.temporada, eps.filter(function (e) { return e.temporada === alvo.temporada; }).indexOf(alvo));
        zonaSerie('eps');
      }, function (e) { if (UI.naTela('serie')) aviso.textContent = Erros.lista(e).titulo + '. Volte e tente de novo.'; }).then(function () { if (UI.naTela('serie') && semS === minha) minha.procurar(); });
      eu.d = d;
    },
    tecla: function (k) {
      if (k === 'voltar') return false;
      if (semS && semS.ativa()) { if (!semS.tecla(k)) { if (eps.length) zonaSerie('eps'); else { semS.sair(); UI.focar('fav'); } } return true; }
      if (!eps.length) return k === 'baixo' && !!semS && semS.entrar();
      if (sz === 'eps') {
        if (k === 'ok') { var e = sl.item(), p = Acervo.progresso(e); UI.ir('video', { item: e, pos: p && !p.visto ? p.pos : 0, episodios: eps, origem: 'serie', dados: this.d }); }
        else if (k === 'cima' && sl.indice() === 0) zonaSerie('temps');
        else if (k === 'direita' || k === 'esquerda') { var n = temps.indexOf(tAtual) + (k === 'direita' ? 1 : -1); if (temps[n] !== undefined) mostrarTemporada(temps[n]); }
        else if (k === 'baixo' && sl.indice() === sl.itens().length - 1) { if (semS && semS.entrar()) sl.ativar(false); }
        else sl.tecla(k);
        return true;
      }
      if (k === 'baixo') { zonaSerie('eps'); return true; }
      if (k === 'esquerda' || k === 'direita') {
        UI.mover(k);
        verBotao();
        var id = UI.foco().id;
        if (id.charAt(0) === 't') mostrarTemporada(+id.slice(1));
        return true;
      }
      return false;
    },
    sair: function () { if (semS) semS.parar(); semS = null; },
    voltar: function () { voltarFicha(dSerie, 'serie', 'series'); }
  };
})();
