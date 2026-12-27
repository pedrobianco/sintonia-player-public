/* RF35 a RF37: filme e episódio em tela cheia. */
(function () {
  'use strict';
  var el = UI.el, d, no, tBarra = 0, passo = 0, tPasso = 0, alvo = null, tAlvo = 0, saindo = false;
  function rep() { return window.reprodutor; }
  function barra(fixa) {
    no.barra.style.display = '';
    desenhar();
    clearTimeout(tBarra);
    if (!fixa) tBarra = UI.depois(4000, function () { if (!rep().situacao().pausado) no.barra.style.display = 'none'; });
  }
  function desenhar() {
    var p = alvo === null ? rep().posicao() : alvo, t = rep().duracao();
    no.agora.textContent = Texto.tempo(p); no.total.textContent = t ? Texto.tempo(t) : ''; no.cheio.style.width = t ? Math.min(100, p / t * 100) + '%' : '0';
    no.pausa.textContent = rep().situacao().pausado ? 'Em pausa' : '';
  }
  /* Saltos seguidos viram um só; segurar aumenta o passo. */
  function saltar(sinal) {
    var t = rep().duracao();
    if (!t || rep().estado() !== 'tocando' && rep().estado() !== 'esperando') return;
    passo = Date.now() - tPasso < 400 ? Math.min(passo + 1, 40) : 0; tPasso = Date.now();
    alvo = Math.max(0, Math.min(t - 5000, (alvo === null ? rep().posicao() : alvo) + sinal * (passo > 20 ? 60000 : passo > 8 ? 30000 : 10000)));
    barra(true);
    clearTimeout(tAlvo);
    tAlvo = UI.depois(500, function () { rep().saltar(alvo); alvo = null; barra(); });
  }
  function proximo() {
    var l = d.episodios, i, k;
    if (!l) return null;
    for (i = 0; i < l.length; i++) if (l[i].chave === d.item.chave) { k = i; break; }
    return k === undefined ? null : l[k + 1] || null;
  }
  function trocar(e) { UI.ir('video', { item: e, pos: 0, episodios: d.episodios, origem: d.origem, dados: d.dados }); }
  /* Sem aviso nem pergunta: a série segue sozinha até o último episódio. */
  function acabou() { var p = proximo(); if (p) trocar(p); else UI.telas.video.voltar(); }
  function estado(e) {
    if (!UI.naTela('video') || saindo) return;
    no.msg.textContent = Partes.mensagem(rep().situacao(), false);
    if (e === 'fim') return acabou();
    desenhar();
  }

  UI.telas.video = {
    /* d: {item, pos, episodios, origem, dados} */
    abrir: function (x) {
      d = x; alvo = null; saindo = false;
      var i = d.item;
      no = { msg: el('div', { classe: 'msg cheia' }), agora: el('span'), total: el('span'), cheio: el('i'), pausa: el('small') };
      no.barra = el('div', { classe: 'barravideo' }, el('div', { classe: 'texto' }, el('b', { texto: i.nome + (i.secao === 'series' ? '  T' + i.temporada + ' E' + i.episodio : '') }), no.pausa),
        el('div', { classe: 'tempos' }, no.agora, el('div', { classe: 'trilho' }, no.cheio), no.total), el('div', { classe: 'fraco', texto: 'OK: pausar   ·   Esquerda e direita: saltar   ·   Baixo: opções' }));
      UI.mostrar([no.msg, no.barra], true);
      Legendas.ligar(false);
      Player.janela(0, 0, 1920, 1080);
      Player.modo(Partes.modoDe(i));
      rep().ouvir(estado);
      rep().ir(i, d.pos);
      barra();
      UI.cada(1000, function () { if (no.barra.style.display !== 'none') desenhar(); });
      /* De volta de uma recarga de emergência, busca os episódios para saber o próximo. */
      if (i.secao === 'series' && !d.episodios) Acervo.serie({ xid: i.serieXid, serie: i.serie, nome: i.nome, grupo: i.grupo, logo: i.logo }).then(function (r) { if (d.item === i) d.episodios = r.episodios; }, function () { /* fica sem próximo */ });
    },
    tecla: function (k) {
      if (k === 'voltar' || k === 'parar') { this.voltar(); return true; }
      if (k === 'ok' || k === 'tocar-pausar' || k === 'tocar' || k === 'pausar') {
        if (rep().estado() === 'falhou') { rep().recarregar(); return true; }
        var p = rep().situacao().pausado;
        if (!(k === 'tocar' && !p) && !(k === 'pausar' && p)) rep().alternar();
        barra();
      } else if (k === 'esquerda' || k === 'retroceder') saltar(-1);
      else if (k === 'direita' || k === 'avancar') saltar(1);
      else if (k === 'baixo') {
        Partes.opcoes(rep(), Legendas);
      } else if (k === 'cima' || k === 'info') barra();
      else if (k === 'canal+' && proximo()) trocar(proximo());
      return true;
    },
    sair: function () { saindo = true; rep().ouvir(null); rep().parar(); Legendas.ligar(false); clearTimeout(tBarra); clearTimeout(tAlvo); },
    voltar: function () { UI.ir(d.origem || 'inicio', d.dados); }
  };
})();
