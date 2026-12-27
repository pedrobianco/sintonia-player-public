/* Cadastro, carga, erros e troca de listas. */
(function () {
  'use strict';
  var el = UI.el, botao = UI.botao;

  UI.telas.cadastro = {
    /* d: {id, voltar} */
    abrir: function (d) {
      var l = Acervo.listas().filter(function (x) { return x.id === d.id; })[0], eu = this;
      this.d = d;
      this.xtream = d.xtream !== undefined ? d.xtream : !l || !!FonteXtream.ler(l.url);
      var a = l && FonteXtream.ler(l.url), corpo;
      this.v = { nome: UI.campo('nome', 'Nome (opcional)', l && l.nome) };
      if (this.xtream) {
        this.v.servidor = UI.campo('servidor', 'Servidor, por exemplo http://servidor.com:80', a && a.base, 'url');
        this.v.u = UI.campo('u', 'Usuário', a && a.u);
        this.v.s = UI.campo('s', 'Senha', a && a.s);
        corpo = [this.v.servidor, this.v.u, this.v.s];
      } else {
        this.v.url = UI.campo('url', 'Endereço da lista (M3U)', l && l.url, 'url');
        corpo = [this.v.url];
      }
      UI.mostrar(el('div', { classe: 'caixa' }, el('h1', { texto: l ? 'Editar lista' : 'Adicionar lista' }),
        el('div', {}, botao('mx', 'Servidor, usuário e senha', function () { eu.trocar(true); }, this.xtream ? 'marcado' : ''), botao('mu', 'Endereço M3U', function () { eu.trocar(false); }, this.xtream ? '' : 'marcado')),
        corpo, this.v.nome, el('p', { id: 'dica', classe: 'fraco', texto: 'Dá para digitar pelo celular, no app SmartThings. O endereço fica só nesta TV.' }),
        el('div', {}, botao('salvar', 'Salvar e carregar', function () { eu.salvar(); }, 'principal'), Acervo.listas().length ? botao('cancelar', 'Cancelar', function () { eu.voltar(); }) : null)));
      UI.focar(d.foco || corpo[0]);
    },
    trocar: function (x) { this.abrir({ id: this.d.id, voltar: this.d.voltar, xtream: x, foco: x ? 'mx' : 'mu' }); },
    salvar: function () {
      var v = this.v, url, d = this.d;
      function falta(t, id) { document.getElementById('dica').textContent = t; document.getElementById('dica').className = 'alerta'; UI.focar(id); }
      if (this.xtream) {
        var s = Texto.endereco(v.servidor.value), pronto = FonteXtream.ler(s);
        if (!s) return falta('Falta o servidor.', 'servidor');
        if (!pronto && (!v.u.value.trim() || !v.s.value.trim())) return falta('Faltam o usuário e a senha.', v.u.value.trim() ? 's' : 'u');
        url = pronto ? s : FonteXtream.montar(s.replace(/\/(player_api|get|xmltv)\.php.*$/i, ''), v.u.value.trim(), v.s.value.trim());
      } else {
        url = Texto.endereco(v.url.value);
        if (!url) return falta('O endereço não parece válido. Exemplo: http://servidor.com/lista.m3u', 'url');
      }
      UI.ir('carregando', { id: Acervo.guardar({ id: d.id, nome: v.nome.value.trim(), url: url }).id });
    },
    voltar: function () { if (Acervo.listas().length) UI.ir(this.d.voltar || 'listas'); else UI.confirmarSaida(); }
  };

  /* d: {id, forcar}. Abre a cópia, se houver, e baixa a lista inteira. */
  UI.telas.carregando = {
    abrir: function (d) {
      var eu = this, texto = el('p', { classe: 'grande', texto: 'Conectando…' }), l = Acervo.listas().filter(function (x) { return x.id === d.id; })[0];
      UI.mostrar(el('div', { classe: 'centro' }, el('div', { classe: 'sinal' }), el('h2', { texto: 'Carregando ' + l.nome }), texto, botao('cancelar', 'Cancelar', function () { eu.voltar(); })));
      UI.focar(null);
      this.vez = {};
      var vez = this.vez;
      Acervo.abrir(d.id).then(function (tem) {
        if (vez !== eu.vez) return;
        eu.tem = tem;
        return Acervo.atualizar({ forcar: d.forcar, aoProgresso: function (t) {
          texto.textContent = Texto.mil(t.canais) + ' canais' + (t.filmes ? ', ' + Texto.mil(t.filmes) + ' filmes' : '') + (t.series ? ', ' + Texto.mil(t.series) + ' séries' : '');
        } }).promessa.then(function (m) {
          if (vez !== eu.vez) return;
          if (m.grande) UI.aviso('A lista passa de 100 MB. Só o começo foi carregado.');
          else if (Memoria.semEspaco()) UI.aviso('A TV está sem espaço para guardar a lista. Ela será baixada de novo na próxima vez.');
          UI.ir('inicio');
        }, function (e) { if (vez === eu.vez) UI.ir('erro', { erro: e, id: d.id, tem: tem }); });
      });
    },
    sair: function () { this.vez = null; },
    voltar: function () { Acervo.cancelar(); UI.ir(this.tem ? 'inicio' : 'listas'); }
  };

  UI.telas.erro = {
    abrir: function (d) {
      var m = Erros.lista(d.erro);
      this.tem = d.tem;
      UI.mostrar(el('div', { classe: 'caixa' }, el('h1', { texto: m.titulo }), el('p', { classe: 'grande', texto: m.texto }), el('p', { classe: 'fraco', texto: m.id }), el('div', {},
        botao('denovo', 'Tentar de novo', function () { UI.ir('carregando', { id: d.id }); }, 'principal'),
        d.erro.codigo === 'encolheu' ? botao('forcar', 'Usar a lista nova', function () { UI.ir('carregando', { id: d.id, forcar: true }); }) : null,
        m.editar ? botao('editar', 'Editar endereço', function () { UI.ir('cadastro', { id: d.id }); }) : null,
        d.tem ? botao('usar', 'Usar a lista de ' + Texto.data(Acervo.em()), function () { UI.ir('inicio'); }) : null,
        botao('outras', 'Minhas listas', function () { UI.ir('listas'); }))));
      UI.focar(null);
    },
    voltar: function () { UI.ir(this.tem ? 'inicio' : 'listas'); }
  };

  UI.telas.listas = {
    abrir: function () {
      var atual = Acervo.atual(), ls = Acervo.listas();
      if (!ls.length) return UI.ir('cadastro');
      UI.mostrar(el('div', { classe: 'caixa larga' }, el('h1', { texto: 'Minhas listas' }), ls.map(function (l) {
        var em = atual && atual.id === l.id;
        return el('div', { classe: 'fila' }, el('div', { classe: 'texto' }, el('b', { texto: l.nome + (em ? ' (em uso)' : '') }), el('small', { texto: Texto.servidor(l.url) })),
          botao('usar' + l.id, em ? 'Atualizar' : 'Usar', function () { UI.ir('carregando', { id: l.id }); }, em ? 'principal' : ''),
          botao('ed' + l.id, 'Editar', function () { UI.ir('cadastro', { id: l.id }); }),
          botao('rm' + l.id, 'Remover', function () {
            UI.perguntar('Remover ' + l.nome + '?', 'Os favoritos e o histórico dela também são apagados.', [{ texto: 'Cancelar' }, { texto: 'Remover', acao: function () { Acervo.remover(l.id).then(function () { UI.ir('listas'); }); } }]);
          }));
      }), botao('nova', 'Adicionar lista', function () { UI.ir('cadastro', { voltar: 'listas' }); })));
      UI.focar(null);
    },
    voltar: function () { if (Acervo.em()) UI.ir('inicio'); else UI.confirmarSaida(); }
  };
})();
