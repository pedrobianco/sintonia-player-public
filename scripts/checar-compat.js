// Falha se o app usar algo que o Chromium 47 (TV de 2017) não conhece.
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..', 'app');
const JS = { 'getAll sem alternativa': /^(?!.*\? o\.getAll).*\.getAll(Keys)?\(/, desestruturação: /\b(var|let|const)\s*[[{]/, 'parâmetro padrão': /function\s*\w*\([^)]*=/, '**': /[\w)]\s*\*\*\s*[\w(]/, async: /\basync\b|\bawait\b/, 'Object.entries/values': /Object\.(entries|values)\(/, URLSearchParams: /URLSearchParams/, 'NodeList.forEach': /querySelectorAll\([^)]*\)\.forEach/, 'evento.key': /\be\.key\b/, IntersectionObserver: /IntersectionObserver/, '?.': /\?\.[a-zA-Z_[(]/, '??': /\?\?/, 'spread de objeto': /\{\s*\.\.\./, padStart: /\.pad(Start|End)\(/, flat: /\.flat(Map)?\(/, finally: /\.finally\(/,
  AbortController: /AbortController/, replaceAll: /\.replaceAll\(/, matchAll: /\.matchAll\(/, fromEntries: /fromEntries/, 'catch sem parâmetro': /catch\s*\{/,
  ResizeObserver: /ResizeObserver/, 'for await': /for await/, 'regex s/lookbehind': /\(\?<[=!]/, 'campo privado': /this\.#/, BigInt: /BigInt|\d+n\b/, globalThis: /globalThis/, at: /\.at\(/, module: /type="module"/, replaceChildren: /replaceChildren|\.append\(/, isConnected: /isConnected\b/ };
const CSS = { 'var()': /var\(--/, sticky: /sticky/, grid: /display:\s*grid|grid-template/, gap: /[;{\s](row-|column-)?gap:/, 'aspect-ratio': /aspect-ratio/, inset: /[;{]inset:/, 'min/max/clamp': /:\s*(min|max|clamp)\(/, 'cor #rrggbbaa': /#[0-9a-f]{8}\b/i, ':is/:where': /:(is|where|has|focus-visible)\b/, 'backdrop-filter': /backdrop-filter/, 'overflow clip': /overflow:\s*clip/ };
let erros = 0;
(function anda(d) {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n);
    if (fs.statSync(p).isDirectory()) { anda(p); continue; }
    const regras = /\.js$/.test(n) ? { ...JS, ...{ grid: CSS.grid, 'aspect-ratio': CSS['aspect-ratio'] } } : /\.css$/.test(n) ? CSS : /\.html$/.test(n) ? { module: JS.module } : {};
    fs.readFileSync(p, 'utf8').replace(/\/\*[^]*?\*\//g, (c) => c.replace(/[^\n]/g, '')).split('\n').forEach((l, i) => { for (const k in regras) if (regras[k].test(l)) { erros++; console.log(`${path.relative(raiz, p)}:${i + 1} usa ${k}: ${l.trim().slice(0, 100)}`); } });
    if (/\.css$/.test(n)) for (const m of fs.readFileSync(p, 'utf8').matchAll(/font(?:-size)?:[^;}]*?(\d+)px/g)) if (+m[1] < 24) { erros++; console.log(`${n}: texto de ${m[1]}px, mínimo 24`); }
  }
})(raiz);
console.log(erros ? `${erros} problema(s)` : 'Compatível com o Chromium 47');
process.exit(erros ? 1 : 0);
