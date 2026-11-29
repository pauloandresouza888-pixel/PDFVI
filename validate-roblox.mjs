// Valida os .obj gerados lendo-os de volta (mesmo caminho que o importador percorre).
import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import fs from 'fs';
import path from 'path';

const LIMIT = 20000;
const loader = new OBJLoader();
let allOk = true;
const rows = [];

for (const f of fs.readdirSync('roblox-carros').filter(x => x.endsWith('.obj')).sort()) {
  const txt = fs.readFileSync(path.join('roblox-carros', f), 'utf8');
  const root = loader.parse(txt);
  const parts = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry;
    parts.push({ name: o.name, tris: (g.index ? g.index.count : g.getAttribute('position').count) / 3, geo: g });
  });
  const bb = new THREE.Box3().setFromObject(root);
  const sz = bb.getSize(new THREE.Vector3());
  const maxTris = Math.max(...parts.map(p => p.tris));
  const total = parts.reduce((s, p) => s + p.tris, 0);
  const verts = parts.reduce((s, p) => s + p.geo.getAttribute('position').count, 0);
  let nan = 0;
  parts.forEach(p => { const a = p.geo.getAttribute('position').array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) nan++; });

  const checks = {
    partes: parts.length > 0,
    limite: maxTris <= LIMIT,
    comprimento6: Math.abs(Math.max(sz.x, sz.z) - 6) < 0.02,
    baseNoChao: Math.abs(bb.min.y) < 0.001,
    semNaN: nan === 0,
    alturaSensata: sz.y / Math.max(sz.x, sz.z) > 0.2 && sz.y / Math.max(sz.x, sz.z) < 0.6,
  };
  const ok = Object.values(checks).every(Boolean);
  if (!ok) allOk = false;
  rows.push({ modelo: f.replace('.obj', ''), partes: parts.length, tris: total, maiorPeca: maxTris, verts,
    dim: `${sz.x.toFixed(1)}x${sz.y.toFixed(1)}x${sz.z.toFixed(1)}`, ok: ok ? '✓' : '✗ ' + Object.entries(checks).filter(([,v])=>!v).map(([k])=>k).join(',') });
}
console.table(rows);
const over = rows.filter(r => r.maiorPeca > LIMIT);
console.log(`\nTotal: ${rows.length} arquivos | ${rows.reduce((s,r)=>s+r.tris,0).toLocaleString()} triângulos | maior peça geral: ${Math.max(...rows.map(r=>r.maiorPeca)).toLocaleString()} (limite ${LIMIT.toLocaleString()})`);
console.log(`Acima do limite: ${over.length} | Todos os checks passaram: ${allOk}`);
