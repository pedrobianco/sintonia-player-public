/* RF04: texto M3U para itens, aos pedaços. Sem rede nem tela. */
var FonteM3u = (function () {
  'use strict';
  var ATRIBUTO = /([\w-]+)=(?:"([^"]*)"|([^\s",]+))/g, VIDEO = /\.(mp4|mkv|avi|mov|wmv|flv|m4v)$/i;

  function virgula(s) {
    var aspas = false, i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charAt(i);
      if (c === '"') aspas = !aspas;
      else if (c === ',' && !aspas) return i;
    }
    return s.lastIndexOf(',');
  }
  function extinf(s) {
    var v = virgula(s), a = {}, m, cab = v < 0 ? s : s.slice(0, v);
    ATRIBUTO.lastIndex = 0;
    while ((m = ATRIBUTO.exec(cab))) a[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : m[3];
    return { a: a, nome: v < 0 ? '' : s.slice(v + 1).trim(), agente: '', referer: false, drm: false, grupo: '' };
  }
  function caminho(url) { return url.replace(/[?#].*$/, ''); }
  function ultimo(url) {
    var u = caminho(url).replace(/\/+$/, ''), p = u.slice(u.lastIndexOf('/') + 1);
    try { return decodeURIComponent(p); } catch (e) { return p; }
  }
  function grupos(s) {
    var r = String(s || '').split(';').map(function (g) { return g.trim(); }).filter(function (g, i, t) { return g && t.indexOf(g) === i; });
    return r.length ? r : ['Outros'];
  }

  function montar(p, linha) {
    var partes = linha.split('|'), url = partes[0].trim(), a = p.a, i;
    if (partes[1]) partes[1].split('&').forEach(function (h) {
      var k = h.split('=')[0].trim().toLowerCase(), v = h.slice(h.indexOf('=') + 1);
      try { v = decodeURIComponent(v); } catch (e) { /* vale como veio */ }
      if (k === 'user-agent') p.agente = v;
      else if (k === 'referer' || k === 'referrer') p.referer = true;
    });
    i = { secao: 'canais', nome: p.nome || a['tvg-name'] || ultimo(url) || 'Sem nome', grupos: grupos(a['group-title'] || p.grupo), url: url, logo: Texto.web(a['tvg-logo']) ? a['tvg-logo'] : '' };
    if (p.agente || a['user-agent']) i.agente = p.agente || a['user-agent'];
    if (p.referer) i.referer = true;
    if (p.drm) i.drm = true;
    var c = caminho(url), video = VIDEO.exec(c), ep = null;
    if (/\/series\//i.test(c)) ep = Episodios.de(i.nome) || { serie: i.nome, temporada: 1, episodio: 0, titulo: '' };
    else if (video) ep = Episodios.de(i.nome);
    if (ep) { i.secao = 'series'; i.serie = ep.serie; i.temporada = ep.temporada; i.episodio = ep.episodio; i.titulo = ep.titulo; }
    else if (video || /\/movie\//i.test(c)) i.secao = 'filmes';
    else {
      if (a['tvg-id']) i.guiaId = a['tvg-id'];
      if (/^\d{1,5}$/.test(a['tvg-chno'] || a['channel-number'] || '')) i.chno = +(a['tvg-chno'] || a['channel-number']);
    }
    if (video) i.extensao = video[1].toLowerCase();
    return i;
  }

  return {
    ultimo: ultimo,
    /** eventos: aoItem(item), aoCabecalho(guias). Se receber devolve false, não adianta continuar baixando. */
    criar: function (eventos) {
      var sobra = '', p = null, visto = false, inicio = true, r = { canais: 0, filmes: 0, series: 0, invalidos: 0, naoSuportados: 0, lista: false, hls: false };
      function linha(l) {
        l = l.trim();
        if (!l) return true;
        if (inicio) { inicio = false; l = l.replace(/^\ufeff/, ''); if (l.charAt(0) === '<') return false; }
        if (l.charAt(0) === '#') {
          if (/^#EXTINF:/i.test(l)) { if (p) r.invalidos++; p = extinf(l.slice(8)); visto = r.lista = true; }
          else if (/^#EXT-X-(TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE)/i.test(l)) { r.hls = r.lista = true; return false; }
          else if (/^#EXTM3U/i.test(l)) {
            r.lista = true;
            var a = extinf(l.slice(7) + ',').a, g = a['url-tvg'] || a['x-tvg-url'];
            if (g && eventos.aoCabecalho) eventos.aoCabecalho(g.split(',').map(function (u) { return u.trim(); }).filter(Texto.web));
          } else if (p && /^#EXTGRP:/i.test(l)) p.grupo = l.slice(8).trim();
          else if (p && /^#EXTVLCOPT:/i.test(l)) {
            var o = /^#EXTVLCOPT:\s*(http-[\w-]+)=(.*)$/i.exec(l);
            if (o && o[1].toLowerCase() === 'http-user-agent') p.agente = o[2].trim();
            else if (o && /^http-refer/i.test(o[1])) p.referer = true;
          } else if (p && /^#KODIPROP:.*licen[sc]e/i.test(l)) p.drm = true;
          return true;
        }
        if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(l)) return true;
        var item = p || extinf('');
        p = null;
        if (!Texto.web(l)) { r.naoSuportados++; return true; }
        if (!r.lista && !visto) { r.soltos = (r.soltos || 0) + 1; }
        item = montar(item, l);
        r[item.secao]++;
        eventos.aoItem(item);
        return true;
      }
      return {
        receber: function (t) {
          var i = 0, f;
          t = sobra + t;
          while ((f = t.indexOf('\n', i)) >= 0) {
            if (!linha(t.slice(i, f))) { sobra = ''; return false; }
            i = f + 1;
          }
          sobra = t.slice(i);
          return sobra.length < 200000; /* linha absurda: não é texto de lista */
        },
        terminar: function () {
          if (sobra) linha(sobra);
          sobra = '';
          if (p) r.invalidos++;
          p = null;
          if (r.soltos) r.lista = true;
          return r;
        }
      };
    }
  };
})();
if (typeof module !== 'undefined') module.exports = { FonteM3u: FonteM3u };
