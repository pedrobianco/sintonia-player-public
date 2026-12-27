/* RF28: painel no padrão Xtream. A interface não é oficial: números podem vir como texto e listas vazias como objeto. */
var FonteXtream = (function () {
  'use strict';
  var fila = Promise.resolve();
  function lista(x) { return Array.isArray(x) ? x : x && typeof x === 'object' ? Object.keys(x).map(function (k) { return x[k]; }) : []; }
  function num(x) { var n = parseFloat(x); return isFinite(n) ? n : 0; }
  function txt(x) { return x === null || x === undefined || typeof x === 'object' ? '' : String(x).trim(); }
  function img(x) { x = Array.isArray(x) ? x[0] : x; return Texto.web(x) ? x : ''; }
  function base64(s) {
    try {
      var b = atob(s), u = new Uint8Array(b.length), i;
      for (i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      return new TextDecoder('utf-8').decode(u).trim();
    } catch (e) { return txt(s); }
  }
  var ACAO = { canais: ['get_live_categories', 'get_live_streams'], filmes: ['get_vod_categories', 'get_vod_streams'], series: ['get_series_categories', 'get_series'] };

  return {
    /** Dados de acesso, ou null se o endereço não for desse tipo. */
    ler: function (url) {
      var m = /^(https?:\/\/[^\/?#]+(?:\/[^?#]*)?)\/get\.php\?(.*)$/i.exec(url), q = {};
      if (!m) return null;
      m[2].split('&').forEach(function (p) {
        var i = p.indexOf('='), v = p.slice(i + 1);
        try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { /* vale como veio */ }
        q[p.slice(0, i).toLowerCase()] = v;
      });
      return q.username && q.password ? { base: m[1], u: q.username, s: q.password } : null;
    },
    montar: function (servidor, u, s) {
      return servidor.replace(/\/+$/, '') + '/get.php?username=' + encodeURIComponent(u) + '&password=' + encodeURIComponent(s) + '&type=m3u_plus&output=ts';
    },
    criar: function (a) {
      var raiz = a.base + '/player_api.php?username=' + encodeURIComponent(a.u) + '&password=' + encodeURIComponent(a.s);
      /* Um pedido por vez: muitos provedores recusam vários ao mesmo tempo. */
      function pedir(q) {
        var r = fila.then(function () { return Baixador.json(raiz + q); });
        fila = r.catch(function () { /* o próximo segue */ });
        return r;
      }
      function acesso(tipo, id, ext) { return a.base + '/' + tipo + '/' + encodeURIComponent(a.u) + '/' + encodeURIComponent(a.s) + '/' + id + '.' + ext; }
      return {
        conta: function () {
          return pedir('').then(function (r) {
            var u = r && r.user_info;
            if (!u || u.auth === undefined) throw Baixador.erro('json');
            var f = lista(u.allowed_output_formats).map(String), fim = num(u.exp_date) * 1000, st = txt(u.status);
            return { ok: num(u.auth) === 1 || u.auth === true, situacao: st, vence: fim, vencida: /expired/i.test(st) || (fim > 0 && fim < Date.now()),
              bloqueada: /banned|disabled/i.test(st), emUso: num(u.active_cons), limite: num(u.max_connections), formato: f.length && f.indexOf('m3u8') < 0 ? 'ts' : 'm3u8' };
          });
        },
        categorias: function (secao) {
          return pedir('&action=' + ACAO[secao][0]).then(function (r) {
            return lista(r).filter(function (c) { return c && c.category_id !== undefined; }).map(function (c) { return { ext: String(c.category_id), nome: txt(c.category_name) || 'Outros' }; });
          });
        },
        itens: function (secao, cat) {
          return pedir('&action=' + ACAO[secao][1] + (cat ? '&category_id=' + encodeURIComponent(cat) : '')).then(function (r) {
            return lista(r).filter(function (x) { return x && (x.stream_id || x.series_id); }).map(function (x) {
              var i = { secao: secao, nome: txt(x.name) || txt(x.title) || 'Sem nome', logo: img(x.stream_icon || x.cover) };
              if (secao === 'series') { i.xid = String(x.series_id); i.chave = 'x|s|' + i.xid; i.serie = i.nome; return i; }
              i.xid = String(x.stream_id);
              i.chave = 'x|' + secao.charAt(0) + '|' + i.xid;
              i.cat = String(x.category_id === undefined || x.category_id === null ? '' : x.category_id);
              if (secao === 'canais') { if (num(x.num) > 0) i.chno = num(x.num); }
              else { i.extensao = txt(x.container_extension) || 'mp4'; if (num(x.rating)) i.nota = num(x.rating); }
              return i;
            });
          });
        },
        filme: function (i) {
          return pedir('&action=get_vod_info&vod_id=' + i.xid).then(function (r) {
            var f = (r && r.info) || {};
            return { sinopse: txt(f.plot) || txt(f.description), ano: (/\d{4}/.exec(txt(f.releasedate) || txt(f.release_date) || txt(f.year)) || [''])[0], genero: txt(f.genre), elenco: txt(f.cast) || txt(f.actors),
              direcao: txt(f.director), nota: num(f.rating), duracao: num(f.duration_secs) * 1000, capa: img(f.movie_image || f.cover_big), fundo: img(f.backdrop_path) };
          });
        },
        serie: function (s) {
          return pedir('&action=get_series_info&series_id=' + s.xid).then(function (r) {
            var f = (r && r.info) || {}, eps = [], t = (r && r.episodes) || {};
            Object.keys(t).forEach(function (k) {
              lista(t[k]).forEach(function (e) {
                if (!e || !e.id) return;
                var inf = e.info || {};
                eps.push({ secao: 'series', chave: 'x|e|' + e.id, xid: String(e.id), serieXid: s.xid, nome: s.nome, serie: s.nome, logo: s.logo, temporada: num(e.season) || num(k) || 1, episodio: num(e.episode_num),
                  titulo: txt(e.title), extensao: txt(e.container_extension) || 'mp4', duracao: num(inf.duration_secs) * 1000 });
              });
            });
            return { info: { sinopse: txt(f.plot), ano: (/\d{4}/.exec(txt(f.releaseDate) || txt(f.release_date)) || [''])[0], genero: txt(f.genre), elenco: txt(f.cast), nota: num(f.rating) }, episodios: eps };
          });
        },
        guia: function (i) {
          return pedir('&action=get_short_epg&limit=5&stream_id=' + i.xid).then(function (r) {
            return lista(r && r.epg_listings).map(function (p) { return { de: num(p.start_timestamp) * 1000, ate: num(p.stop_timestamp) * 1000, nome: base64(p.title) }; }).filter(function (p) { return p.ate > p.de; });
          });
        },
        url: function (i, formato) {
          if (i.secao === 'canais') return acesso('live', i.xid, formato || 'm3u8');
          return acesso(i.secao === 'filmes' ? 'movie' : 'series', i.xid, i.extensao || 'mp4');
        }
      };
    }
  };
})();
if (typeof module !== 'undefined') module.exports = { FonteXtream: FonteXtream };
