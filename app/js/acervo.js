/* Listas, categorias, busca, favoritos, recentes e progresso. As telas não sabem se a lista é M3U ou Xtream. */
var Acervo = (function () {
  'use strict';
  var BLOCO = 200, VALIDADE = 12 * 3600000, listas = null, lista = null, meta = null, canais = [], porGrupo = {}, fonte = null, ultima = null, liberado = false, atualizando = null;
  var VIVO = /^(https?:\/\/[^\/]+)\/(live\/)?([^\/]+)\/([^\/]+)\/(\d+)(\.ts|\.m3u8)?((?:\?.*)?)$/i;
  function todas() { if (!listas) listas = Memoria.local('listas', []); return listas; }
  function gravarListas() { Memoria.gravarLocal('listas', todas()); }
  function seis(n) { return ('00000' + n).slice(-6); }
  function pre(v, letra, cat) { return lista.id + '|' + v + '|' + letra + '|' + (cat === undefined ? '' : cat + '|'); }
  function ch(nome) { return nome + ':' + lista.id; }
  function ler(nome, padrao) { return Memoria.local(ch(nome), padrao); }

  /* ---- controle dos pais ---- */
  function travada(secao, nome) { return !liberado && !!Prefs.ler('senha') && Prefs.ler('travadas').indexOf(secao + '|' + Texto.norm(nome)) >= 0; }
  function visivel(i) { return !(i.grupos || [i.grupo || '']).some(function (g) { return travada(i.secao, g); }); }

  /* ---- canais na memória ---- */
  function numerar(l) {
    var usados = {}, prox = 1;
    l.forEach(function (c) { if (c.chno && !usados[c.chno]) { usados[c.chno] = 1; c.numero = c.chno; } else c.numero = 0; });
    l.forEach(function (c) { if (!c.numero) { while (usados[prox]) prox++; usados[prox] = 1; c.numero = prox; } delete c.chno; });
  }
  function indexar(l) {
    canais = l;
    porGrupo = {};
    l.forEach(function (c) { c.n = Nomes.palavras(c.nome); c.grupos.forEach(function (g) { (porGrupo['g|' + g] = porGrupo['g|' + g] || []).push(c); }); });
  }
  function gravarBlocos(v, letra, cat, itens) {
    var p = [], i;
    for (i = 0; i < itens.length; i += BLOCO) p.push(Memoria.por('itens', pre(v, letra, cat) + seis(i / BLOCO), itens.slice(i, i + BLOCO)));
    return Promise.all(p);
  }
  function juntar(blocos) { return [].concat.apply([], blocos); }

  /* ---- favoritos, recentes, progresso: guardam uma cópia do item ---- */
  function copia(i) {
    var r = {};
    ['secao', 'chave', 'xid', 'serieXid', 'nome', 'serie', 'grupos', 'grupo', 'cat', 'logo', 'numero', 'guiaId', 'agente', 'referer', 'drm', 'temporada', 'episodio', 'titulo', 'extensao', 'duracao', 'nota'].forEach(function (k) { if (i[k] !== undefined) r[k] = i[k]; });
    if (!i.xid && i.url) r.url = i.url;
    return r;
  }
  function renovarCopias(novos) {
    ['favoritos', 'recentes'].forEach(function (n) {
      var g = ler(n, {}), mudou = false;
      Object.keys(g).forEach(function (s) { g[s] = g[s].map(function (x) { var y = novos[x.chave]; if (!y || s === 'series' && !y.url) return x; mudou = true; return copia(y); }); });
      if (mudou) Memoria.gravarLocal(ch(n), g);
    });
    var p = ler('progresso', []), m = false;
    p.forEach(function (x) { if (novos[x.item.chave]) { x.item = copia(novos[x.item.chave]); m = true; } });
    if (m) Memoria.gravarLocal(ch('progresso'), p);
  }
  function chavesGuardadas() {
    var r = {};
    ['favoritos', 'recentes'].forEach(function (n) { var g = ler(n, {}); Object.keys(g).forEach(function (s) { g[s].forEach(function (x) { r[x.chave] = 1; }); }); });
    ler('progresso', []).forEach(function (x) { r[x.item.chave] = 1; });
    return r;
  }

  /* ---- leitura completa de um M3U ---- */
  function lerM3u(v, o, dono) {
    var cont = {}, novos = [], cats = { filmes: [], series: [] }, idx = { filmes: {}, series: {} }, guardadas = chavesGuardadas(), achadas = {}, rep = {}, guias = [], ultimoAviso = 0, totais = { canais: 0, filmes: 0, series: 0 };
    function cat(secao, nome) {
      var c = idx[secao]['g|' + nome];
      if (!c) { c = idx[secao]['g|' + nome] = { id: cats[secao].length, nome: nome, total: 0, buf: [], n: 0, series: {} }; cats[secao].push(c); }
      return c;
    }
    function descarregar(letra, c) { if (c.buf.length) { Memoria.por('itens', pre(v, letra, c.id) + seis(c.n++), c.buf); c.buf = []; } }
    var leitor = FonteM3u.criar({
      aoCabecalho: function (g) { guias = guias.concat(g); },
      aoItem: function (i) {
        var c, k, s, base;
        if (i.secao === 'canais') {
          base = (i.guiaId || '') + '|' + Texto.norm(i.nome);
          rep[base] = (rep[base] || 0) + 1;
          i.chave = 'c|' + base + '|' + rep[base];
          novos.push(i);
          totais.canais++;
        } else if (i.secao === 'filmes') {
          i.grupo = i.grupos[0]; delete i.grupos;
          i.chave = 'f|' + Texto.norm(i.nome) + '|' + FonteM3u.ultimo(i.url);
          c = cat('filmes', i.grupo); c.total++; c.buf.push(i); totais.filmes++;
          if (c.buf.length >= BLOCO) descarregar('f', c);
        } else {
          i.grupo = i.grupos[0]; delete i.grupos;
          k = Texto.norm(i.serie);
          i.chave = 'e|' + k + '|' + i.temporada + '|' + (i.episodio || FonteM3u.ultimo(i.url));
          c = cat('series', i.grupo);
          s = c.series['s|' + k];
          if (!s) { s = c.series['s|' + k] = { secao: 'series', chave: 's|' + k + '|' + Texto.norm(i.grupo), nome: i.serie, serie: i.serie, logo: i.logo, grupo: i.grupo, cat: c.id }; c.total++; totais.series++; }
          c.buf.push(i);
          if (c.buf.length >= BLOCO) descarregar('e', c);
        }
        if (guardadas[i.chave]) achadas[i.chave] = i;
      }
    });
    cont = Baixador.baixar(lista.url, { aoPedaco: function (t) {
      if (leitor.receber(t) === false) return false;
      if (o.aoProgresso && Date.now() - ultimoAviso > 200) { ultimoAviso = Date.now(); o.aoProgresso(totais); }
      return Memoria.folga();
    } });
    dono.cancelar = cont.cancelar;
    return cont.promessa.then(function (fim) {
      var r = leitor.terminar();
      if (!r.lista) throw Baixador.erro('nao-lista');
      if (r.hls && !totais.canais) {
        novos = [{ secao: 'canais', nome: lista.nome || Texto.servidor(lista.url), grupos: ['Outros'], url: lista.url, logo: '', chave: 'c|unico|1' }];
        totais.canais = 1;
      }
      if (!totais.canais && !totais.filmes && !totais.series) throw Baixador.erro('vazia');
      cats.filmes.forEach(function (c) { descarregar('f', c); });
      var p = cats.series.map(function (c) {
        descarregar('e', c);
        return gravarBlocos(v, 's', c.id, Object.keys(c.series).map(function (k) { return c.series[k]; }));
      });
      numerar(novos);
      p.push(gravarBlocos(v, 'c', 0, novos));
      function limpa(c) { return { id: c.id, nome: c.nome, total: c.total, em: Date.now() }; }
      return Promise.all(p).then(function () {
        renovarCopias(achadas);
        return { canais: novos, meta: { versao: v, tipo: 'm3u', em: Date.now(), cats: { filmes: cats.filmes.map(limpa), series: cats.series.map(limpa) }, totais: totais, guias: guias, grande: fim.limite, invalidos: r.invalidos, naoSuportados: r.naoSuportados } };
      });
    });
  }

  function lerXtream(v, o, dono) {
    var parado = false, m = { versao: v, tipo: 'xtream', em: Date.now(), cats: {}, totais: { canais: 0, filmes: null, series: null }, guias: [] }, nomes = {};
    dono.cancelar = function () { parado = true; };
    function seguir(x) { if (parado) throw Baixador.erro('cancelado'); return x; }
    function vod(secao) {
      return fonte.categorias(secao).then(function (c) { m.cats[secao] = c.map(function (x, i) { return { id: i, ext: x.ext, nome: x.nome, total: null, em: 0 }; }); }, function () { m.cats[secao] = []; });
    }
    return fonte.conta().then(seguir).then(function (c) {
      m.conta = c;
      if (c.vencida) { var e = Baixador.erro('vencida'); e.vence = c.vence; throw e; }
      if (!c.ok || c.bloqueada) throw Baixador.erro('http', 401);
      return fonte.categorias('canais');
    }).then(seguir).then(function (c) {
      c.forEach(function (x) { nomes['c' + x.ext] = x.nome; });
      return fonte.itens('canais');
    }).then(seguir).then(function (l) {
      l.forEach(function (c) { c.grupos = [nomes['c' + c.cat] || 'Outros']; delete c.cat; });
      numerar(l);
      m.totais.canais = l.length;
      if (o.aoProgresso) o.aoProgresso(m.totais);
      return vod('filmes').then(function () { return vod('series'); }).then(seguir).then(function () {
        if (!l.length && !m.cats.filmes.length && !m.cats.series.length) throw Baixador.erro('vazia');
        return gravarBlocos(v, 'c', 0, l);
      }).then(function () { return { canais: l, meta: m }; });
    });
  }

  function preparar(l) {
    lista = l;
    var a = FonteXtream.ler(l.url);
    fonte = a ? FonteXtream.criar(a) : null;
    ultima = null;
  }
  /* Lê a seção inteira, uma categoria por vez e aos poucos, para a tela não travar. Categoria que falha vai de novo ao fim da fila, uma vez. */
  function percorrerSecao(secao, primeira, ver, aoLer) {
    var ativo = true, fila = Acervo.categorias(secao).filter(function (c) { return !c.travada; }).map(function (c) { return c.id; }), total = fila.length, feitas = 0, falhas = 0, repetidas = {};
    if (primeira !== null && fila.indexOf(primeira) > 0) { fila.splice(fila.indexOf(primeira), 1); fila.unshift(primeira); }
    function passo() {
      if (!ativo) return;
      if (!fila.length) { if (!total) aoLer(0, 0, 0); return; }
      var id = fila.shift();
      Acervo.itens(secao, id).then(function (l) {
        var i = 0;
        (function parte() {
          if (!ativo) return;
          for (var ate = Math.min(l.length, i + 400); i < ate; i++) ver(l[i]);
          if (i < l.length) return void setTimeout(parte, 0);
          fim();
        })();
      }, function () { if (!repetidas['c' + id]) { repetidas['c' + id] = 1; fila.push(id); setTimeout(passo, 300); } else { falhas++; fim(); } });
    }
    function fim() { if (!ativo) return; feitas++; aoLer(feitas, total, falhas); setTimeout(passo, 0); }
    setTimeout(passo, 0);
    return { cancelar: function () { ativo = false; } };
  }
  function varrer() { /* apaga versões que sobraram de atualização interrompida */
    var pfx = lista.id + '|', atual = pfx + (meta ? meta.versao : '-') + '|', velhas = {};
    return Memoria.chaves('itens').then(function (k) {
      k.forEach(function (x) { if (x.indexOf(pfx) === 0 && x.indexOf(atual) !== 0) velhas[x.split('|').slice(0, 2).join('|') + '|'] = 1; });
      return Promise.all(Object.keys(velhas).map(function (p) { return Memoria.apagar('itens', p); }));
    });
  }

  return {
    listas: todas,
    atual: function () { return lista; },
    totais: function () { return meta ? meta.totais : { canais: 0, filmes: 0, series: 0 }; },
    tipo: function () { return meta ? meta.tipo : ''; },
    guias: function () { return meta ? meta.guias : []; },
    fonte: function () { return meta && meta.tipo === 'xtream' ? fonte : null; },
    em: function () { return meta ? meta.em : 0; },
    velha: function () { return !meta || Date.now() - meta.em > VALIDADE; },
    guardar: function (d) { /* cria ou edita */
      var l = todas().filter(function (x) { return x.id === d.id; })[0];
      if (!l) { l = { id: 'l' + Date.now().toString(36) }; todas().push(l); }
      l.nome = d.nome || Texto.servidor(d.url);
      l.url = d.url;
      gravarListas();
      return l;
    },
    /** RF47: lista que veio no pacote. Cada envio (em) vale uma vez. Devolve o id, ou '' se não há novidade. */
    receber: function (ini) {
      if (!ini || !ini.url) return '';
      var r = Memoria.local('envio', null), l;
      if (ini.em ? r && r.em === ini.em : todas().length) return '';
      l = Acervo.guardar({ id: r ? r.id : '', nome: ini.nome, url: ini.url });
      Memoria.gravarLocal('envio', { em: ini.em || 0, id: l.id });
      return l.id;
    },
    remover: function (id) {
      listas = todas().filter(function (l) { return l.id !== id; });
      gravarListas();
      ['favoritos', 'recentes', 'progresso'].forEach(function (n) { Memoria.gravarLocal(n + ':' + id, null); });
      if (lista && lista.id === id) { lista = meta = fonte = null; canais = []; porGrupo = {}; }
      return Promise.all([Memoria.apagar('itens', id + '|'), Memoria.apagar('guia', id + '|'), Memoria.apagar('meta', id)]);
    },
    /** Carrega a cópia guardada. Devolve false se não houver. */
    abrir: function (id) {
      var l = todas().filter(function (x) { return x.id === id; })[0];
      if (!l) return Promise.resolve(false);
      Acervo.cancelar();
      preparar(l);
      Prefs.gravar('listaAtual', id);
      meta = null; indexar([]);
      return Memoria.ler('meta', id).then(function (m) {
        if (!m) return false;
        return Memoria.todos('itens', pre(m.versao, 'c', 0)).then(function (b) {
          var c = juntar(b);
          if (c.length !== m.totais.canais) return false;
          meta = m; indexar(c);
          varrer();
          return true;
        });
      });
    },
    /** o: {aoProgresso, forcar}. A cópia anterior só sai quando a nova está inteira. */
    atualizar: function (o) {
      o = o || {};
      Acervo.cancelar();
      var dono = { cancelar: null, parado: false }, v = Date.now(), antes = meta, l = lista;
      atualizando = dono;
      var p = fonte ? lerXtream(v, o, dono).catch(function (e) {
        if (dono.parado || e.codigo === 'vencida' || e.codigo === 'cancelado' || (e.codigo === 'http' && /^(401|403)$/.test(e.http)) || e.codigo === 'vazia') throw e;
        Diario.anotar('lista', 'painel Xtream falhou (' + e.codigo + '), lendo o M3U');
        return lerM3u(v, o, dono);
      }) : lerM3u(v, o, dono);
      p = p.then(function (r) {
        if (dono.parado || lista !== l) throw Baixador.erro('cancelado');
        var a = antes && antes.totais.canais, n = r.meta.totais.canais;
        if (!o.forcar && a > 50 && n < a / 2) { var e = Baixador.erro('encolheu'); e.antes = a; e.depois = n; throw e; }
        return Memoria.por('meta', l.id, r.meta).then(function () {
          meta = r.meta; ultima = null; indexar(r.canais);
          Diario.anotar('lista', 'atualizada: ' + n + ' canais, por ' + (meta.tipo === 'xtream' ? 'Xtream' : 'M3U') + ' e ' + Baixador.caminho());
          return varrer().then(function () { return r.meta; });
        });
      }).then(function (x) { if (atualizando === dono) atualizando = null; return x; }, function (e) {
        if (atualizando === dono) atualizando = null;
        Diario.anotar('lista', 'falhou: ' + (e.codigo || e.message) + (e.http ? ' ' + e.http : ''));
        Memoria.apagar('itens', l.id + '|' + v + '|');
        throw e.codigo ? e : Baixador.erro('interno');
      });
      return { promessa: p, cancelar: function () { dono.parado = true; if (dono.cancelar) dono.cancelar(); } };
    },
    cancelar: function () { if (atualizando) { atualizando.parado = true; if (atualizando.cancelar) atualizando.cancelar(); atualizando = null; } },
    atualizando: function () { return !!atualizando; },

    /** [{id, nome, total, travada}] da lista, sem Favoritos e Recentes. */
    categorias: function (secao) {
      var r;
      if (!meta) return [];
      if (secao === 'canais') {
        r = Object.keys(porGrupo).map(function (k) { return { id: k, nome: k.slice(2), total: porGrupo[k].length }; });
      } else r = (meta.cats[secao] || []).map(function (c) { return { id: c.id, nome: c.nome, total: c.total }; });
      r.forEach(function (c) { c.travada = travada(secao, c.nome); });
      return r;
    },
    /** 'todos', 'fav', 'rec' ou o id da categoria. */
    canais: function (id) {
      if (id === 'fav') return Acervo.guardados('favoritos', 'canais');
      if (id === 'rec') return Acervo.guardados('recentes', 'canais');
      return (id === 'todos' ? canais : porGrupo[id] || []).filter(visivel);
    },
    canal: function (chave) { for (var i = 0; i < canais.length; i++) if (canais[i].chave === chave) return canais[i]; return null; },
    numero: function (n) { for (var i = 0; i < canais.length; i++) if (canais[i].numero === n) return visivel(canais[i]) ? canais[i] : null; return null; },
    itens: function (secao, id) {
      if (id === 'fav') return Promise.resolve(Acervo.guardados('favoritos', secao));
      if (id === 'rec') return Promise.resolve(Acervo.guardados('recentes', secao));
      var c = meta && meta.cats[secao][id], marca = secao + '|' + id, m = meta;
      if (!c) return Promise.resolve([]);
      if (ultima && ultima.marca === marca && ultima.m === m) return Promise.resolve(ultima.itens);
      function guardar(l) { l.forEach(function (i) { i.grupo = c.nome; }); if (meta === m) ultima = { marca: marca, m: m, itens: l }; return l; }
      function doDisco() { return Memoria.todos('itens', pre(m.versao, secao === 'series' ? 's' : 'f', id)).then(juntar); }
      if (m.tipo === 'm3u' || Date.now() - c.em < VALIDADE) return doDisco().then(guardar);
      return fonte.itens(secao, c.ext).then(function (l) {
        if (meta !== m) return l;
        c.em = Date.now(); c.total = l.length;
        return Memoria.apagar('itens', pre(m.versao, secao === 'series' ? 's' : 'f', id)).then(function () {
          return gravarBlocos(m.versao, secao === 'series' ? 's' : 'f', id, l);
        }).then(function () { Memoria.por('meta', lista.id, m); return guardar(l); });
      }, function (e) { return doDisco().then(function (l) { if (l.length) return guardar(l); throw e; }); });
    },
    /** Episódios em ordem e, no Xtream, a ficha. */
    serie: function (s) {
      function ordenar(e) { return e.sort(function (a, b) { return a.temporada - b.temporada || a.episodio - b.episodio; }); }
      if (s.xid) return fonte.serie(s).then(function (r) { r.episodios.forEach(function (e) { e.grupo = s.grupo; }); ordenar(r.episodios); return r; });
      var alvo = Texto.norm(s.serie), l = [], c = meta.cats.series.filter(function (x) { return x.nome === s.grupo; })[0], vistos = {};
      if (!c) return Promise.resolve({ info: {}, episodios: [] });
      return Memoria.percorrer('itens', pre(meta.versao, 'e', c.id), function (b) {
        b.forEach(function (e) { if (Texto.norm(e.serie) === alvo && !vistos[e.chave]) { vistos[e.chave] = 1; l.push(e); } });
      }).then(function () { return { info: {}, episodios: ordenar(l) }; });
    },
    filme: function (f) { return f.xid ? fonte.filme(f) : Promise.resolve({}); },
    buscarCanais: function (texto) {
      var q = Nomes.consulta(texto);
      return canais.filter(function (c) { return Nomes.nota(c.n, q) >= 0 && visivel(c); });
    },
    /** Filmes e séries: uma categoria por vez. aoAchar(lista, feitas, total, falhas). */
    buscar: function (secao, texto, aoAchar) {
      var q = Nomes.consulta(texto), r = [], ordem = 0, vistos = {};
      function ver(i) {
        var n = Nomes.nota(Nomes.palavras(i.nome), q);
        ordem++;
        if (n >= 0 && !vistos[i.chave]) { vistos[i.chave] = 1; r.push({ i: i, n: n, o: ordem }); }
      }
      if (!q.frase) return { cancelar: function () {} };
      return percorrerSecao(secao, null, ver, function (n, total, falhas) {
        r.sort(function (a, b) { return a.n - b.n || a.o - b.o; });
        if (r.length > 300) r.length = 300;
        aoAchar(r.map(function (x) { return x.i; }), n, total, falhas);
      });
    },
    /** RF48: aoAchar(lista) a cada categoria lida, a do próprio título primeiro. */
    semelhantes: function (item, aoAchar) {
      var eu = Nomes.titulo(item.nome), r = [], ordem = 0, vistos = {}, minha = Acervo.categorias(item.secao).filter(function (c) { return c.nome === item.grupo; })[0];
      vistos['t' + eu.limpo + eu.ano] = 1;
      function ver(i) {
        var t, p;
        if (i.chave === item.chave) return;
        t = Nomes.titulo(i.nome); p = Nomes.parecido(eu, t);
        ordem++;
        if (p >= 100 || i.grupo === item.grupo) r.push({ i: i, p: p, t: t.limpo + t.ano, a: eu.ano && t.ano ? Math.abs(eu.ano - t.ano) : 99, nota: i.nota || 0, o: ordem });
      }
      return percorrerSecao(item.secao, minha ? minha.id : null, ver, function () {
        var usados = {};
        r.sort(function (a, b) { return b.p - a.p || a.a - b.a || b.nota - a.nota || a.o - b.o; });
        r = r.filter(function (x) { var k = 't' + x.t; if (vistos[k] || usados[k]) return false; usados[k] = 1; return true; }).slice(0, 20);
        aoAchar(r.map(function (x) { return x.i; }));
      });
    },

    guardados: function (nome, secao) { return lista ? (ler(nome, {})[secao] || []).filter(visivel) : []; },
    favorito: function (i) { return (ler('favoritos', {})[i.secao] || []).some(function (x) { return x.chave === i.chave; }); },
    favoritar: function (i) {
      var g = ler('favoritos', {}), l = g[i.secao] || [], n = l.filter(function (x) { return x.chave !== i.chave; }), entrou = n.length === l.length;
      if (entrou) n.push(copia(i));
      g[i.secao] = n;
      Memoria.gravarLocal(ch('favoritos'), g);
      return entrou;
    },
    visto: function (i) { /* entra em Recentes */
      var g = ler('recentes', {}), l = (g[i.secao] || []).filter(function (x) { return x.chave !== i.chave; });
      l.unshift(copia(i));
      g[i.secao] = l.slice(0, 30);
      Memoria.gravarLocal(ch('recentes'), g);
    },
    progresso: function (i) { var p = ler('progresso', []).filter(function (x) { return x.item.chave === i.chave; })[0]; return p || null; },
    progressos: function () { var r = {}; ler('progresso', []).forEach(function (x) { r[x.item.chave] = x; }); return r; },
    gravarProgresso: function (i, pos, dur) {
      if (!(dur > 0)) return;
      var l = ler('progresso', []).filter(function (x) { return x.item.chave !== i.chave; });
      l.unshift({ item: copia(i), pos: pos, dur: dur, visto: pos >= dur * 0.95, em: Date.now() });
      Memoria.gravarLocal(ch('progresso'), l.slice(0, 500));
    },

    /** {url, formato, outro}. trocar pede o outro formato do canal ao vivo; outro diz se ele existe. */
    endereco: function (i, trocar) {
      var f, m, natural;
      if (i.xid && fonte) {
        if (i.secao !== 'canais') return { url: fonte.url(i), formato: '', outro: false };
        f = lista.formato || (meta && meta.conta && meta.conta.formato) || 'm3u8';
        if (trocar) f = f === 'ts' ? 'm3u8' : 'ts';
        return { url: fonte.url(i, f), formato: f, outro: true };
      }
      m = i.secao === 'canais' && VIVO.exec(i.url || '');
      if (!m) return { url: i.url, formato: '', outro: false };
      natural = (m[6] || '.ts').slice(1).toLowerCase();
      f = lista.formato || natural;
      if (trocar) f = f === 'ts' ? 'm3u8' : 'ts';
      return { url: f === natural ? i.url : m[1] + '/live/' + m[3] + '/' + m[4] + '/' + m[5] + '.' + f + m[7], formato: f, outro: true };
    },
    lembrarFormato: function (f) { if (lista && f && lista.formato !== f) { lista.formato = f; gravarListas(); Diario.anotar('formato', 'esta lista toca melhor em ' + f); } },
    conta: function () {
      if (!fonte) return Promise.resolve(null);
      return fonte.conta().then(function (c) { if (meta && meta.tipo === 'xtream') meta.conta = c; return c; });
    },
    liberar: function (sim) { liberado = sim; },
    liberado: function () { return liberado; },
    soltar: function () { ultima = null; }
  };
})();
if (typeof module !== 'undefined') module.exports = { Acervo: Acervo };
