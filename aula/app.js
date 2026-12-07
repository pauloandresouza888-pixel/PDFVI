import { slides } from './slides-parte1.js';
import { slides2 } from './slides-parte2.js';
import { slides3 } from './slides-parte3.js';
import { wireQuizzes } from './slides-parte1.js';

const ALL = [...slides(), ...slides2(), ...slides3()];

const deck = document.getElementById('deck');
const headNum = document.getElementById('head-num');
const headTitle = document.getElementById('head-title');
const headSub = document.getElementById('head-sub');
const chaptersBox = document.getElementById('chapters');
const prog = document.getElementById('prog');
const cur = document.getElementById('cur-label');
const prev = document.getElementById('prev');
const next = document.getElementById('next');

const done = new Set();
let idx = 0;
let cinema = false;
let cinemaPause = false;

/* monta menu de capítulos */
ALL.forEach((s, i) => {
  const b = document.createElement('button');
  b.className = 'ch';
  b.innerHTML = `<span class="tick">✓</span><b>${s.num}</b><strong>${s.curto || s.titulo}</strong>`;
  b.title = s.titulo;
  b.onclick = () => go(i);
  chaptersBox.appendChild(b);
});

function updateChapters() {
  [...chaptersBox.children].forEach((b, i) => {
    b.classList.toggle('active', i === idx);
    b.classList.toggle('done', done.has(i) && i !== idx);
  });
  prog.style.width = ((done.size / ALL.length) * 100).toFixed(1) + '%';
  cur.textContent = `Capítulo ${idx + 1} de ${ALL.length}`;
}

function go(i, first = false) {
  if (first && done.size) done.delete(done.size >= ALL.length ? 0 : i);
  if (i < 0 || i >= ALL.length) return;
  if (i > idx) done.add(idx);
  if (cinema && !cinemaPause) { deck.querySelectorAll('audio').forEach(x => x.pause()); }
  idx = i;
  const s = ALL[i];
  headNum.textContent = s.num;
  headTitle.textContent = s.titulo;
  headSub.textContent = s.sub;
  deck.innerHTML = s.html;
  prev.disabled = i === 0;
  next.disabled = i === ALL.length - 1;
  next.textContent = i === ALL.length - 1 ? 'Fim ✓' : 'Próximo →';
  wireQuizzes(deck);
  // accordions genéricos
  deck.querySelectorAll('.acc > b').forEach(b => {
    if (!b.dataset.wired) { b.dataset.wired = '1'; b.onclick = () => b.parentElement.classList.toggle('open'); }
  });
  if (s.mount) s.mount(deck);
  updateChapters();
  if (cinema) setTimeout(() => playCurrentAudio(), 350);

  if (!first) window.scrollTo({ top: document.getElementById('aula').offsetTop - 74, behavior: 'smooth' });
  try { localStorage.setItem('pt-cap', i); } catch (e) {}
}

prev.onclick = () => go(idx - 1);
next.onclick = () => go(idx + 1);

/* ---------- modo cinema: toca o áudio e avança sozinho ---------- */
const cinemaBtn = document.getElementById('cinema');
function playCurrentAudio() {
  const auds = [...deck.querySelectorAll('audio')];
  if (!auds.length) return false;
  auds[0].muted = false;
  auds[0].play().catch(() => {});
  auds[0].onended = () => {
    if (!cinema) return;
    // se houver um segundo áudio (capítulo em 2 partes), toca em seguida
    if (auds[1] && !auds[1].dataset.played) {
      auds[1].dataset.played = '1';
      auds[1].play().catch(() => {});
      auds[1].onended = () => { if (cinema) go(idx + 1); };
    } else {
      setTimeout(() => { if (cinema) { cinemaPause = true; go(idx + 1); cinemaPause = false; } }, 700);
    }
  };
  return true;
}
cinemaBtn.onclick = () => {
  cinema = !cinema;
  cinemaBtn.classList.toggle('primary', cinema);
  cinemaBtn.textContent = cinema ? '⏸ Sair do cinema' : '🎬 Modo cinema';
  if (cinema) {
    if (!playCurrentAudio()) go(idx + 1);
  } else {
    deck.querySelectorAll('audio').forEach(a => a.pause());
  }
};
document.addEventListener('keydown', e => { if (e.key === 'Escape' && cinema) cinemaBtn.click(); });
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'ArrowRight') go(idx + 1);
  if (e.key === 'ArrowLeft') go(idx - 1);
});

// botões dentro do slide (voltar/avançar no rodapé)
document.addEventListener('click', e => {
  if (e.target.closest('[data-goto]')) {
    const t = e.target.closest('[data-goto]').dataset.goto;
    if (t === 'next') go(idx + 1);
    if (t === 'prev') go(idx - 1);
  }
});

/* restaura último ponto */
let start = 0;
try { const s = localStorage.getItem('pt-cap'); if (s !== null) start = Math.min(+s, ALL.length - 1); } catch (e) {}
go(start, true);
