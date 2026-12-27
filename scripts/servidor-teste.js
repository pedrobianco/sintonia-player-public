// Provedor de mentira: listas, Xtream, canais, quedas e recusas. Os vídeos são bytes sem imagem: provam conexão, não decodificação.
// Uso: node scripts/servidor-teste.js   (porta 8120). Também é usado pelos testes.
const http = require('http'), zlib = require('zlib');
const TS = Buffer.alloc(188 * 50); for (let i = 0; i < TS.length; i += 188) { TS[i] = 0x47; TS[i + 1] = 0x1f; TS[i + 2] = 0xff; TS[i + 3] = 0x10; }

module.exports = function criar({ porta = 8120, cors = true } = {}) {
  const st = { vivas: 0, maximo: 0, aberturas: 0, conta: 'Active', emUso: 0, agentes: [], pedidos: {}, modo: {}, cors };
  let base = '';
  const cab = (t) => ({ 'Content-Type': t, ...(st.cors ? { 'Access-Control-Allow-Origin': '*' } : {}) });
  const inf = (o, nome) => `#EXTINF:-1 ${Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(' ')},${nome}\n`;
  function m3u(n = 60, filmes = 40) {
    let s = `#EXTM3U url-tvg="${base}/guia.xml.gz"\n`;
    for (let i = 1; i <= n; i++) s += inf({ 'tvg-id': `c${i}.br`, 'tvg-logo': i % 3 ? `${base}/logo/${i}.svg` : '', 'group-title': ['Abertos', 'Esportes', 'Notícias;HD', 'Infantil'][i % 4] }, `Canal ${i}`) + `${base}/live/ana/s3nha/${i}.ts\n`;
    for (let i = 1; i <= filmes; i++) s += inf({ 'tvg-logo': `${base}/capa/${i}.svg`, 'group-title': i % 2 ? 'Ação' : 'Comédia' }, `Filme número ${i} (20${10 + (i % 15)})`) + `${base}/movie/ana/s3nha/${9000 + i}.mp4\n`;
    for (let s1 = 1; s1 <= 6; s1++) for (let t = 1; t <= 2; t++) for (let e = 1; e <= 5; e++) s += inf({ 'tvg-logo': `${base}/capa/${s1}.svg`, 'group-title': 'Séries | Drama' }, `Série ${s1} S0${t}E0${e}`) + `${base}/series/ana/s3nha/${7000 + s1 * 100 + t * 10 + e}.mp4\n`;
    return s;
  }
  const svg = (t, l, a) => `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${a}"><rect width="100%" height="100%" fill="hsl(${(t * 47) % 360},45%,35%)"/><text x="50%" y="55%" font-size="${l / 4}" fill="#fff" text-anchor="middle">${t}</text></svg>`;
  const pad = (n) => String(n).padStart(2, '0');
  const dt = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00 +0000`; };
  function guia() {
    let s = '<?xml version="1.0"?><tv>';
    const h = Math.floor(Date.now() / 3600000) * 3600000;
    for (let c = 1; c <= 60; c++) for (let i = -30; i < 40; i++) s += `<programme start="${dt(h + i * 3600000)}" stop="${dt(h + (i + 1) * 3600000)}" channel="C${c}.br"><title lang="pt">Programa ${i} &amp; cia</title></programme>`;
    return s + '</tv>';
  }
  function xtream(q) {
    const a = q.get('action'), cats = (n) => n.map((x, i) => ({ category_id: String(i + 1), category_name: x }));
    if (!a) return { user_info: { auth: 1, status: st.conta, exp_date: String(Math.floor(Date.now() / 1000) + (st.conta === 'Expired' ? -86400 : 86400 * 30)), active_cons: String(st.emUso), max_connections: '1', allowed_output_formats: ['ts', 'm3u8'] } };
    if (a === 'get_live_categories') return cats(['Abertos', 'Esportes', 'Adultos']);
    if (a === 'get_vod_categories') return cats(['Ação', 'Comédia', 'Vazia']);
    if (a === 'get_series_categories') return cats(['Drama']);
    const c = q.get('category_id');
    if (a === 'get_live_streams') return Array.from({ length: 90 }, (_, i) => ({ num: i + 1, name: `Canal X${i + 1}`, stream_id: i + 1, stream_icon: i % 3 ? `${base}/logo/${i + 1}.svg` : null, category_id: String((i % 3) + 1) }));
    if (a === 'get_vod_streams') return c === '3' ? {} : Array.from({ length: 70 }, (_, i) => ({ name: `Filme ${c}-${i + 1}`, stream_id: +c * 1000 + i, stream_icon: `${base}/capa/${i + 1}.svg`, container_extension: 'mp4', rating: '7.5', category_id: c }));
    if (a === 'get_series') return Array.from({ length: 12 }, (_, i) => ({ name: `Série X${i + 1}`, series_id: i + 1, cover: `${base}/capa/${i + 20}.svg`, category_id: c }));
    if (a === 'get_vod_info') return { info: { plot: 'Um texto de sinopse, com acentuação.', genre: 'Ação', releasedate: '2021-05-01', duration_secs: 120, cast: 'Fulana, Beltrano' } };
    if (a === 'get_series_info') return { info: { plot: 'Sinopse da série.' }, episodes: { 1: [2, 1, 3].map((e) => ({ id: String(500 + e), episode_num: e, title: `Episódio ${e}`, container_extension: 'mp4', season: 1 })), 2: [1, 2].map((e) => ({ id: 600 + e, episode_num: String(e), title: `Ep ${e}`, container_extension: 'mkv' })) } };
    if (a === 'get_short_epg') { const h = Math.floor(Date.now() / 3600000) * 3600; return { epg_listings: [0, 1, 2].map((i) => ({ title: Buffer.from(`Programa às ${i} ção`).toString('base64'), start_timestamp: String(h + i * 3600), stop_timestamp: String(h + (i + 1) * 3600) })) }; }
    return [];
  }
  /* modo[id]: 'cai' (fecha após 5 s), 'congela' (para sem fechar), 'nunca' (não responde), 'recusa' (403) */
  function vivo(q, r, id) {
    const modo = st.modo[id] || st.modo['*'];
    if (modo === 'nunca') return;
    if (modo === 'recusa' || (st.limite && st.vivas >= st.limite)) { r.writeHead(403, cab('text/plain')); return r.end(); }
    st.vivas++; st.aberturas++; st.maximo = Math.max(st.maximo, st.vivas); st.agentes.push(q.headers['user-agent']);
    r.writeHead(200, cab('video/mp2t'));
    const ini = Date.now(), t = setInterval(() => {
      const m = st.modo[id] || st.modo['*'], idade = Date.now() - ini;
      if (m === 'cai' && idade > (st.vida || 5000)) return r.destroy();
      if (m === 'congela' && idade > (st.vida || 5000)) return;
      r.write(TS);
    }, 100);
    r.on('close', () => { clearInterval(t); st.vivas--; });
  }
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), p = u.pathname; let m;
    st.pedidos[p] = (st.pedidos[p] || 0) + 1;
    const manda = (t, b, c = 200) => { r.writeHead(c, cab(t)); r.end(b); };
    if (p === '/estado') return manda('application/json', JSON.stringify({ ...st, agentes: st.agentes.slice(-3) }));
    if (p === '/modo') { for (const [k, v] of u.searchParams) if (k === 'conta') st.conta = v; else if (k === 'limite' || k === 'vida' || k === 'emUso') st[k] = +v; else if (k === 'cors') st.cors = v === '1'; else if (k === 'zerar') { st.maximo = st.vivas; st.aberturas = 0; } else if (v) st.modo[k] = v; else delete st.modo[k]; return manda('text/plain', 'ok'); }
    if (p === '/lista.m3u') return manda('audio/x-mpegurl', m3u());
    if (p === '/grande.m3u') return manda('audio/x-mpegurl', m3u(+(u.searchParams.get('c') || 20000), +(u.searchParams.get('f') || 100000)));
    if (p === '/latin.m3u') return manda('audio/x-mpegurl', Buffer.from('#EXTM3U\n#EXTINF:-1 group-title="Notícias",São João\nhttp://h/1.ts\n', 'latin1'));
    if (p === '/html') return manda('text/html', '<!DOCTYPE html><html></html>');
    if (p === '/vazia') return manda('text/plain', '#EXTM3U\n');
    if (p === '/negada') return manda('text/plain', 'não', 401);
    if (p === '/muda') return;
    if (p === '/metade') { const b = Buffer.from(m3u()); r.writeHead(200, { ...cab('audio/x-mpegurl'), 'Content-Length': b.length }); r.write(b.subarray(0, 3000)); return setTimeout(() => r.destroy(), 200); }
    if (p === '/canal.m3u8') return manda('application/x-mpegurl', '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\na.ts\n');
    if (p === '/guia.xml.gz') return manda('application/gzip', zlib.gzipSync(guia()));
    if (p === '/get.php') return manda('audio/x-mpegurl', m3u());
    if (p === '/player_api.php') { if (st.semPainel) return manda('text/html', 'nada', 404); return u.searchParams.get('password') === 's3nha' ? manda('application/json', JSON.stringify(xtream(u.searchParams))) : manda('application/json', '{"user_info":{"auth":0}}'); }
    if ((m = /^\/logo\/(\d+)/.exec(p))) return manda('image/svg+xml', svg(+m[1], 160, 90));
    if ((m = /^\/capa\/(\d+)/.exec(p))) return manda('image/svg+xml', svg(+m[1], 200, 300));
    if ((m = /^\/live\/[^/]+\/[^/]+\/(\d+)\.(ts|m3u8)$/.exec(p))) return vivo(q, r, m[1]);
    if (/^\/(movie|series)\//.test(p)) return vivo(q, r, 'vod');
    manda('text/plain', 'ok');
  });
  return { st, m3u, abrir: () => new Promise((f) => srv.listen(porta, '127.0.0.1', () => { base = `http://127.0.0.1:${srv.address().port}`; f(base); })), fechar: () => { srv.closeAllConnections(); return new Promise((f) => srv.close(f)); } };
};
if (require.main === module) module.exports().abrir().then((b) => console.log(`Provedor de teste em ${b}\nM3U: ${b}/lista.m3u\nXtream: ${b}/get.php?username=ana&password=s3nha`));
