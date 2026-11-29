// Validação estrita no nível do texto, independente do OBJLoader do three.js
// (que é tolerante). Um importador de verdade rejeita o que passa aqui solto:
// índice de face fora do intervalo, índice 0 ou negativo, objeto sem face, etc.
import fs from 'fs';
import path from 'path';

const DIR = 'roblox-carros';
const LIMIT = 20000;
let falhas = 0;
const resumo = [];

for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.obj')).sort()) {
  const linhas = fs.readFileSync(path.join(DIR, f), 'utf8').split('\n');
  const problemas = [];
  let verts = 0, normas = 0, objs = 0;
  const facesPorObj = new Map();
  let objAtual = null;
  let maxIdx = 0, minIdx = Infinity;

  for (let i = 0; i < linhas.length; i++) {
    const L = linhas[i];
    const ln = i + 1;
    if (!L || L[0] === '#') continue;
    const parts = L.split(/\s+/);
    const tag = parts[0];

    if (tag === 'v') {
      if (parts.length !== 4) problemas.push(`linha ${ln}: "v" com ${parts.length - 1} coordenadas (esperado 3)`);
      for (const c of parts.slice(1)) {
        const n = Number(c);
        if (!Number.isFinite(n)) problemas.push(`linha ${ln}: coordenada não finita "${c}"`);
      }
      verts++;
    } else if (tag === 'vn') {
      normas++;
    } else if (tag === 'o' || tag === 'g') {
      objs++;
      objAtual = parts.slice(1).join(' ') || '(sem nome)';
      if (!facesPorObj.has(objAtual)) facesPorObj.set(objAtual, 0);
    } else if (tag === 'f') {
      if (parts.length !== 4) problemas.push(`linha ${ln}: face com ${parts.length - 1} vértices (esperado 3 — o Roblox quer triângulos)`);
      for (const tok of parts.slice(1)) {
        const raw = tok.split('/')[0];
        const n = Number(raw);
        if (!Number.isInteger(n)) { problemas.push(`linha ${ln}: índice inválido "${tok}"`); continue; }
        if (n <= 0) problemas.push(`linha ${ln}: índice ${n} <= 0 (OBJ é 1-based; 0 e negativos quebram importadores)`);
        if (n > verts) problemas.push(`linha ${ln}: índice ${n} aponta além dos ${verts} vértices declarados até aqui`);
        if (n > maxIdx) maxIdx = n;
        if (n < minIdx) minIdx = n;
      }
      if (objAtual) facesPorObj.set(objAtual, facesPorObj.get(objAtual) + 1);
    } else if (tag !== 'vt' && tag !== 's' && tag !== 'usemtl' && tag !== 'mtllib') {
      problemas.push(`linha ${ln}: tag desconhecida "${tag}"`);
    }
  }

  for (const [nome, qtd] of facesPorObj) {
    if (qtd === 0) problemas.push(`objeto "${nome}" não tem nenhuma face`);
  }

  const trisPorObj = [...facesPorObj.values()];
  const maiorPeca = trisPorObj.length ? Math.max(...trisPorObj) : 0;
  if (maiorPeca > LIMIT) problemas.push(`maior peça com ${maiorPeca} triângulos, acima do limite ${LIMIT}`);

  // densidade: índices usados vs. vértices declarados (vértice órfão não quebra, mas indica lixo)
  const orfaos = verts - maxIdx;
  if (minIdx !== Infinity && minIdx !== 1) problemas.push(`menor índice é ${minIdx}, esperado 1`);

  if (problemas.length) falhas++;
  resumo.push({ arquivo: f.replace('.obj', ''), objetos: objs, vertices: verts, faces: [...facesPorObj.values()].reduce((a, b) => a + b, 0), maiorPeca, orfaos, status: problemas.length ? `✗ ${problemas.length}` : '✓' });
  if (problemas.length) {
    console.log(`\n✗ ${f}`);
    problemas.slice(0, 6).forEach((p) => console.log(`    ${p}`));
    if (problemas.length > 6) console.log(`    … e mais ${problemas.length - 6}`);
  }
}

console.table(resumo);
const totOrfaos = resumo.reduce((s, r) => s + r.orfaos, 0);
console.log(`\nArquivos: ${resumo.length} | com problema: ${falhas} | vértices nunca referenciados: ${totOrfaos}`);
console.log(falhas ? '\nHÁ FALHAS' : '\nTodos os arquivos passam na validação estrita ✓');
process.exit(falhas ? 1 : 0);
