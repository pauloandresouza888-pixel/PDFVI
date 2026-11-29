// Converte os .glb (EXT_meshopt_compression + KHR_mesh_quantization) em .obj
// prontos para o 3D Importer do Roblox Studio.
//
// Estratégia: o limite do Roblox é POR MESH (~20.000 triângulos) e esses modelos
// já vêm divididos em partes (carroceria, rodas, vidros...). Preservamos a divisão
// em vez de fundir tudo — cada parte vira um MeshPart, todas abaixo do limite.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import fs from 'fs';
import path from 'path';

globalThis.self = globalThis; // three.js espera ambiente de browser ao ler texturas

const inDir = 'modelos-3d-carros';
const outDir = 'roblox-carros';
const ROBLOX_TRI_LIMIT = 20000; // limite documentado por MeshPart
const PART_BUDGET = 18000;      // folga abaixo do limite
const TARGET_LENGTH = 6.0;      // studs: comprimento do carro no Roblox
const DEC_ERROR = 0.1;          // tolerância do simplificador (0 = não reduz nada)
const DECIMALS = 4;

fs.mkdirSync(outDir, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready]);

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

/**
 * Posições float em espaço-mundo. getX/getY/getZ aplicam a normalização do
 * KHR_mesh_quantization (os .glb vêm com posições Int16/Int8 normalizadas).
 */
function bake(mesh) {
  const src = mesh.geometry;
  const pos = src.getAttribute('position');
  const idx = src.getIndex();
  const out = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
    out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z;
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
  if (idx) geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx.array), 1));
  else {
    const seq = new Uint32Array(pos.count);
    for (let i = 0; i < pos.count; i++) seq[i] = i;
    geo.setIndex(new THREE.BufferAttribute(seq, 1));
  }
  if (mesh.matrixWorld.determinant() < 0) { // escala negativa inverte o winding
    const a = geo.getIndex().array;
    for (let t = 0; t < a.length; t += 3) { const tmp = a[t + 1]; a[t + 1] = a[t + 2]; a[t + 2] = tmp; }
  }
  // solda vértices coincidentes: sem isso quase toda aresta vira borda e nada simplifica
  geo = mergeVertices(geo, 1e-4);
  return geo;
}

/**
 * Bbox VERDADEIRA a partir dos vértices. Box3.setFromObject não serve: ele tira a
 * AABB da AABB já rotacionada, o que superestima e desloca a base do carro.
 */
function trueBounds(geos) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const g of geos) {
    const a = g.getAttribute('position').array;
    for (let i = 0; i < a.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        if (a[i + k] < min[k]) min[k] = a[i + k];
        if (a[i + k] > max[k]) max[k] = a[i + k];
      }
    }
  }
  return { min, max, size: max.map((m, k) => m - min[k]) };
}

/** Decima UMA parte. target_index_count nunca pode exceder o tamanho atual (senão o wasm aborta). */
function decimatePart(geo, budget) {
  const tris = geo.getIndex().count / 3;
  if (tris <= budget) return geo;
  const pos = new Float32Array(geo.getAttribute('position').array);
  const idx = new Uint32Array(geo.getIndex().array);
  const target = Math.min(budget * 3, idx.length - (idx.length % 3));
  const [newIdx] = MeshoptSimplifier.simplify(idx, pos, 3, target, DEC_ERROR, ['LockBorder']);
  if (!newIdx || newIdx.length < 30) return geo;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setIndex(new THREE.BufferAttribute(newIdx, 1));
  return out;
}

/**
 * Remove triângulos degenerados e vértices que nenhuma face referencia.
 *
 * Necessário depois da decimação: o simplificador devolve um índice menor mas
 * mantém o array de posições inteiro, então sobram vértices órfãos. Vértice
 * órfão recebe normal (0,0,0) do computeVertexNormals, e normal zerada é
 * exatamente o que faz o importador sombrear a peça errado.
 */
