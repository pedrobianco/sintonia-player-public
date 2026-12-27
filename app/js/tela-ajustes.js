/* Configurações, conta, controle dos pais e diagnóstico. */
(function () {
  'use strict';
  var el = UI.el, botao = UI.botao;
  function linha(a, b) { return el('div', { classe: 'par' }, el('span', { texto: a }), el('b', { texto: b })); }
  function sim(v) { return v ? 'sim' : 'não'; }
  function ficar(id) { UI.ir('ajustes', { foco: id }); }

  UI.telas.ajustes = {
    abrir: function (d) {
      function opcao(id, texto, acao) { return el('div', {}, botao(id, texto, acao)); }
      UI.mostrar(el('div', { classe: 'caixa' }, el('h1', { texto: 'Configurações' }),
        opcao('listas', 'Minhas listas', function () { UI.ir('listas'); }),
        opcao('tocando', 'Abrir já no último canal: ' + sim(Prefs.ler('abrirTocando')), function () { Prefs.gravar('abrirTocando', !Prefs.ler('abrirTocando')); ficar('tocando'); }),
        opcao('previa', 'Prévia na lista de canais: ' + sim(Prefs.ler('previa')), function () { Prefs.gravar('previa', !Prefs.ler('previa')); ficar('previa'); }),
        opcao('pais', 'Controle dos pais: ' + (Prefs.ler('senha') ? 'ligado' : 'desligado'), function () {
          if (Prefs.ler('senha')) UI.senha('Senha dos pais', function (v) { if (v === Prefs.ler('senha')) UI.ir('pais'); else UI.aviso('Senha errada.'); });
          else UI.senha('Crie uma senha de 4 números', function (v) { UI.senha('Repita a senha', function (w) { if (v !== w) return UI.aviso('As senhas são diferentes.'); Prefs.gravar('senha', v); UI.ir('pais'); }); });
        }),
        opcao('diag', 'Diagnóstico', function () { UI.ir('diagnostico'); }),
        opcao('apagar', 'Apagar todos os dados', function () {
          UI.perguntar('Apagar tudo?', 'Listas, favoritos e histórico saem desta TV.', [{ texto: 'Cancelar' }, { texto: 'Apagar', acao: function () { Acervo.cancelar(); Memoria.zerar().then(function () { location.reload(); }); } }]);
        }), el('p', { classe: 'fraco', texto: 'Sintonia Player ' + window.VERSAO })));
      UI.focar(d.foco || null);
    },
    voltar: function () { UI.ir('inicio'); }
  };

  UI.telas.conta = {
    abrir: function () {
      var c = el('div', {}, el('p', { classe: 'fraco', texto: 'Consultando…' }));
      UI.mostrar(el('div', { classe: 'caixa' }, el('h1', { texto: 'Conta' }), c, botao('voltar', 'Voltar', function () { UI.ir('inicio'); }, 'principal')));
      UI.focar(null);
      Acervo.conta().then(function (x) {
        if (!UI.naTela('conta')) return;
        c.innerHTML = '';
        [linha('Lista', Acervo.atual().nome), linha('Servidor', Texto.servidor(Acervo.atual().url)), linha('Situação', x.vencida ? 'Vencida' : x.ok && !x.bloqueada ? 'Ativa' : 'Recusada pelo servidor'), linha('Validade', x.vence ? new Date(x.vence).toLocaleDateString('pt-BR') : 'Sem data'),
          linha('Conexões', x.emUso + ' em uso, ' + (x.limite || 'sem limite informado') + (x.limite ? ' permitidas' : ''))].forEach(function (l) { c.appendChild(l); });
      }, function (e) { if (UI.naTela('conta')) c.firstChild.textContent = Erros.lista(e).titulo + '.'; });
    },
    voltar: function () { UI.ir('inicio'); }
  };

  var lp;
  UI.telas.pais = {
    abrir: function () {
      Acervo.liberar(true);
      var l = [];
      [['canais', 'Canais'], ['filmes', 'Filmes'], ['series', 'Séries']].forEach(function (s) { Acervo.categorias(s[0]).forEach(function (c) { l.push({ k: s[0] + '|' + Texto.norm(c.nome), nome: s[1] + ': ' + c.nome }); }); });
      lp = criarLista({ classe: 'eps', linhas: 9, largura: 1200, altura: 74, montar: function () { var c = el('div', { classe: 'ep' }); c.t = el('span'); c.v = el('i'); c.appendChild(c.t); c.appendChild(c.v); return c; },
        preencher: function (c, x) { c.t.textContent = x.nome; c.v.textContent = Prefs.ler('travadas').indexOf(x.k) >= 0 ? 'Travada' : ''; } });
      UI.mostrar(el('div', { classe: 'caixa' }, el('h1', { texto: 'Controle dos pais' }), el('p', { classe: 'fraco', texto: 'OK trava ou destrava a categoria. A seta direita desliga o controle.' }), lp.caixa));
      lp.por(l, 0); lp.ativar(true);
    },
    tecla: function (k) {
      if (k === 'voltar') return false;
      if (k === 'ok' && lp.item()) { var t = Prefs.ler('travadas').slice(), i = t.indexOf(lp.item().k); if (i < 0) t.push(lp.item().k); else t.splice(i, 1); Prefs.gravar('travadas', t); lp.refazer(); }
      else if (k === 'direita') UI.perguntar('Desligar o controle dos pais?', '', [{ texto: 'Cancelar' }, { texto: 'Desligar', acao: function () { Prefs.gravar('senha', ''); Prefs.gravar('travadas', []); UI.ir('ajustes'); } }]);
      else lp.tecla(k);
      return true;
    },
    sair: function () { Acervo.liberar(false); Acervo.soltar(); },
    voltar: function () { UI.ir('ajustes', { foco: 'pais' }); }
  };

  UI.telas.diagnostico = {
    abrir: function () {
      var m = Saude.memoria(), t = Diario.travas(), a = window.APARELHO || {}, cr = (/Chrom[a-z]*\/(\d+)/.exec(navigator.userAgent) || [])[1];
      UI.mostrar(el('div', { classe: 'diag' }, el('h2', { texto: 'Diagnóstico' }), el('div', { classe: 'colunas' }, el('div', {},
        linha('App', window.VERSAO), linha('TV', (a.modelo || '?') + ', Tizen ' + (a.tizen || '?')), linha('Navegador', 'Chromium ' + (cr || '?')), linha('Rede', Rede.ligada() ? 'ligada' : 'sem conexão'),
        linha('Lista', (Acervo.tipo() || '-') + ', por ' + (Baixador.caminho() || 'cópia guardada')), linha('Formato dos canais', (Acervo.atual() && Acervo.atual().formato) || 'padrão da lista'),
        linha('Memória', m ? Math.round(m.usada / 1048576) + ' de ' + Math.round(m.teto / 1048576) + ' MB' : 'a TV não informa'), linha('Ligado há', Math.round(Saude.ligadoHa() / 60000) + ' min'),
        el('h3', { texto: 'Travamentos: ' + t.length }), t.slice(0, 6).map(function (x) { return linha(Texto.hora(x.em) + ' ' + x.nome, x.causa + (x.voltou === null ? ', não voltou' : ', voltou em ' + Math.round(x.voltou / 1000) + ' s')); })),
      el('div', {}, el('h3', { texto: 'Últimos eventos' }), Diario.eventos().slice(0, 16).map(function (e) { return el('p', { classe: 'evento', texto: Texto.hora(e.em) + '  ' + e.tipo + ': ' + e.detalhe }); }))),
      botao('voltar', 'Voltar', function () { UI.ir('ajustes', { foco: 'diag' }); }, 'principal')));
      UI.focar(null);
    },
    voltar: function () { UI.ir('ajustes', { foco: 'diag' }); }
  };
})();
