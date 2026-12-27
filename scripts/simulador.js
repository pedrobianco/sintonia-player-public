/* AVPlay e Tizen de mentira. Baixa os bytes do canal: o tempo só anda enquanto chegam dados, e fechar derruba a conexão, como na TV.
   Esc = Voltar, PgUp/PgDn = CH+/CH-. */
(function () {
  var st = 'NONE', ouv = {}, url = '', pos = 0, dur = 0, ultimo = 0, con = null, log = window.simLog = [], tick, esperando = false, tela;
  function exige(m, l) { log.push(m); if (l.indexOf(st) < 0) { var e = new Error(m + ' em ' + st); e.name = 'InvalidStateError'; log.push('ERRO ' + e.message); throw e; } }
  var TODOS = ['NONE', 'IDLE', 'READY', 'PLAYING', 'PAUSED'], ABERTO = ['IDLE', 'READY', 'PLAYING', 'PAUSED'];
  function largar() { if (con) con.abort(); con = null; clearInterval(tick); }
  function pinta() { if (!tela) return; tela.style.display = st === 'NONE' ? 'none' : ''; tela.textContent = '▶ ' + url.replace(/^.*\/(\w+)\//, '$1/') + '  ' + Math.floor(pos / 1000) + ' s  ' + st; }
  window.webapis = {
    network: { isConnectedToGateway: function () { return window.simRede !== false; }, addNetworkStateChangeListener: function (f) { window.simRedeMudou = f; } },
    appcommon: { AppCommonScreenSaverState: { SCREEN_SAVER_ON: 1, SCREEN_SAVER_OFF: 0 }, setScreenSaver: function () {} },
    avplay: {
      getState: function () { return st; },
      open: function (u) { exige('open', ['NONE', 'IDLE']); url = u; pos = 0; dur = /\/(movie|series)\//.test(u) ? 120000 : 0; st = 'IDLE'; pinta(); },
      close: function () { exige('close', TODOS); largar(); st = 'NONE'; pinta(); },
      stop: function () { exige('stop', TODOS); largar(); st = 'IDLE'; pinta(); },
      setListener: function (l) { exige('setListener', TODOS); ouv = l; },
      setStreamingProperty: function (t, v) { exige('setStreamingProperty ' + t + ' ' + v, ['IDLE']); },
      setBufferingParam: function (o, u, n) { exige('setBufferingParam ' + n, ['IDLE']); },
      setDisplayRect: function (x, y, l, a) { exige('setDisplayRect ' + [x, y, l, a], ABERTO); if (tela) tela.style.cssText += ';left:' + x + 'px;top:' + y + 'px;width:' + l + 'px;height:' + a + 'px'; },
      setDisplayMethod: function (m) { exige('setDisplayMethod ' + m, ABERTO); },
      prepareAsync: function (ok, erro) {
        exige('prepareAsync', ['IDLE']);
        var meu = con = new AbortController(), pronto = false;
        fetch(url, { signal: meu.signal }).then(function (r) {
          if (!r.ok) { if (ouv.onevent) ouv.onevent('PLAYER_MSG_HTTP_ERROR_CODE', String(r.status)); throw 0; }
          var l = r.body.getReader();
          return (function ler() { return l.read().then(function (x) {
            if (con !== meu) return;
            if (x.done) throw 0;
            ultimo = Date.now();
            if (!pronto) { pronto = true; setTimeout(function () { if (con === meu) { st = 'READY'; ok(); } }, 300); }
            return ler();
          }); })();
        }).catch(function () { if (con !== meu) return; largar(); if (pronto) ouv.onerror('PLAYER_ERROR_CONNECTION_FAILED'); else erro({ name: 'PLAYER_ERROR_CONNECTION_FAILED' }); });
      },
      play: function () {
        exige('play', ['READY', 'PLAYING', 'PAUSED']); st = 'PLAYING'; clearInterval(tick);
        tick = setInterval(function () {
          if (st !== 'PLAYING') return;
          if (Date.now() - ultimo < 1500) { pos += 250; if (dur && pos >= dur) { clearInterval(tick); pos = dur; ouv.onstreamcompleted(); } }
          pinta();
        }, 250);
      },
      pause: function () { exige('pause', ['PLAYING', 'PAUSED']); st = 'PAUSED'; pinta(); },
      seekTo: function (ms, ok) { exige('seekTo ' + ms, ABERTO); if (window.simSalto) log.push('ERRO dois seekTo'); window.simSalto = true; setTimeout(function () { window.simSalto = false; pos = ms; ok(); }, 200); },
      getCurrentTime: function () { return pos; }, getDuration: function () { return dur; },
      getTotalTrackInfo: function () { exige('getTotalTrackInfo', ['READY', 'PLAYING', 'PAUSED']); return [{ type: 'VIDEO', index: 0, extra_info: '{}' }, { type: 'AUDIO', index: 1, extra_info: '{"language":"por","channels":"2"}' }, { type: 'AUDIO', index: 2, extra_info: '{"language":"eng","channels":"6"}' }, { type: 'TEXT', index: 3, extra_info: '{"track_lang":"por"}' }]; },
      setSelectTrack: function (t, i) { exige('setSelectTrack ' + t + ' ' + i, ['PLAYING', 'PAUSED']); if (t === 'TEXT') ouv.onsubtitlechange('3000', 'Legenda<br>de teste'); }
    }
  };
  window.tizen = { tvinputdevice: { registerKey: function () {} }, systeminfo: { getCapability: function (k) { return /version/.test(k) ? '4.0' : 'SIMULADOR'; } }, application: { getCurrentApplication: function () { return { exit: function () { log.push('exit'); } }; } } };
  window.simTecla = function (c) { (document.activeElement || document).dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true, cancelable: true })); };
  addEventListener('keydown', function (e) { var c = { 27: 10009, 33: 427, 34: 428 }[e.keyCode]; if (c) { e.stopImmediatePropagation(); e.preventDefault(); window.simTecla(c); } }, true);
  addEventListener('DOMContentLoaded', function () {
    document.getElementById('avplayer').style.display = 'none';
    tela = document.createElement('div');
    tela.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px;background:linear-gradient(135deg,#24507a,#5a2a6b);color:#fff;font-size:30px;padding:20px;display:none;z-index:-1';
    document.body.insertBefore(tela, document.body.firstChild);
    function escala() { document.body.style.transformOrigin = '0 0'; document.body.style.transform = 'scale(' + Math.min(innerWidth / 1920, innerHeight / 1080) + ')'; }
    addEventListener('resize', escala); escala();
  });
})();
