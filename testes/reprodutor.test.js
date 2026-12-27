const { test } = require('node:test'), A = require('node:assert'), carregar = require('./apoio');
// Relógio falso e player falso: horas de uso em milissegundos.
function montar(op = {}) {
  const { criarReprodutor, Diario } = carregar(['texto', 'reprodutor']);
  let agora = 1e6, id = 0; const ts = new Map(), m = { aberturas: [], abertos: 0, maxAbertos: 0, recriados: 0, reinicios: [], gravados: [], estados: [], rede: true, servidor: true, anda: true, tempo: 0, dur: 0, formatoBom: null, conta: { ok: true, limite: 1, emUso: 0 } };
  const player = {
    abrir(url, o, ev) { player.fechar(); m.aberturas.push({ url, em: agora, ...o }); m.abertos++; m.maxAbertos = Math.max(m.maxAbertos, m.abertos); m.ev = ev; m.vivo = true; m.tempo = o.posicao || 0; const meu = m.meu = {};
      if (m.falha) return void rel.depois(() => m.meu === meu && m.vivo && ev.erro(m.falha), 200);
      if (m.formatoBom && !url.endsWith(m.formatoBom)) return void rel.depois(() => m.meu === meu && m.vivo && ev.erro('PLAYER_ERROR_NOT_SUPPORTED_FORMAT'), 200);
      if (!m.mudo) rel.depois(() => { if (m.meu === meu && m.vivo) { m.tocando = true; ev.pronto(); } }, 1000); },
    fechar() { if (m.vivo) m.abertos--; m.vivo = m.tocando = false; }, posicao: () => (m.vivo ? m.tempo : -1), duracao: () => m.dur, pausar: () => true, saltar: (x) => { m.tempo = x; }, saltando: () => false, recriar: () => { m.recriados++; } };
  const rel = { agora: () => agora, depois: (f, ms) => { ts.set(++id, { f, em: agora + ms }); return id; }, cancelar: (i) => ts.delete(i), cada: (f, ms) => { ts.set(++id, { f, em: agora + ms, ms }); return id; }, pararCada: (i) => ts.delete(i) };
  const acervo = { endereco: (i, t) => ({ url: i.url + (t ? '.m3u8' : '.ts'), formato: t ? 'm3u8' : 'ts', outro: i.secao === 'canais' && !i.unico }), lembrarFormato: (f) => { m.lembrado = f; }, cancelar() {}, visto() {}, gravarProgresso: (i, p, d) => m.gravados.push(p), conta: async () => m.conta };
  const r = criarReprodutor({ ...rel, player, acervo, diario: Diario, rede: { ligada: () => m.rede, sondar: async () => m.servidor }, reiniciar: (x) => m.reinicios.push(x) });
  r.ouvir((e) => m.estados.push(e));
  m.passar = async (ms) => {
    const fim = agora + ms;
    while (agora < fim) { agora += 100; if (m.tocando && m.anda) m.tempo += 100; for (const [i, t] of [...ts]) if (t.em <= agora && ts.has(i)) { if (t.ms) t.em += t.ms; else ts.delete(i); t.f(); } await null; await null; await null; await null; }
  };
  return { r, m, Diario, passar: m.passar };
}
const C = (n, x) => ({ secao: 'canais', chave: 'c' + n, nome: 'Canal ' + n, url: 'http://h/live/u/p/' + n, ...x });

