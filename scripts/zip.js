// Compacta uma pasta ou arquivo com o jar do JDK. O Compress-Archive do Windows grava os nomes com "\" e o zip se desfaz errado fora do Windows.
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const base = 'C:\\Program Files\\Java';
module.exports = function compactar(de, para) {
  const jdk = [process.env.JAVA_HOME, ...(fs.existsSync(base) ? fs.readdirSync(base).map((d) => path.join(base, d)) : [])].find((d) => d && fs.existsSync(path.join(d, 'bin', 'jar.exe')));
  if (!jdk) throw new Error('JDK não encontrado. Aponte JAVA_HOME para ele.');
  fs.rmSync(para, { force: true });
  const r = spawnSync(path.join(jdk, 'bin', 'jar.exe'), ['cfM', para, '-C', path.dirname(de), path.basename(de)], { encoding: 'utf8' });
  if (r.error || r.status) throw new Error('Não foi possível criar ' + path.basename(para) + ': ' + (r.error ? r.error.message : r.stderr));
};
