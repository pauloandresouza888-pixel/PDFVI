/**
 * Question deduplication & lightweight visual frame-difference helpers for Live Mode.
 */

export function normalizeQuestionText(text = '') {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeNormalized(normText = '') {
  if (!normText) return new Set();
  const tokens = normText.split(' ').filter((w) => w.length > 1);
  return new Set(tokens);
}

export function computeTextSimilarity(a = '', b = '') {
  const na = normalizeQuestionText(a);
  const nb = normalizeQuestionText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const minLen = Math.min(na.length, nb.length);
    const maxLen = Math.max(na.length, nb.length);
    if (minLen / maxLen >= 0.72) return 0.9;
  }

  const ta = tokenizeNormalized(na);
  const tb = tokenizeNormalized(nb);
  if (ta.size === 0 || tb.size === 0) return 0;

  let intersection = 0;
  for (const tok of ta) {
    if (tb.has(tok)) intersection++;
  }
  const union = ta.size + tb.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function isDuplicateQuestion(candidateText, recentQuestions = [], threshold = 0.72) {
  if (!candidateText || !recentQuestions?.length) return false;
  for (const prev of recentQuestions) {
    if (computeTextSimilarity(candidateText, prev) >= threshold) {
      return true;
    }
  }
  return false;
}

export function filterNewParsedQuestions(parsedQuestions = [], recentQuestions = [], threshold = 0.72) {
  const accepted = [];
  const seen = [...recentQuestions];
  for (const q of parsedQuestions) {
    const probe = q.question || q.directAnswer || '';
    if (!probe) continue;
    if (!isDuplicateQuestion(probe, seen, threshold)) {
      accepted.push(q);
      seen.push(probe);
    }
  }
  return accepted;
}

/**
 * Computes a compact 9x8 grayscale luma sample array (72 bytes) + 64-bit dHash bits
 * from RGBA image pixels (e.g. from OffscreenCanvas.getContext('2d').getImageData(0,0,9,8).data).
 */
export function computeVisualSignatureFromRGBA(rgbaBytes, width = 9, height = 8) {
  const lumas = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const r = rgbaBytes[idx] || 0;
    const g = rgbaBytes[idx + 1] || 0;
    const b = rgbaBytes[idx + 2] || 0;
    lumas[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }

  const bits = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width - 1; x++) {
      const left = lumas[y * width + x];
      const right = lumas[y * width + x + 1];
      bits.push(left > right ? 1 : 0);
    }
  }
  return { lumas, bits };
}

export function hasSignificantVisualChange(prevSig, nextSig, {
  minHammingBits = 4,
  minMeanLumaDiff = 3.5,
} = {}) {
  if (!prevSig || !nextSig) return true;

  let hamming = 0;
  const len = Math.min(prevSig.bits.length, nextSig.bits.length);
  for (let i = 0; i < len; i++) {
    if (prevSig.bits[i] !== nextSig.bits[i]) hamming++;
  }

  let lumaDiffSum = 0;
  const n = Math.min(prevSig.lumas.length, nextSig.lumas.length);
  for (let i = 0; i < n; i++) {
    lumaDiffSum += Math.abs(prevSig.lumas[i] - nextSig.lumas[i]);
  }
  const meanDiff = n > 0 ? lumaDiffSum / n : 255;

  return hamming >= minHammingBits || meanDiff >= minMeanLumaDiff;
}
