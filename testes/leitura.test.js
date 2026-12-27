const { test } = require('node:test'), A = require('node:assert'), carregar = require('./apoio'), criarServidor = require('../scripts/servidor-teste');
const BASE = ['texto', 'episodios', 'fonte-m3u', 'baixador', 'fonte-xtream', 'memoria', 'acervo', 'guia'];
const plano = (x) => JSON.parse(JSON.stringify(x));
function ler(txt, corte) {
  const c = carregar(BASE), itens = [], guias = [];
  const l = c.FonteM3u.criar({ aoItem: (i) => itens.push(i), aoCabecalho: (g) => guias.push(...g) });
  if (corte) for (let i = 0; i < txt.length; i += corte) l.receber(txt.slice(i, i + corte)); else l.receber(txt);
  const r = plano(l.terminar());
  return { itens: plano(itens), guias: plano(guias), r };
}
const L01 = '#EXTM3U url-tvg="http://g.test/a.xml"\n#EXTINF:-1 tvg-id="um.br" tvg-chno="7" tvg-logo="http://l.test/1.png" group-title="Abertos;HD",Canal Um\n#EXTVLCOPT:http-user-agent=MeuPlayer/1.0\nhttp://h.test/live/u/p/1.ts\n#EXTINF:-1,Canção Dois\nhttp://h.test/2.m3u8|User-Agent=X%20Y&Referer=http://z\n';

test('L01 lista simples', () => {
  const { itens, guias } = ler(L01);
  A.deepEqual(itens[0], { secao: 'canais', nome: 'Canal Um', grupos: ['Abertos', 'HD'], url: 'http://h.test/live/u/p/1.ts', logo: 'http://l.test/1.png', agente: 'MeuPlayer/1.0', guiaId: 'um.br', chno: 7 });
  A.equal(itens[1].agente, 'X Y'); A.equal(itens[1].referer, true); A.equal(itens[1].url, 'http://h.test/2.m3u8');
  A.deepEqual(guias, ['http://g.test/a.xml']);
});
test('L02 quebra do Windows e BOM', () => A.deepEqual(ler('\ufeff' + L01.replace(/\n/g, '\r\n')).itens, ler(L01).itens));
test('L03 pedaços de qualquer tamanho', () => { for (const n of [1, 2, 7, 50]) A.deepEqual(ler(L01, n).itens, ler(L01).itens); });
test('L05 vírgulas', () => A.equal(ler('#EXTINF:-1 tvg-name="A, B" group-title="X, Y",Canal, o melhor\nhttp://h/1').itens[0].nome, 'Canal, o melhor'));
test('L06 aspas quebradas', () => A.equal(ler('#EXTINF:-1 tvg-name="A group-title=X,Canal Z\nhttp://h/1').itens[0].nome, 'Canal Z'));
test('L07 EXTINF sem endereço', () => { const x = ler('#EXTM3U\n#EXTINF:-1,A\n#EXTINF:-1,B\nhttp://h/1\n#EXTINF:-1,C'); A.deepEqual(x.itens.map((i) => i.nome), ['B']); A.equal(x.r.invalidos, 2); });
test('L08 endereço solto', () => A.equal(ler('#EXTM3U\nhttp://h/meu%20canal').itens[0].nome, 'meu canal'));
test('L09 categorias', () => A.deepEqual(ler('#EXTINF:-1 group-title="",A\nhttp://h/1\n#EXTINF:-1,B\n#EXTGRP:Extra\nhttp://h/2').itens.map((i) => i.grupos), [['Outros'], ['Extra']]));
test('L12 protocolos fora', () => { const x = ler('#EXTINF:-1,A\nrtmp://h/1\n#EXTINF:-1,B\nudp://@1.1.1.1:5\n#EXTINF:-1,C\nhttp://h/1'); A.equal(x.r.naoSuportados, 2); A.deepEqual(x.itens.map((i) => i.nome), ['C']); });
test('L16 marcação vira texto', () => A.equal(ler('#EXTINF:-1,<script>x</script>\nhttp://h/1').itens[0].nome, '<script>x</script>'));
test('L11, L21 e L22 seções', () => {
  const s = (n, u) => { const i = ler(`#EXTINF:-1,${n}\n${u}`).itens[0]; return [i.secao, i.serie, i.temporada, i.episodio]; };
  A.deepEqual(s('Filme (2020)', 'http://h/movie/u/p/1.mkv'), ['filmes', undefined, undefined, undefined]);
  A.deepEqual(s('Dark S01E02', 'http://h/series/u/p/1.mp4'), ['series', 'Dark', 1, 2]);
  A.deepEqual(s('Dark (2017) S1 E12', 'http://h/a/1.mp4'), ['series', 'Dark (2017)', 1, 12]);
  A.deepEqual(s('Dark 1x02', 'http://h/a/1.mp4'), ['series', 'Dark', 1, 2]);
  A.deepEqual(s('Lupin T2 E3 - Fim', 'http://h/a/1.mp4'), ['series', 'Lupin', 2, 3]);
  A.equal(s('Filme 1920x1080', 'http://h/a/1.mp4')[0], 'filmes');
  A.equal(s('Canal 1x2', 'http://h/live/u/p/1.ts')[0], 'canais');
});
test('segredos mascarados', () => {
  const { Texto } = carregar(BASE);
  A.equal(Texto.mascarar('erro em http://eu:senha@h.test:80/live/ana/s3nha/1.ts?x=1 agora'), 'erro em http://h.test:80/*** agora');
});
test('Xtream: endereço', () => {
  const { FonteXtream } = carregar(BASE);
  A.deepEqual(plano(FonteXtream.ler('http://h:80/get.php?username=a%40b&password=c%26d&type=m3u_plus')), { base: 'http://h:80', u: 'a@b', s: 'c&d' });
  A.equal(FonteXtream.ler('http://h/lista.m3u'), null);
  A.deepEqual(plano(FonteXtream.ler(FonteXtream.montar('http://h:80/', 'a@b', 'c&d'))), { base: 'http://h:80', u: 'a@b', s: 'c&d' });
});

