/* Série, temporada e episódio tirados do nome: S01E02, 1x02, T1 E2, Ep 2. */
var Episodios = (function () {
  'use strict';
  var COM = /(^|[^a-z0-9])(?:[st](\d{1,2})[ ._-]*ep?[ ._-]*(\d{1,4})|(\d{1,2})x(\d{1,3})|temporada[ ._-]*(\d{1,2})[ ._,-]*(?:epis[oó]dio|ep)[ ._-]*(\d{1,4}))(?!\d)/i;
  var SEM = /(^|[^a-z0-9À-ÿ])(?:epis[oó]dio|episode|ep|cap[ií]tulo|cap)[ ._-]*(\d{1,4})(?![a-z0-9À-ÿ])/i;
  function limpar(s) { return s.replace(/[._]+/g, ' ').replace(/^[\s\-|:]+|[\s\-|:]+$/g, '').replace(/\s+/g, ' '); }
  return {
    de: function (nome) {
      var m = COM.exec(nome), t, e;
      if (m) { t = m[2] || m[4] || m[6]; e = m[3] || m[5] || m[7]; }
      else { m = SEM.exec(nome); if (!m) return null; t = 1; e = m[2]; }
      var antes = limpar(nome.slice(0, m.index + m[1].length)), depois = limpar(nome.slice(m.index + m[0].length));
      return { serie: antes || depois || nome, temporada: +t, episodio: +e, titulo: antes ? depois : '' };
    }
  };
})();
if (typeof module !== 'undefined') module.exports = { Episodios: Episodios };
