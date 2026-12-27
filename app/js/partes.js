/* Peças usadas em mais de uma tela: colunas de categorias, mensagens e opções do vídeo. */
var Partes = (function () {
  'use strict';
  var el = UI.el;
  var MODOS = [['LETTER_BOX', 'Ajustar'], ['FULL_SCREEN', 'Preencher']];
  return {
    /** Linhas da coluna esquerda. */
    categorias: function (secao) {
      var r = [{ id: 'busca', nome: secao === 'canais' ? 'Buscar canal' : 'Buscar' }];
      if (secao === 'canais') r.push({ id: 'todos', nome: 'Todos', total: Acervo.canais('todos').length });
      r.push({ id: 'fav', nome: 'Favoritos', total: Acervo.guardados('favoritos', secao).length }, { id: 'rec', nome: 'Recentes' });
      return r.concat(Acervo.categorias(secao));
    },
    listaCategorias: function (linhas, aoFocar) {
      return criarLista({ classe: 'cats', linhas: linhas, largura: 380, altura: 68, aoFocar: aoFocar,
        montar: function () { var c = el('div', { classe: 'cat' }); c.a = el('b'); c.t = el('small'); c.appendChild(c.a); c.appendChild(c.t); return c; },
        preencher: function (c, x) { c.a.textContent = x.nome; c.t.textContent = x.travada ? 'senha' : x.total === null || x.total === undefined ? '' : Texto.mil(x.total); } });
    },
    /** Pede a senha dos pais e libera até o app sair da tela. */
    destravar: function (pronto) {
      UI.senha('Senha dos pais', function (v) { if (v === Prefs.ler('senha')) { Acervo.liberar(true); pronto(); } else UI.aviso('Senha errada.'); });
    },
    /** Texto do estado do vídeo, ou '' quando está tudo bem. */
    mensagem: function (s, vivo) {
      if (s.estado === 'abrindo') return 'Abrindo…';
      if (s.estado === 'esperando') return 'Carregando…';
      if (s.estado === 'reconectando') return s.causa === 'internet' ? 'A TV está sem internet. Volta sozinho quando ela retornar.' : 'Reconectando…' + (s.causa ? ' (problema: ' + s.causa + ')' : '');
      if (s.estado === 'falhou') return (Erros.video[s.erro] || Erros.video.conexao).join(': ').replace(/^(E\d+): (.*)$/, '$2 [$1]') + '\nOK tenta de novo.' + (vivo ? ' CH+ vai ao próximo.' : '');
      return '';
    },
    modoDe: function (item) { return Prefs.ler('telas')[item.chave] ? 'FULL_SCREEN' : 'LETTER_BOX'; },
    opcoes: function (rep, legendas, mudou) {
      var i = rep.item(), s, faixas, textos, modo;
      if (!i) return;
      faixas = Player.faixas('AUDIO'); textos = Player.faixas('TEXT'); modo = Partes.modoDe(i);
      s = [{ texto: 'Recarregar', acao: function () { rep.recarregar(); } },
        { texto: Acervo.favorito(i) ? 'Tirar dos favoritos' : 'Favoritar', acao: function () { UI.aviso(Acervo.favoritar(i) ? 'Nos favoritos.' : 'Fora dos favoritos.'); if (mudou) mudou(); } },
        { texto: 'Tela: ' + (modo === 'FULL_SCREEN' ? 'preencher' : 'ajustar'), acao: function () {
          var t = Prefs.ler('telas'); if (t[i.chave]) delete t[i.chave]; else t[i.chave] = 1;
          Prefs.gravar('telas', t); Player.modo(Partes.modoDe(i)); UI.aviso('Tela: ' + (t[i.chave] ? MODOS[1] : MODOS[0])[1].toLowerCase());
        } }];
      if (faixas.length > 1) s.push({ texto: 'Áudio', acao: function () { UI.opcoes('Áudio', faixas.map(function (f) { return { texto: f.nome, acao: function () { Player.escolher('AUDIO', f.indice); } }; })); } });
      if (textos.length) s.push({ texto: 'Legenda', acao: function () {
        UI.opcoes('Legenda', [{ texto: 'Desligada', acao: function () { legendas.ligar(false); } }].concat(textos.map(function (f) { return { texto: f.nome, acao: function () { Player.escolher('TEXT', f.indice); legendas.ligar(true); } }; })));
      } });
      UI.opcoes(i.nome, s);
    }
  };
})();

/* Legenda entregue pelo AVPlay. Começa desligada a cada vídeo. */
var Legendas = (function () {
  'use strict';
  var on = false, t = 0;
  function por(s) { document.getElementById('legenda').textContent = s; }
  return {
    ligar: function (s) { on = s; if (!s) por(''); },
    receber: function (s, ms) {
      if (!on) return;
      por(s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ''));
      clearTimeout(t);
      if (ms > 0) t = setTimeout(function () { por(''); }, ms);
    }
  };
})();
