// Confere, empacota e assina o app, e monta o zip que vai para o PC de quem instala.
// Uso: node scripts/empacotar.js [--perfil filmes]
// lista-inicial.json na raiz ({"nome": "...", "url": "..."}) faz o app já abrir com a lista. O pacote passa a conter essa senha.
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const args = process.argv.slice(2), i = args.indexOf('--perfil'), perfil = i >= 0 ? args[i + 1] : 'filmes';
const raiz = path.join(__dirname, '..'), build = path.join(raiz, 'build'), saida = path.join(build, 'app'), inicial = path.join(raiz, 'lista-inicial.json');
function parar(m) { console.error('\n' + m); process.exit(1); }

const casa = [process.env.TIZEN_STUDIO, 'C:\\tizen-studio', path.join(os.homedir(), 'tizen-studio')].find((c) => c && fs.existsSync(path.join(c, 'tools')));
if (!casa) parar('Tizen Studio não encontrado. Aponte a variável TIZEN_STUDIO para a pasta dele.');
if (spawnSync(process.execPath, [path.join(__dirname, 'checar-compat.js')], { stdio: 'inherit' }).status) parar('Corrija os itens acima antes de empacotar.');

fs.rmSync(saida, { recursive: true, force: true });
fs.cpSync(path.join(raiz, 'app'), saida, { recursive: true });
let comLista = false;
if (fs.existsSync(inicial)) {
  let l;
  try { l = JSON.parse(fs.readFileSync(inicial, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { parar('lista-inicial.json não é um JSON válido.'); }
  if (!/^https?:\/\//i.test(l.url || '')) parar('lista-inicial.json precisa de "url" começando com http.');
  fs.writeFileSync(path.join(saida, 'js', 'lista-inicial.js'), 'window.LISTA_INICIAL = ' + JSON.stringify({ nome: l.nome || '', url: l.url, em: Math.round(fs.statSync(inicial).mtimeMs) }) + ';\n');
  comLista = true;
}
const r = spawnSync('cmd.exe', ['/d', '/c', path.join(casa, 'tools', 'ide', 'bin', 'tizen.bat'), 'package', '-t', 'wgt', '-s', perfil, '--', '.'], { cwd: saida, encoding: 'utf8' });
const wgt = fs.readdirSync(saida).find((n) => n.endsWith('.wgt'));
if (r.status || !wgt) parar('O pacote não foi criado.\n' + (r.stdout || '') + (r.stderr || ''));
fs.copyFileSync(path.join(saida, wgt), path.join(build, 'Sintonia.wgt'));

const pasta = path.join(build, 'Sintonia');
fs.rmSync(pasta, { recursive: true, force: true });
fs.cpSync(path.join(raiz, 'kit'), pasta, { recursive: true });
fs.copyFileSync(path.join(build, 'Sintonia.wgt'), path.join(pasta, 'Sintonia.wgt'));
try { require('./zip.js')(pasta, pasta + '.zip'); } catch (e) { parar(e.message); }
fs.rmSync(pasta, { recursive: true, force: true });
fs.rmSync(saida, { recursive: true, force: true });
console.log('\nPacote assinado: build/Sintonia.wgt\nPara instalar em outra casa: build/Sintonia.zip');
if (comLista) console.log('ATENÇÃO: este pacote contém o endereço e a senha da sua lista. Não o repasse a mais ninguém.');