function compact(geo) {
  const srcPos = geo.getAttribute('position');
  const srcIdx = geo.getIndex();
  const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), cross = new THREE.Vector3();

  const map = new Int32Array(srcPos.count).fill(-1);
  const newPos = [];
  const newIdx = [];
  let degenerados = 0;

  for (let t = 0; t < srcIdx.count; t += 3) {
    const a = srcIdx.getX(t), b = srcIdx.getX(t + 1), c = srcIdx.getX(t + 2);
    if (a === b || b === c || a === c) { degenerados++; continue; }
    p.fromBufferAttribute(srcPos, a); q.fromBufferAttribute(srcPos, b); r.fromBufferAttribute(srcPos, c);
    ab.subVectors(q, p); ac.subVectors(r, p); cross.crossVectors(ab, ac);
    if (cross.lengthSq() === 0) { degenerados++; continue; } // área zero -> normal indefinida
    for (const v of [a, b, c]) {
      if (map[v] === -1) {
        map[v] = newPos.length / 3;
        newPos.push(srcPos.getX(v), srcPos.getY(v), srcPos.getZ(v));
      }
    }
    newIdx.push(map[a], map[b], map[c]);
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(newPos), 3));
  out.setIndex(new THREE.BufferAttribute(new Uint32Array(newIdx), 1));
  return { geo: out, degenerados, orfaos: srcPos.count - newPos.length / 3 };
}

/**
 * computeVertexNormals soma as normais das faces vizinhas e normaliza. Quando elas
 * se cancelam exatamente (vértice compartilhado por faces opostas, comum em
 * lâminas de espessura zero como emblemas e plaquetas), a soma é nula e
 * normalize() devolve (0,0,0). Normal zerada é inválida: o importador sombreia a
 * peça errado. Aqui cada uma dessas é substituída pela normal plana de uma das
 * faces do vértice; se nenhuma existir, por (0,1,0).
 */
function fixZeroNormals(geo, nrm) {
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), n = new THREE.Vector3();
  const vizinhos = new Map();
  for (let t = 0; t < idx.count; t += 3) {
    for (let k = 0; k < 3; k++) {
      const v = idx.getX(t + k);
      if (!vizinhos.has(v)) vizinhos.set(v, []);
      vizinhos.get(v).push(t);
    }
  }
  let reparadas = 0;
  for (let v = 0; v < nrm.count; v++) {
    const x = nrm.getX(v), y = nrm.getY(v), z = nrm.getZ(v);
    if (x * x + y * y + z * z > 1e-12) continue;
    let ok = false;
    for (const t of vizinhos.get(v) || []) {
      a.fromBufferAttribute(pos, idx.getX(t));
      b.fromBufferAttribute(pos, idx.getX(t + 1));
      c.fromBufferAttribute(pos, idx.getX(t + 2));
      ab.subVectors(b, a); ac.subVectors(c, a); n.crossVectors(ab, ac);
      if (n.lengthSq() > 0) { n.normalize(); nrm.setXYZ(v, n.x, n.y, n.z); ok = true; break; }
    }
    if (!ok) nrm.setXYZ(v, 0, 1, 0);
    reparadas++;
  }
  nrm.needsUpdate = true;
  return reparadas;
}

const sanitize = (s) => s.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 48) || 'part';
const fmt = (n) => n.toFixed(DECIMALS);