test('com o provedor de teste', async (t) => {
  const s = criarServidor({ porta: 0 }), base = await s.abrir();
  t.after(() => s.fechar());
  const usar = async (url, c = carregar(BASE), o) => { const l = c.Acervo.guardar({ nome: '', url }); await c.Acervo.abrir(l.id); await c.Acervo.atualizar(o).promessa; return c; };
  const falha = (url) => usar(url).then(() => 'ok', (e) => e.codigo + (e.http || ''));

  await t.test('M3U com canais, filmes e séries', async () => {
    const c = await usar(base + '/lista.m3u'), { Acervo } = c;
    A.deepEqual(plano(Acervo.totais()), { canais: 60, filmes: 40, series: 6 });
    A.deepEqual(plano(Acervo.categorias('canais').map((x) => [x.nome, x.total])), [['Esportes', 15], ['Notícias', 15], ['HD', 15], ['Infantil', 15], ['Abertos', 15]]);
    A.equal((await Acervo.itens('filmes', 0)).length, 20);
    const [serie] = await Acervo.itens('series', 0), ep = (await Acervo.serie(serie)).episodios;
    A.deepEqual(plano(ep.map((e) => e.temporada + 'x' + e.episodio)), ['1x1', '1x2', '1x3', '1x4', '1x5', '2x1', '2x2', '2x3', '2x4', '2x5']);
    A.equal(Acervo.buscarCanais('canal 5').length, 11);
    const r = await new Promise((f) => Acervo.buscar('filmes', 'numero 1', (l, n, tot) => n === tot && f(l)));
    A.equal(r.length, 11);
    await c.Guia.atualizar();
    const g = await c.Guia.de(Acervo.canais('todos')[0]);
    A.equal(g[0].nome, 'Programa 0 & cia'); A.ok(g[0].de <= Date.now() && g[0].ate > Date.now());
  });
  await t.test('cópia guardada e L19: favoritos após trocar a senha', async () => {
    const c = await usar(base + '/lista.m3u'), { Acervo } = c, l = Acervo.atual();
    Acervo.favoritar(Acervo.canais('todos')[4]);
    Acervo.favoritar((await Acervo.itens('filmes', 0))[0]);
    A.equal(await Acervo.abrir(l.id), true);
    const f = c.fetch; c.fetch = async (u, o) => { const r = await f(u, o); return new Response((await r.text()).replace(/s3nha/g, 'NOVA'), { headers: r.headers }); };
    await Acervo.atualizar().promessa;
    c.fetch = f;
    A.equal(Acervo.guardados('favoritos', 'canais')[0].nome, 'Canal 5');
    A.match(Acervo.guardados('favoritos', 'filmes')[0].url, /NOVA/);
    A.match(Acervo.guardados('favoritos', 'canais')[0].url, /NOVA/);
  });
  await t.test('L04 Windows-1252', async () => { const { Acervo } = await usar(base + '/latin.m3u'); A.equal(Acervo.canais('todos')[0].nome, 'São João'); A.equal(Acervo.categorias('canais')[0].nome, 'Notícias'); });
  await t.test('L13, L14, L15 e recusas', async () => {
    A.equal(await falha(base + '/html'), 'nao-lista');
    A.equal(await falha(base + '/vazia'), 'vazia');
    A.equal(await falha(base + '/negada'), 'http401');
    A.equal((await usar(base + '/canal.m3u8')).Acervo.canais('todos').length, 1);
    A.equal(await falha('http://127.0.0.1:1/x'), 'rede');
  });
  await t.test('L18 e RF07: queda na metade mantém a cópia', async () => {
    const c = await usar(base + '/lista.m3u'), l = c.Acervo.atual();
    c.Acervo.guardar({ id: l.id, nome: 'x', url: base + '/metade' });
    await A.rejects(c.Acervo.atualizar().promessa, { codigo: 'metade' });
    A.equal(c.Acervo.canais('todos').length, 60);
    A.equal(await c.Acervo.abrir(l.id), true);
    A.equal(c.Acervo.canais('todos').length, 60);
  });
  await t.test('L10 e L20: repetidos e números', async () => {
    const c = carregar(BASE), t2 = '#EXTM3U\n#EXTINF:-1 tvg-chno="2",A\nhttp://h/1\n#EXTINF:-1 tvg-chno="2",A\nhttp://h/2\n#EXTINF:-1 tvg-chno="x",B\nhttp://h/3\n';
    c.fetch = async () => new Response(t2);
    await usar('http://h/l', c);
    const l = c.Acervo.canais('todos');
    A.deepEqual(plano(l.map((x) => x.numero)), [2, 1, 3]);
    A.equal(new Set(l.map((x) => x.chave)).size, 3);
  });
  await t.test('Xtream: L23, conta, séries, guia', async () => {
    const { Acervo, Guia } = await usar(base + '/get.php?username=ana&password=s3nha');
    A.equal(Acervo.tipo(), 'xtream'); A.equal(Acervo.canais('todos').length, 90);
    A.equal((await Acervo.itens('filmes', 0)).length, 70); A.equal((await Acervo.itens('filmes', 2)).length, 0);
    const r = await Acervo.serie((await Acervo.itens('series', 0))[0]);
    A.deepEqual(plano(r.episodios.map((e) => [e.temporada, e.episodio, e.extensao])), [[1, 1, 'mp4'], [1, 2, 'mp4'], [1, 3, 'mp4'], [2, 1, 'mkv'], [2, 2, 'mkv']]);
    const c1 = Acervo.canais('todos')[0], e = Acervo.endereco(c1), o = Acervo.endereco(c1, true);
    A.equal(e.url, base + '/live/ana/s3nha/1.m3u8'); A.equal(o.url, base + '/live/ana/s3nha/1.ts');
    A.equal((await Guia.de(c1))[0].nome, 'Programa às 0 ção');
    A.equal((await Acervo.filme((await Acervo.itens('filmes', 0))[0])).ano, '2021');
  });
  await t.test('L24 conta vencida, senha errada e L25 sem painel', async () => {
    s.st.conta = 'Expired'; A.equal(await falha(base + '/get.php?username=ana&password=s3nha'), 'vencida'); s.st.conta = 'Active';
    A.equal(await falha(base + '/get.php?username=ana&password=errada'), 'http401');
    s.st.semPainel = true; const { Acervo } = await usar(base + '/get.php?username=ana&password=s3nha'); s.st.semPainel = false;
    A.equal(Acervo.tipo(), 'm3u'); A.equal(Acervo.canais('todos').length, 60);
  });
  await t.test('controle dos pais', async () => {
    const { Acervo, Prefs } = await usar(base + '/get.php?username=ana&password=s3nha');
    Prefs.gravar('senha', '1234'); Prefs.gravar('travadas', ['canais|adultos']);
    A.equal(Acervo.canais('todos').length, 60); A.equal(Acervo.buscarCanais('canal x3').some((c) => c.nome === 'Canal X3'), false); A.equal(Acervo.numero(3), null);
    Acervo.liberar(true); A.equal(Acervo.canais('todos').length, 90);
  });
  await t.test('formato alternativo no M3U', async () => {
    const { Acervo } = await usar(base + '/lista.m3u'), c = Acervo.canais('todos')[0];
    A.match(Acervo.endereco(c).url, /1\.ts$/); A.match(Acervo.endereco(c, true).url, /1\.m3u8$/);
    Acervo.lembrarFormato('m3u8'); A.match(Acervo.endereco(c).url, /1\.m3u8$/);
  });
  await t.test('L17 lista de 120.000 itens', async () => {
    const t0 = Date.now(), { Acervo } = await usar(base + '/grande.m3u');
    A.deepEqual(plano(Acervo.totais()), { canais: 20000, filmes: 100000, series: 6 });
    console.log('   120 mil itens em ' + (Date.now() - t0) + ' ms neste PC');
  });
});

