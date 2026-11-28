/**
 * Incremental parser for structured Question/Answer blocks streamed by the AI,
 * plus an XSS-safe Markdown-to-HTML renderer for explanations and follow-ups.
 */

export function parseStructuredResponse(rawText = '') {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { status: 'empty', summary: '', questions: [] };
  }

  if (/^NO_NEW_QUESTION\b/i.test(trimmed)) {
    return { status: 'no_new_question', summary: '', questions: [] };
  }

  if (/^NO_QUESTION_FOUND\b/i.test(trimmed)) {
    const summary = trimmed.replace(/^NO_QUESTION_FOUND\b[:\-\s]*/i, '').trim();
    return { status: 'no_question_found', summary, questions: [] };
  }

  // Split by ### PERGUNTA N (tolerating slight variations like ## PERGUNTA 1 or **PERGUNTA 1**)
  const headingRegex = /(?:^|\n)(?:#{1,4}\s*PERGUNTA\s*(\d+)|(?:\*\*PERGUNTA\s*(\d+)\*\*))\s*\n/gi;
  const matches = [...trimmed.matchAll(headingRegex)];

  if (matches.length === 0) {
    // Tolerate streaming before ### PERGUNTA 1 finishes or partial structured fields
    if (/\*\*(?:Pergunta identificada|Resposta Direta):?\*\*/i.test(trimmed)) {
      const card = parseQuestionBlock(trimmed, 1);
      return { status: 'questions', summary: '', questions: [card] };
    }
    return { status: 'raw', summary: trimmed, questions: [] };
  }

  const questions = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : trimmed.length;
    const block = trimmed.slice(start, end).trim();
    const explicitNum = Number(matches[i][1] || matches[i][2]) || (i + 1);
    questions.push(parseQuestionBlock(block, explicitNum));
  }

  return { status: 'questions', summary: '', questions };
}

function parseQuestionBlock(blockText, index) {
  const fields = {
    index,
    question: '',
    type: '',
    directAnswer: '',
    confidence: '',
    explanation: '',
    raw: blockText,
  };

  // Ordered labels we expect in each block
  const labelPattern = /(?:^|\n)\s*\*\*(Pergunta identificada|Tipo|Resposta Direta|Confian[çc]a|Explica[çc][ãa]o)\s*:?\*\*\s*/gi;
  const labelMatches = [...blockText.matchAll(labelPattern)];

  if (labelMatches.length === 0) {
    fields.explanation = blockText;
    return fields;
  }

  for (let i = 0; i < labelMatches.length; i++) {
    const rawLabel = labelMatches[i][1].toLowerCase();
    const valStart = labelMatches[i].index + labelMatches[i][0].length;
    const valEnd = i + 1 < labelMatches.length ? labelMatches[i + 1].index : blockText.length;
    const value = blockText.slice(valStart, valEnd).trim();

    if (rawLabel.startsWith('pergunta')) fields.question = value;
    else if (rawLabel.startsWith('tipo')) fields.type = value;
    else if (rawLabel.startsWith('resposta')) fields.directAnswer = value;
    else if (rawLabel.startsWith('confian')) fields.confidence = value;
    else if (rawLabel.startsWith('explica')) fields.explanation = value;
  }

  return fields;
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineMarkdown(escapedLine) {
  let out = escapedLine;
  // Inline code `...`
  const codeSpans = [];
  out = out.replace(/`([^`]+)`/g, (_, code) => {
    const token = `\u0000CODE${codeSpans.length}\u0000`;
    codeSpans.push(`<code class="md-inline-code">${code}</code>`);
    return token;
  });

  // Safe links [label](https://...)
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    return `<a class="md-link" href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });

  // Bold **...** and italic *...*
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');

  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSpans[Number(idx)] || '');
  return out;
}

/**
 * Renders safe HTML from markdown (escapes all raw HTML first, handles code fences, lists, headings, paragraphs).
 */
export function renderSafeMarkdown(markdown = '') {
  const input = String(markdown || '').replace(/\r\n/g, '\n');
  if (!input.trim()) return '';

  const fenceParts = input.split(/```([a-zA-Z0-9_+-]*)[ \t]*\n([\s\S]*?)```/g);
  const htmlParts = [];

  for (let i = 0; i < fenceParts.length; i += 3) {
    const textSegment = fenceParts[i] || '';
    htmlParts.push(renderMarkdownBlocks(textSegment));

    if (i + 2 < fenceParts.length) {
      const lang = escapeHtml((fenceParts[i + 1] || 'text').trim());
      const code = escapeHtml(fenceParts[i + 2].replace(/\n$/, ''));
      htmlParts.push(
        `<div class="md-code-wrap">` +
          `<div class="md-code-head"><span class="md-code-lang">${lang || 'código'}</span>` +
          `<button type="button" class="md-copy-code" data-copy-code="1">Copiar</button></div>` +
          `<pre class="md-pre"><code>${code}</code></pre>` +
        `</div>`
      );
    }
  }

  return htmlParts.join('');
}

function renderMarkdownBlocks(segment) {
  if (!segment.trim()) return '';
  const lines = segment.split('\n');
  const out = [];
  let inUl = false;
  let inOl = false;
  let paraBuffer = [];

  const flushPara = () => {
    if (paraBuffer.length === 0) return;
    const joined = paraBuffer.map((l) => renderInlineMarkdown(escapeHtml(l))).join('<br>');
    out.push(`<p class="md-p">${joined}</p>`);
    paraBuffer = [];
  };

  const closeLists = () => {
    if (inUl) {
      out.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      out.push('</ol>');
      inOl = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      flushPara();
      closeLists();
      continue;
    }

    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      flushPara();
      closeLists();
      const level = Math.min(hMatch[1].length + 2, 6);
      out.push(`<h${level} class="md-h">${renderInlineMarkdown(escapeHtml(hMatch[2]))}</h${level}>`);
      continue;
    }

    const ulMatch = line.match(/^\s*[-*•]\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul class="md-list">');
        inUl = true;
      }
      out.push(`<li>${renderInlineMarkdown(escapeHtml(ulMatch[1]))}</li>`);
      continue;
    }

    const olMatch = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (olMatch) {
      flushPara();
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        out.push('<ol class="md-list">');
        inOl = true;
      }
      out.push(`<li>${renderInlineMarkdown(escapeHtml(olMatch[1]))}</li>`);
      continue;
    }

    closeLists();
    paraBuffer.push(line);
  }

  flushPara();
  closeLists();
  return out.join('');
}
