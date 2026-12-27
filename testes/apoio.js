// Carrega os módulos do app no mesmo escopo, como na página.
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = function carregar(arquivos, extra) {
  const loja = {};
  const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, fetch, TextDecoder, TextEncoder, Uint8Array, Promise, Map, atob, DecompressionStream, ReadableStream, Date, isFinite, parseFloat,
    localStorage: { getItem: (k) => (k in loja ? loja[k] : null), setItem: (k, v) => { loja[k] = String(v); }, removeItem: (k) => { delete loja[k]; }, clear: () => Object.keys(loja).forEach((k) => delete loja[k]) }, ...extra };
  vm.createContext(ctx);
  for (const a of arquivos) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', 'js', a + '.js'), 'utf8'), ctx, { filename: a + '.js' });
  return ctx;
};
