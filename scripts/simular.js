// Abre o app num navegador deste PC, com AVPlay de mentira e o provedor de teste. Não substitui a TV.
// Uso: node scripts/simular.js   e abra http://localhost:8110
const http = require('http'), fs = require('fs'), path = require('path');
const app = path.join(__dirname, '..', 'app'), TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), nome = u === '/' ? '/index.html' : u;
  const arq = u === '/simulador.js' ? path.join(__dirname, 'simulador.js') : path.join(app, nome);
  if (u !== '/simulador.js' && !arq.startsWith(app + path.sep)) { r.writeHead(403); return r.end(); }
  fs.readFile(arq, (e, b) => {
    if (e) { r.writeHead(404); return r.end(); }
    if (nome === '/index.html') b = Buffer.from(b.toString().replace('$WEBAPIS/webapis/webapis.js', 'simulador.js'));
    r.writeHead(200, { 'Content-Type': (TIPOS[path.extname(arq)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' });
    r.end(b);
  });
}).listen(8110, '127.0.0.1', () => console.log('App: http://localhost:8110'));
require('./servidor-teste.js')().abrir().then((b) => console.log(`Lista M3U: ${b}/lista.m3u\nXtream: servidor ${b}, usuário ana, senha s3nha`));
