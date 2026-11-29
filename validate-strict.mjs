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
  const vertsUsados = new Set();
  let maxNrmIdx = 0, minNrmIdx = Infinity, normaisRuins = 0;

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
      if (parts.length !== 4) problemas.push(`linha ${ln}: "vn" com ${parts.length - 1} componentes (esperado 3)`);
      const [x, y, z] = parts.slice(1).map(Number);
      if (![x, y, z].every(Number.isFinite)) problemas.push(`linha ${ln}: normal não finita "${L}"`);
      else {
        // normal precisa ter comprimento ~1; zero ou NaN faz o importador sombrear errado
        const tam = Math.hypot(x, y, z);
        if (Math.abs(tam - 1) > 0.02) { normaisRuins++; if (normaisRuins <= 3) problemas.push(`linha ${ln}: normal com comprimento ${tam.toFixed(4)} (esperado 1)`); }
      }
      normas++;
    } else if (tag === 'o' || tag === 'g') {
      objs++;
      objAtual = parts.slice(1).join(' ') || '(sem nome)';
      if (!facesPorObj.has(objAtual)) facesPorObj.set(objAtual, 0);
    } else if (tag === 'f') {
      if (parts.length !== 4) problemas.push(`linha ${ln}: face com ${parts.length - 1} vértices (esperado 3 — o Roblox quer triângulos)`);
      for (const tok of parts.slice(1)) {
        // formatos válidos: v | v/vt | v//vn | v/vt/vn
        const campos = tok.split('/');
        const n = Number(campos[0]);
        if (!Number.isInteger(n)) { problemas.push(`linha ${ln}: índice de vértice inválido "${tok}"`); continue; }
        if (n <= 0) problemas.push(`linha ${ln}: índice ${n} <= 0 (OBJ é 1-based; 0 e negativos quebram importadores)`);
        if (n > verts) problemas.push(`linha ${ln}: índice ${n} aponta além dos ${verts} vértices declarados até aqui`);
        if (n > maxIdx) maxIdx = n;
        if (n < minIdx) minIdx = n;
        if (n > 0) vertsUsados.add(n);

        // índice de normal: campo 3 quando existe (v//vn ou v/vt/vn)
        if (campos.length >= 3 && campos[2] !== '') {
          const ni = Number(campos[2]);
          if (!Number.isInteger(ni)) problemas.push(`linha ${ln}: índice de normal inválido "${tok}"`);
          else {
            if (ni <= 0) problemas.push(`linha ${ln}: normal ${ni} <= 0`);
            if (ni > normas) problemas.push(`linha ${ln}: normal ${ni} aponta além das ${normas} normais declaradas até aqui`);
            if (ni > maxNrmIdx) maxNrmIdx = ni;
            if (ni < minNrmIdx) minNrmIdx = ni;
          }
        } else if (campos.length === 1) {
          problemas.push(`linha ${ln}: face "${tok}" sem normal — o importador do Roblox pode sombrear errado`);
        }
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

  // Órfão = vértice que nenhuma face referencia. Não pode ser "verts - maxIdx":
  // isso só pega órfãos no FIM do array e deixa passar os do meio (foram 44.878
  // despercebidos assim). Vértice órfão ganha normal (0,0,0), que é justamente
  // o que faz o importador sombrear a peça errado.
  const orfaos = verts - vertsUsados.size;
  if (orfaos > 0) problemas.push(`${orfaos} vértice(s) que nenhuma face referencia (ganham normal 0,0,0)`);
  if (minIdx !== Infinity && minIdx !== 1) problemas.push(`menor índice é ${minIdx}, esperado 1`);

  // normais: precisa haver uma por vértice, todas referenciadas a partir de 1
  if (normas === 0) problemas.push('nenhuma normal (vn) no arquivo — o importador do Roblox pode sombrear errado');
  else {
    if (normas !== verts) problemas.push(`${normas} normais para ${verts} vértices (esperado 1:1)`);
    if (minNrmIdx !== 1) problemas.push(`menor índice de normal é ${minNrmIdx}, esperado 1`);
    if (maxNrmIdx > normas) problemas.push(`face referencia normal ${maxNrmIdx} mas só há ${normas}`);
  }

  if (problemas.length) falhas++;
  resumo.push({ arquivo: f.replace('.obj', ''), objetos: objs, vertices: verts, normais: normas, faces: [...facesPorObj.values()].reduce((a, b) => a + b, 0), maiorPeca, orfaos, status: problemas.length ? `✗ ${problemas.length}` : '✓' });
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