test('RF10: busca por palavras, sem sinais e com o mais parecido primeiro', () => {
  const { Nomes } = carregar(BASE), n = (nome, q) => Nomes.nota(Nomes.palavras(nome), Nomes.consulta(q));
  A.equal(n('Matrix (1999)', 'matrix'), 0); A.equal(n('Matrix Reloaded (2003)', 'matrix'), 1); A.equal(n('Animatrix', 'matrix'), 5);
  A.ok(n('[MCU] Homem-Aranha 1: De Volta ao Lar (2017)', 'homem aranha') >= 0); A.ok(n('Vingadores: Ultimato (2019)', 'vingadores ultimato') >= 0);
  A.ok(n('Velozes & Furiosos 7', 'velozes e furiosos') >= 0); A.ok(n('Globo SP HD', 'globo hd') >= 0); A.ok(n('X-Men', 'xmen') >= 0); A.ok(n('O Poderoso Chefão', 'chefao poderoso') >= 0);
  A.equal(n('Batman', 'matrix'), -1); A.equal(n('Batman', ' - '), -1); A.equal(n('Homem de Ferro', 'homem aranha'), -1);
});
test('RF48: nomes semelhantes', () => {
  const { Nomes } = carregar(BASE), p = (a, b) => Nomes.parecido(Nomes.titulo(a), Nomes.titulo(b)) >= 100;
  A.ok(p('Velozes & Furiosos 7 (2015)', 'Velozes e Furiosos: Desafio em Tóquio (2006)')); A.ok(p('[MCU] Homem-Aranha 2: Longe de Casa (2019)', 'Homem-Aranha: No Aranhaverso')); A.ok(p('Toy Story 3', 'Toy Story (1995)')); A.ok(p('300', '300: A Ascensão do Império'));
  A.ok(!p('Amor (2012)', 'Um Grande Amor')); A.ok(!p('Homem de Ferro', 'Homem-Aranha')); A.ok(!p('O Rei', 'O Mar'));
  A.equal(Nomes.titulo('Batman (2022) [LEG]').limpo, 'batman'); A.equal(Nomes.titulo('Batman (2022) [LEG]').ano, 2022);
});
test('RF48: semelhantes da lista, sem o próprio e sem repetir', async () => {
  const s = criarServidor({ porta: 0 }); const b = await s.abrir();
  try {
    const { Acervo } = carregar(BASE), l = Acervo.guardar({ nome: 'x', url: b + '/lista.m3u' });
    await Acervo.abrir(l.id); await Acervo.atualizar().promessa;
    const f = (await Acervo.itens('filmes', 0))[0]; let r = [];
    await new Promise((ok) => { let n = 0; Acervo.semelhantes(f, (x) => { r = x; if (++n === Acervo.categorias('filmes').length) ok(); }); });
    A.equal(r.length, 20); A.ok(!r.some((x) => x.chave === f.chave)); A.equal(new Set(r.map((x) => x.nome)).size, 20);
  } finally { await s.fechar(); }
});

test('RF47: lista enviada pelo PC vale uma vez e mantém os favoritos', () => {
  const { Acervo, Memoria } = carregar(BASE);
  const id = Acervo.receber({ nome: 'A', url: 'http://h.test/a', em: 1 });
  A.ok(id); A.equal(Acervo.receber({ nome: 'A', url: 'http://h.test/a', em: 1 }), '');
  Memoria.gravarLocal('favoritos:' + id, { canais: [1] });
  Acervo.guardar({ id, nome: 'na TV', url: 'http://h.test/tv' });
  A.equal(Acervo.receber({ nome: 'A', url: 'http://h.test/a', em: 1 }), ''); A.equal(Acervo.listas()[0].url, 'http://h.test/tv');
  A.equal(Acervo.receber({ nome: 'B', url: 'http://h.test/b', em: 2 }), id);
  A.equal(Acervo.listas().length, 1); A.equal(Acervo.listas()[0].url, 'http://h.test/b'); A.deepEqual(plano(Memoria.local('favoritos:' + id, 0)), { canais: [1] });
  A.equal(Acervo.receber({ url: '' }), ''); A.equal(Acervo.receber({ nome: 'C', url: 'http://h.test/c' }), '');
});
