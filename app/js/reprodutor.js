/* Canal ou filme atual, espera na troca, vigia e recuperação em etapas (SDD, seção 9).
   Recebe player, rede, acervo e relógio de fora para ser testado sem TV. */
function criarReprodutor(d) {
  'use strict';
  var ESPERAS = [1, 2, 4, 8, 15], INSISTIR = 30, DESISTIR = 600000, ABRIR = 15000, CONGELOU = 8000, TROCA = 450, FIRME = 60000;
  var item = null, est = 'parado', causa = '', erro = null, pausado = false, trocado = false, formato = '', tentativa = 0, desde = 0;
  var ultimoTempo = -1, ultimoAvanco = 0, avancos = 0, abertoEm = 0, tocandoDesde = 0, pos = 0, dur = 0, http = 0, trava = null;
  var tAbrir = null, tVolta = null, tTroca = null, pulso = null, pendente = null, anterior = null, oculto = false;
  var reservas = {}, quedas = {}, internos = 0, canaisFalhos = {}, definitivoTestado = false, ultimaGravacao = 0, avisar = function () {};

  function vivo() { return item && item.secao === 'canais'; }
  function mudar(e) { est = e; avisar(e); }
  function limpar() { [tAbrir, tVolta].forEach(function (t) { if (t) d.cancelar(t); }); tAbrir = tVolta = null; }
  function reserva() { return reservas[item.chave] || 4; }

  function abrir() {
    limpar();
    var end = d.acervo.endereco(item, trocado);
    formato = end.formato;
    http = 0; avancos = 0; ultimoTempo = -1; pausado = false; tocandoDesde = 0;
    abertoEm = ultimoAvanco = d.agora();
    mudar(tentativa ? 'reconectando' : 'abrindo');
    if (!pulso) pulso = d.cada(vigiar, 1000);
    tAbrir = d.depois(function () { falhou('demora'); }, ABRIR);
    d.player.abrir(end.url, { agente: item.agente, reserva: reserva(), posicao: vivo() ? 0 : pos }, {
      pronto: function () {
        if (tAbrir) d.cancelar(tAbrir);
        tAbrir = null;
        tocandoDesde = ultimoAvanco = d.agora();
        if (!vivo()) dur = d.player.duracao() || dur;
        if (trava) { trava.voltou = d.agora() - trava.em; trava = null; }
        erro = null; causa = '';
        mudar('tocando');
      },
      espera: function (sim) { if (est === 'tocando' && sim) mudar('esperando'); else if (est === 'esperando' && !sim) mudar('tocando'); },
      fim: function () {
        if (!vivo() && dur > 0 && pos >= dur * 0.98) { d.acervo.gravarProgresso(item, dur, dur); limpar(); d.player.fechar(); return mudar('fim'); }
        falhou('caiu');
      },
      http: function (c) { http = c; },
      legenda: function (t, ms) { if (d.aoLegenda) d.aoLegenda(t, ms); },
      salto: function () { ultimoAvanco = d.agora(); },
      erro: falhou
    });
  }

  /* A cada segundo: o tempo andou? Só acusa congelamento se já viu o tempo andar nesta abertura (P11). */
  function vigiar() {
    if (est !== 'tocando' && est !== 'esperando') return;
    var t = d.player.posicao(), n = d.agora();
    if (pausado || d.player.saltando()) { ultimoAvanco = n; return; }
    if (t >= 0 && t !== ultimoTempo) {
      if (ultimoTempo >= 0) avancos++;
      ultimoTempo = t; ultimoAvanco = n;
      if (!vivo()) { pos = t; if (!dur) dur = d.player.duracao(); if (n - ultimaGravacao >= 10000) gravar(); }
      if (est === 'esperando') mudar('tocando');
    }
    if (avancos >= 2 || est === 'esperando') { if (n - ultimoAvanco >= CONGELOU) return falhou('congelou'); }
    if (tocandoDesde && n - tocandoDesde >= 10000) {
      canaisFalhos = {}; internos = 0;
      if (trocado && formato) { d.acervo.lembrarFormato(formato); trocado = false; }
      if (tentativa && n - tocandoDesde >= FIRME) tentativa = 0;
    }
  }
  function gravar() { ultimaGravacao = d.agora(); if (item && !vivo() && dur > 0 && pos > 0) d.acervo.gravarProgresso(item, pos, dur); }

  function falhou(nome) {
    if (!item || est === 'parado' || est === 'falhou' || est === 'fim') return;
    var n = d.agora(), k = item.chave;
    limpar();
    d.player.fechar();
    if (!tentativa || !desde) desde = n;
    tentativa++;
    if (/^INTERNO|INVALID_(OPERATION|STATE)|GENER/.test(nome)) internos++;
    canaisFalhos[k] = 1;
    d.diario.anotar('falha', item.nome + ': ' + nome + (http ? ' http ' + http : '') + ', tentativa ' + tentativa + (formato ? ', ' + formato : ''));
    if (nome === 'congelou' || nome === 'caiu') {
      if (!trava) trava = d.diario.travou(item.nome, 'investigando');
      quedas[k] = (quedas[k] || []).filter(function (t) { return n - t < 300000; }).concat(n);
      if (quedas[k].length >= 2) { reservas[k] = Math.min(12, reserva() + 4); quedas[k] = []; d.diario.anotar('reserva', item.nome + ': ' + reservas[k] + ' s'); }
    }
    if (item.referer || item.drm) if (tentativa >= 2) return desistir('recurso');

    var outro = d.acervo.endereco(item, trocado).outro;
    if (/NOT_SUPPORTED/.test(nome)) {
      if (!outro || definitivoTestado) return desistir('formato');
      definitivoTestado = true;
    } else if (/NO_SUCH_FILE|INVALID_URI/.test(nome) && (!outro || tentativa > 1)) return desistir('conexao');
    else if (n - desde > DESISTIR) return desistir(http === 403 || http === 429 || /outro aparelho/.test(causa) ? 'limite' : 'conexao');

    if (outro && tentativa % 2 === 0 || definitivoTestado) trocado = !trocado;
    if (tentativa === 3) reservas[k] = Math.max(reserva(), 8);
    if (tentativa === 4 || tentativa === 5) d.player.recriar();
    mudar('reconectando');
    if (tentativa === 1 || tentativa === 3) investigar();
    if (tentativa >= 6 || internos >= 3) emergencia();
    if (!d.rede.ligada()) { culpar('internet', trava); return; } /* redeVoltou reabre */
    tVolta = d.depois(abrir, (tentativa <= ESPERAS.length ? ESPERAS[tentativa - 1] : INSISTIR) * 1000);
  }
  function culpar(c, t) { if (t) t.causa = c; if (est !== 'reconectando') return; causa = c; avisar(est); }

  /* RF44: de quem é a culpa? */
  function investigar() {
    var t = trava, eu = item;
    if (!d.rede.ligada()) return culpar('internet', t);
    if (http) culpar('servidor', t);
    var url = d.acervo.endereco(item, false).url, conta = item.xid ? d.acervo.conta().catch(function () { return null; }) : Promise.resolve(null);
    conta.then(function (c) {
      if (item !== eu) return;
      if (c && (c.vencida || c.bloqueada || !c.ok)) { culpar('conta', t); return est === 'reconectando' ? desistir('vencida') : undefined; }
      if (c && c.limite > 0 && c.emUso >= c.limite) return culpar('conta em uso em outro aparelho', t);
      if (c) return culpar(internos ? 'app' : 'canal', t);
      return d.rede.sondar(url).then(function (ok) { culpar(ok ? (internos ? 'app' : 'canal') : 'servidor ou internet', t); });
    });
  }
  /* Nível 5: só com sinal de defeito no player. */
  function emergencia() {
    if (internos < 3 && Object.keys(canaisFalhos).length < 3) return;
    d.rede.sondar(d.acervo.endereco(item, false).url).then(function (ok) { if (ok && item && est === 'reconectando') { gravar(); d.reiniciar({ item: item, pos: pos }); } });
  }
  function desistir(qual) {
    limpar();
    d.player.fechar();
    erro = qual;
    if (trava) { trava.causa = causa || qual; trava = null; }
    mudar('falhou');
  }
  function comecar(novo, posicao) {
    if (tTroca) { d.cancelar(tTroca); tTroca = null; }
    pendente = null;
    if (item && !vivo()) gravar();
    if (item && item.secao === 'canais' && novo.secao === 'canais' && item.chave !== novo.chave) anterior = item;
    d.acervo.cancelar();
    item = novo; tentativa = 0; desde = 0; trocado = false; definitivoTestado = false; erro = null; causa = ''; trava = null;
    pos = posicao || 0; dur = 0; ultimaGravacao = d.agora();
    d.acervo.visto(novo);
    abrir();
  }

  return {
    ouvir: function (f) { avisar = f || function () {}; },
    item: function () { return item; },
    pendente: function () { return pendente; },
    estado: function () { return est; },
    situacao: function () { return { estado: est, causa: causa, erro: erro, tentativa: tentativa, pausado: pausado, formato: formato, reserva: item ? reserva() : 0, vigia: avancos >= 2 }; },
    ir: comecar,
    /** Troca com espera: segurar a tecla só abre o último. */
    escolher: function (novo) {
      pendente = novo;
      if (tTroca) d.cancelar(tTroca);
      tTroca = d.depois(function () { tTroca = null; var p = pendente; pendente = null; if (item && p.chave === item.chave && est !== 'parado' && est !== 'falhou') return avisar(est); comecar(p); }, TROCA);
      avisar('escolhendo');
    },
    anterior: function () { return anterior; },
    recarregar: function () { if (!item) return; tentativa = 0; desde = 0; definitivoTestado = false; erro = null; if (est === 'parado' && !pos) pos = 0; d.diario.anotar('recarregar', item.nome); abrir(); },
    parar: function () {
      gravar();
      limpar();
      if (tTroca) d.cancelar(tTroca);
      if (pulso) d.pararCada(pulso);
      tTroca = pulso = pendente = trava = null;
      d.player.fechar();
      item = null;
      mudar('parado');
    },
    alternar: function () {
      if (vivo() || (est !== 'tocando' && est !== 'esperando')) return;
      if (d.player.pausar(!pausado)) { pausado = !pausado; ultimoAvanco = d.agora(); if (pausado) gravar(); avisar(est); }
    },
    posicao: function () { return pos; },
    duracao: function () { return dur; },
    saltar: function (ms) { if (vivo() || est === 'reconectando' || est === 'abrindo') return; pos = Math.max(0, dur ? Math.min(ms, dur - 5000) : ms); ultimoTempo = -1; ultimoAvanco = d.agora(); d.player.saltar(pos); },
    /** App saiu da tela: libera a conexão do provedor. */
    ocultar: function () { if (!item || oculto) return; oculto = true; gravar(); limpar(); if (tTroca) { d.cancelar(tTroca); tTroca = pendente = null; } d.player.fechar(); est = 'parado'; },
    mostrar: function () { if (!oculto) return; oculto = false; if (item) { tentativa = 0; desde = 0; abrir(); } },
    redeCaiu: function () { if (item && est === 'reconectando') { limpar(); culpar('internet'); } },
    redeVoltou: function () { if (item && !oculto && (est === 'reconectando' || est === 'falhou')) { tentativa = 0; desde = 0; erro = null; abrir(); } }
  };
}
if (typeof module !== 'undefined') module.exports = { criarReprodutor: criarReprodutor };