test('RF40: congelou, volta sozinho em até 15 s e registra a causa', async () => {
  const { r, m, passar, Diario } = montar();
  r.ir(C(1)); await passar(20000); A.equal(r.estado(), 'tocando');
  m.anda = false; await passar(8500); m.anda = true; A.equal(r.estado(), 'reconectando');
  await passar(3000); A.equal(r.estado(), 'tocando'); A.equal(m.aberturas.length, 2);
  const t = Diario.travas()[0]; A.ok(t.voltou <= 15000, 'voltou em ' + t.voltou); A.equal(t.causa, 'canal');
});
test('P11: tempo que nunca anda não derruba o canal', async () => { const { r, m, passar } = montar(); m.anda = false; r.ir(C(1)); await passar(120000); A.equal(m.aberturas.length, 1); A.equal(r.estado(), 'tocando'); });
test('RF18: esperas 1, 2, 4, 8, 15 e depois 30 s, até desistir em 10 min', async () => {
  const { r, m, passar } = montar(); m.falha = 'PLAYER_ERROR_CONNECTION_FAILED';
  r.ir(C(1)); await passar(130000);
  const e = m.aberturas.map((a, i) => (i ? Math.round((a.em - m.aberturas[i - 1].em - 200) / 1000) : 0)).slice(1);
  A.deepEqual(e.slice(0, 7), [1, 2, 4, 8, 15, 30, 30]); A.equal(m.recriados, 2);
  await passar(600000); A.equal(r.estado(), 'falhou'); A.equal(r.situacao().erro, 'conexao');
});
test('RF21: 2ª tentativa usa o outro formato e memoriza', async () => {
  const { r, m, passar } = montar(); m.formatoBom = '.m3u8'; r.ir(C(1)); await passar(20000);
  A.equal(r.estado(), 'tocando'); A.match(m.aberturas[1].url, /m3u8$/); A.equal(m.lembrado, 'm3u8');
});
test('E11: sem outro formato, desiste na hora', async () => { const { r, m, passar } = montar(); m.formatoBom = '.x'; r.ir(C(1, { unico: true })); await passar(1000); A.equal(r.situacao().erro, 'formato'); A.equal(m.aberturas.length, 1); });
test('E13: Referer', async () => { const { r, m, passar } = montar(); m.falha = 'PLAYER_ERROR_CONNECTION_FAILED'; r.ir(C(1, { referer: true })); await passar(5000); A.equal(r.situacao().erro, 'recurso'); });
test('RF13 e RF19: segurar a tecla abre só o último, uma conexão por vez', async () => {
  const { r, m, passar } = montar(); r.ir(C(1)); await passar(5000);
  for (let i = 2; i < 30; i++) { r.escolher(C(i)); await passar(100); }
  A.equal(m.aberturas.length, 1); await passar(3000);
  A.equal(m.aberturas.length, 2); A.equal(r.item().chave, 'c29'); A.equal(m.maxAbertos, 1); A.equal(r.anterior().chave, 'c1');
});
test('RF42: a reserva cresce', async () => {
  const { r, m, passar } = montar(); r.ir(C(1));
  for (let i = 0; i < 2; i++) { await passar(15000); m.anda = false; await passar(9000); m.anda = true; }
  await passar(5000); A.equal(m.aberturas.at(-1).reserva, 8); A.equal(m.aberturas[0].reserva, 4);
});
test('internet caiu e voltou', async () => {
  const { r, m, passar } = montar(); r.ir(C(1)); await passar(15000);
  m.rede = false; m.anda = false; await passar(60000); const n = m.aberturas.length; A.equal(r.situacao().causa, 'internet');
  await passar(60000); A.equal(m.aberturas.length, n);
  m.rede = m.anda = true; r.redeVoltou(); await passar(2000); A.equal(r.estado(), 'tocando');
});
test('RF44: conta vencida para na hora; em uso avisa', async () => {
  const { r, m, passar } = montar(); m.falha = 'PLAYER_ERROR_CONNECTION_FAILED'; m.conta = { ok: true, vencida: true };
  r.ir(C(1, { xid: '1' })); await passar(1000); A.equal(r.situacao().erro, 'vencida');
  m.conta = { ok: true, limite: 1, emUso: 1 }; r.ir(C(2, { xid: '2' })); await passar(1000); A.match(r.situacao().causa, /outro aparelho/);
});
test('RF46: só reinicia com sinal de defeito no player', async () => {
  let x = montar(); x.m.falha = 'PLAYER_ERROR_CONNECTION_FAILED'; x.r.ir(C(1)); await x.passar(200000); A.equal(x.m.reinicios.length, 0);
  x = montar(); x.m.falha = 'INTERNO InvalidStateError'; x.r.ir(C(1)); await x.passar(10000); A.ok(x.m.reinicios.length >= 1); A.equal(x.m.reinicios[0].item.chave, 'c1');
});
test('RF36: filme retoma, grava e volta no ponto após queda', async () => {
  const { r, m, passar } = montar(); m.dur = 600000; r.ir({ secao: 'filmes', chave: 'f1', nome: 'F', url: 'http://h/movie/1' }, 100000);
  await passar(30000); A.equal(m.aberturas[0].posicao, 100000); A.ok(m.gravados.length >= 2);
  m.ev.fim(); await passar(3000); A.equal(r.estado(), 'tocando'); A.ok(m.aberturas[1].posicao > 125000);
  m.tempo = 595000; await passar(1500); m.ev.fim(); A.equal(r.estado(), 'fim');
});
test('segundo plano libera a conexão e volta', async () => { const { r, m, passar } = montar(); r.ir(C(1)); await passar(5000); r.ocultar(); A.equal(m.abertos, 0); await passar(60000); r.mostrar(); await passar(2000); A.equal(r.estado(), 'tocando'); });
test('RNF04: 8 h com 20 quedas e 200 trocas', async () => {
  const { r, m, passar } = montar(); r.ir(C(0));
  for (let i = 0; i < 20; i++) { await passar(24 * 60000); A.equal(r.estado(), 'tocando', 'queda ' + i); if (i % 2) m.ev.fim(); else { m.anda = false; await passar(9000); m.anda = true; } }
  await passar(20000); A.equal(r.estado(), 'tocando');
  for (let i = 1; i <= 200; i++) { r.escolher(C(i)); await passar(700); }
  await passar(3000); A.equal(r.item().chave, 'c200'); A.equal(m.maxAbertos, 1);
});
