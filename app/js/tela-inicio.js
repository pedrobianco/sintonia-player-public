/* RF31: Canais, Filmes, Séries e atalhos. */
(function () {
  'use strict';
  var el = UI.el, botao = UI.botao, NOMES = { canais: 'Canais', filmes: 'Filmes', series: 'Séries' }, ultimo = '';
  UI.telas.inicio = {
    abrir: function () {
      if (!Acervo.em()) return UI.ir('listas');
      var hora = el('span', { classe: 'fraco' }), t = Acervo.totais(), eu = this;
      function relogio() { hora.textContent = Texto.hora(Date.now()); }
      function bloco(s) {
        var n = t[s], cats = Acervo.categorias(s).length;
        var b = el('div', { id: 'b' + s, classe: 'bloco b-' + s, acao: function () { UI.ir(s === 'canais' ? 'canais' : 'grade', { secao: s }); } }, el('b', { texto: NOMES[s] }),
          el('span', { texto: n === null ? cats + (cats === 1 ? ' categoria' : ' categorias') : n ? Texto.mil(n) : 'Nenhum nesta lista' }));
        return b;
      }
      UI.mostrar([el('div', { classe: 'topo' }, el('strong', { texto: 'Sintonia Player' }), el('span', { classe: 'fraco', texto: Acervo.atual().nome }), hora),
        el('div', { classe: 'blocos' }, bloco('canais'), bloco('filmes'), bloco('series')),
        el('div', { classe: 'rodape' }, botao('buscar', 'Buscar canal', function () { UI.ir('canais', { buscar: true }); }), botao('listas', 'Listas', function () { UI.ir('listas'); }), Acervo.fonte() ? botao('conta', 'Conta', function () { UI.ir('conta'); }) : null,
          botao('atualizar', 'Atualizar', function () { UI.ir('carregando', { id: Acervo.atual().id }); }), botao('ajustes', 'Configurações', function () { UI.ir('ajustes'); }))]);
      UI.focar(ultimo || 'bcanais');
      relogio();
      UI.cada(10000, relogio);
      UI.depois(3000, function () { eu.manter(); });
      UI.cada(600000, function () { eu.manter(); });
    },
    /* Atualiza em segundo plano, só aqui, para não disputar a rede com o vídeo. */
    manter: function () {
      if (!Rede.ligada() || Acervo.atualizando()) return;
      if (!Acervo.velha()) return void Guia.atualizar();
      Acervo.atualizar().promessa.then(function () { UI.aviso('Lista atualizada.'); Guia.atualizar(); if (UI.naTela('inicio') && !UI.comDialogo()) { ultimo = UI.foco() && UI.foco().id; UI.ir('inicio'); } }, function (e) {
        if (e.codigo === 'vencida') UI.aviso(Erros.lista(e).titulo + '. Fale com o seu provedor.');
        else if (e.codigo !== 'cancelado') UI.aviso('Não deu para atualizar. Usando a lista de ' + Texto.data(Acervo.em()) + '.');
      });
    },
    sair: function () { ultimo = UI.foco() ? UI.foco().id : ''; Guia.cancelar(); },
    voltar: UI.confirmarSaida
  };
})();