const report = [];
for (const file of fs.readdirSync(inDir).filter((f) => f.endsWith('.glb')).sort()) {
  const name = path.basename(file, '.glb');
  process.stdout.write(`${name.padEnd(28)}`);
  try {
    const buf = fs.readFileSync(path.join(inDir, file));
    const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
    gltf.scene.updateMatrixWorld(true);

    // 1) assa todas as partes para espaço-mundo
    const meshes = [];
    gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    if (!meshes.length) { console.log('IGNORADO: sem malhas'); report.push({ name, skipped: true, reason: 'sem malhas' }); continue; }
    let parts = meshes.map((m) => ({ src: m, geo: bake(m) }));

    // Descarta planos de chão/assoalho: peça essencialmente plana E com nome de chão.
    // Exige as duas condições — derrubar toda peça plana apagaria detalhes legítimos.
    // Feito ANTES da bbox, senão o plano infla as medidas do carro.
    const GROUND_RE = /ground|floor|chao|chão|piso|suelo|terreno/i;
    const droppedGround = [];
    parts = parts.filter(({ src, geo }) => {
      if (!GROUND_RE.test(src.name || '')) return true;
      const b = trueBounds([geo]).size;
      const flat = Math.min(...b) < 0.01;
      if (flat) droppedGround.push(src.name);
      return !flat;
    });
    if (droppedGround.length) console.log(` [removido plano de chão: ${droppedGround.join(', ')}]`);
    if (!parts.length) { console.log('IGNORADO: só havia plano de chão'); report.push({ name, skipped: true, reason: 'só havia plano de chão' }); continue; }

    // 2) transforma com a bbox verdadeira dos vértices
    const B = trueBounds(parts.map((p) => p.geo));
    const [sx, sy, sz] = B.size;
    const L = Math.max(sx, sy, sz), M = [sx, sy, sz].sort((a, b) => a - b)[1], S = Math.min(sx, sy, sz);
    const r1 = S / L, r2 = M / L; // altura e largura relativas ao comprimento
    if (r1 < 0.2 || r1 > 0.6 || r2 < 0.3 || r2 > 0.65) {
      console.log(`IGNORADO: proporções não batem com um carro (altura ${r1.toFixed(2)}x, largura ${r2.toFixed(2)}x do comprimento)`);
      report.push({ name, skipped: true, reason: `proporções inválidas (altura ${r1.toFixed(2)}x, largura ${r2.toFixed(2)}x)` });
      continue;
    }

    const scale = TARGET_LENGTH / L;
    const cx = (B.min[0] + B.max[0]) / 2, cz = (B.min[2] + B.max[2]) / 2;
    const rotate = sx > sz; // frente no -Z, como o VehicleSeat do Roblox espera

    let totalTris = 0, maxPart = 0, decimatedParts = 0, totOrfaos = 0, totDegenerados = 0, normaisReparadas = 0;
    const dims = { x: [-Infinity, Infinity], y: [-Infinity, Infinity], z: [-Infinity, Infinity] };
    const built = [];

    for (let pi = 0; pi < parts.length; pi++) {
      const { src } = parts[pi];
      let geo = parts[pi].geo;

      // aplica a transformação global direto nos vértices
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = (pos.getX(i) - cx) * scale, y = (pos.getY(i) - B.min[1]) * scale, z = (pos.getZ(i) - cz) * scale;
        if (rotate) pos.setXYZ(i, z, y, -x);
        else pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;

      const before = geo.getIndex().count / 3;
      geo = decimatePart(geo, PART_BUDGET);
      // compacta: sem isso sobram vértices órfãos, que recebem normal (0,0,0)
      const comp = compact(geo);
      geo = comp.geo;
      totOrfaos += comp.orfaos;
      totDegenerados += comp.degenerados;
      const tris = geo.getIndex().count / 3;
      if (tris < before) decimatedParts++;
      totalTris += tris;
      maxPart = Math.max(maxPart, tris);

      // métricas da peça já no espaço do Roblox
      const idx = geo.getIndex();
      const p2 = geo.getAttribute('position');
      let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < p2.count; i++) {
        const x = p2.getX(i), y = p2.getY(i), z = p2.getZ(i);
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        if (x > dims.x[0]) dims.x[0] = x; if (x < dims.x[1]) dims.x[1] = x;
        if (y > dims.y[0]) dims.y[0] = y; if (y < dims.y[1]) dims.y[1] = y;
        if (z > dims.z[0]) dims.z[0] = z; if (z < dims.z[1]) dims.z[1] = z;
      }

      built.push({
        srcName: src.name || `part_${pi}`,
        p2, idx,
        center: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
        h: maxY - minY, w: maxX - minX, d: maxZ - minZ, minY,
      });
    }

    // Frente no -Z, VERIFICADA por peças nomeadas. Alinhar o eixo mais longo ao Z
    // não diz qual ponta é a frente — sem isto o carro andaria de ré.
    // 'traseira' é testado primeiro: "farol_traseiro" contém "farol".
    const REAR_RE = /traseir|traz|lanterna|rear|tail|back|brake|boot|porta.malas|_bt\b/i;
    const FRONT_RE = /frontal|front|frente|diant|headlight|farois|farol|frontbump|bonnet|capô|hood|grade|_fl\b|_fr\b/i;
    let frontChecked = false, flipped = false, frontHow = '';
    {
      const fz = [], rz = [];
      for (const b of built) {
        const n = b.srcName.toLowerCase();
        if (REAR_RE.test(n)) rz.push(b.center[2]);
        else if (FRONT_RE.test(n)) fz.push(b.center[2]);
      }
      const media = (a) => a.reduce((s, v) => s + v, 0) / a.length;
      // Alvo: frente em -Z (z negativo) e traseira em +Z.
      let needFlip = null;
      if (fz.length && rz.length) {
        const sep = media(fz) - media(rz);
        if (Math.abs(sep) > 0.4) { needFlip = sep > 0; frontHow = 'frente+traseira nomeadas'; }
      } else if (fz.length) {
        // só peças de frente: elas devem ficar em z < 0
        if (Math.abs(media(fz)) > 0.4) { needFlip = media(fz) > 0; frontHow = 'só frente nomeada'; }
      } else if (rz.length) {
        // só peças de traseira: elas devem ficar em z > 0
        if (Math.abs(media(rz)) > 0.4) { needFlip = media(rz) < 0; frontHow = 'só traseira nomeada'; }
      }
      if (needFlip !== null) {
        frontChecked = true;
        flipped = needFlip;
        if (flipped) { // gira 180° em Y: rotação própria, preserva o winding
          for (const b of built) {
            const p = b.p2;
            for (let k = 0; k < p.count; k++) p.setXYZ(k, -p.getX(k), p.getY(k), -p.getZ(k));
            b.center[0] = -b.center[0]; b.center[2] = -b.center[2];
          }
        }
      }
    }

    // Rodas: candidata é peça baixa, quase quadrada na planta e encostada no chão.
    // Pega no máx. 4, as maiores, uma por quadrante — senão peça pequena vira "roda".
    const cand = built
      .map((b, i) => ({ i, b }))
      .filter(({ b }) =>
        b.h > 0.05 && b.h < TARGET_LENGTH * 0.34 && b.minY < TARGET_LENGTH * 0.12 &&
        b.w > 0.05 && b.d > 0.05 && Math.max(b.w, b.d) / Math.min(b.w, b.d) < 2.2)
      .sort((a, z) => z.b.h - a.b.h);
    const wheelSet = new Set();
    const usedQuadrant = new Set();
    for (const { i, b } of cand) {
      if (wheelSet.size >= 4) break;
      const q = `${b.center[0] > 0 ? 'R' : 'L'}${b.center[2] > 0 ? 'B' : 'F'}`;
      if (usedQuadrant.has(q)) continue;
      usedQuadrant.add(q);
      wheelSet.add(i);
    }

    // escreve o OBJ
    let lines = [
      `# ${name} — convertido para o Roblox Studio`,
      `# 1 unidade = 1 stud | comprimento = ${TARGET_LENGTH} studs | base em y=0`,
      frontChecked
        ? `# frente no -Z (VERIFICADA por peças nomeadas${flipped ? '; girado 180°' : '; já estava correta'})`
        : `# ATENÇÃO: frente no -Z NÃO verificada — nenhuma peça nomeada como farol/lanterna. Confirme no Studio.`,
      `# ${wheelSet.size} peça(s) identificada(s) como roda: ${[...wheelSet].map((i) => built[i].srcName).join(', ') || 'nenhuma'}`,
    ];
    let vOffset = 1, wheels = 0;
    for (let i = 0; i < built.length; i++) {
      const { srcName, p2, idx } = built[i];
      const isWheel = wheelSet.has(i);
      if (isWheel) wheels++;

      // Normais: sem "vn" o importador do Roblox pode cair no fallback [0,1,0] e o
      // carro entra com sombreamento errado ou preto. Como os vértices foram soldados,
      // as arestas duras já não existem na topologia — normais suaves por vértice são
      // o que combina com essa geometria. Uma normal por vértice, índice igual ao do
      // vértice, então a face fica "f v//v".
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', p2);
      g.setIndex(idx);
      g.computeVertexNormals();
      const nrm = g.getAttribute('normal');
      const reparadas = fixZeroNormals(g, nrm);
      normaisReparadas += reparadas;

      lines.push(`o ${isWheel ? `wheel_${wheels}` : sanitize(srcName)}`);
      for (let k = 0; k < p2.count; k++) lines.push(`v ${fmt(p2.getX(k))} ${fmt(p2.getY(k))} ${fmt(p2.getZ(k))}`);
      for (let k = 0; k < nrm.count; k++) lines.push(`vn ${fmt(nrm.getX(k))} ${fmt(nrm.getY(k))} ${fmt(nrm.getZ(k))}`);
      for (let t = 0; t < idx.count; t += 3) {
        const a = idx.getX(t) + vOffset, b = idx.getX(t + 1) + vOffset, c = idx.getX(t + 2) + vOffset;
        lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
      }
      vOffset += p2.count;
    }

    const outPath = path.join(outDir, name + '.obj');
    fs.writeFileSync(outPath, lines.join('\n') + '\n');
    const kb = Math.round(fs.statSync(outPath).size / 1024);
    const bx = dims.x[0] - dims.x[1], by = dims.y[0] - dims.y[1], bz = dims.z[0] - dims.z[1];
    const okAll = maxPart <= ROBLOX_TRI_LIMIT;
    console.log(
      ` ${String(kb).padStart(5)} KB | ${String(parts.length).padStart(3)} partes | total ${String(totalTris).padStart(6)}` +
      ` | maior peça ${String(maxPart).padStart(5)}${decimatedParts ? ` (${decimatedParts} decim.)` : ''}` +
      ` | rodas ${String(wheels).padStart(2)} | ${bx.toFixed(2)}x${by.toFixed(2)}x${bz.toFixed(2)}` +
      ` | frente ${frontChecked ? (flipped ? '✓ girada' : '✓ ok') + ` (${frontHow})` : '? NÃO VERIFICADA'}` +
      `${totOrfaos || totDegenerados || normaisReparadas ? ` | limpos ${totOrfaos} órfãos, ${totDegenerados} degenerados, ${normaisReparadas} normais` : ''} | ${okAll ? '✓' : '✗ ACIMA'}`
    );
    report.push({ name, file: `roblox-carros/${name}.obj`, kb, parts: parts.length, tris: totalTris, maxPartTris: maxPart, decimatedParts, wheels, frontChecked, flipped, frontHow, orfaosRemovidos: totOrfaos, degeneradosRemovidos: totDegenerados, normaisReparadas, fits: okAll, dims: [bx, by, bz].map((n) => +n.toFixed(2)) });
  } catch (e) {
    console.log(`ERRO: ${e.message}`);
    report.push({ name, error: e.message });
  }
}

fs.writeFileSync(path.join(outDir, 'relatorio.json'), JSON.stringify(report, null, 2));
const ok = report.filter((r) => r.fits);
console.log(`\n=== ${ok.length} prontos | ${report.filter((r) => r.skipped).length} ignorados | ${report.filter((r) => r.error).length} com erro (de ${report.length}) ===`);
for (const r of report.filter((x) => x.skipped || x.error)) console.log(`   - ${r.name}: ${r.reason || r.error}`);
