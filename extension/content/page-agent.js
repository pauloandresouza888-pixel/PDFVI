/**
 * TelaIA Content Script (idempotent, Shadow-DOM isolated):
 * 1) Extracts visible viewport text, selected text, live captions, PDF.js layers, and quiz/form questions.
 * 2) Provides an interactive region snipping overlay for precise question capture.
 * 3) Renders an optional, draggable Floating HUD directly on the page.
 */

(() => {
  if (window.__telaIAAgentLoaded) {
    return;
  }
  window.__telaIAAgentLoaded = true;

  const HUD_ID = 'telaia-floating-hud-host';
  const SNIP_ID = 'telaia-snip-overlay-host';

  let hudVisible = false;
  let hudState = {
    status: 'idle',
    liveEnabled: false,
    metaLabel: '',
    rawText: '',
    error: '',
    cards: [],
  };

  function isElementVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.id === HUD_ID || el.id === SNIP_ID) return false;
    const style = window.getComputedStyle(el);
    if (!style || style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    return (
      rect.bottom >= -40 &&
      rect.top <= window.innerHeight + 40 &&
      rect.right >= 0 &&
      rect.left <= window.innerWidth
    );
  }

  function extractCaptions() {
    const selectors = [
      '.ytp-caption-window-container',
      '.captions-text',
      '[jsname="tgaKEf"]',
      '.a4cQT',
      '[data-tid="closed-captions-renderer"]',
      '[class*="caption-container"]',
      '[class*="captions"]',
    ];
    const chunks = [];
    for (const sel of selectors) {
      try {
        document.querySelectorAll(sel).forEach((el) => {
          if (!isElementVisible(el)) return;
          const text = (el.innerText || el.textContent || '').trim();
          if (text && text.length > 2) chunks.push(text);
        });
      } catch {
        // Ignore invalid selector on exotic DOMs
      }
    }
    return [...new Set(chunks)].join('\n').slice(-2500);
  }

  function extractStructuredQuestions() {
    const found = [];
    const seen = new Set();

    const candidates = document.querySelectorAll(
      '[role="listitem"], fieldset, [class*="question" i], [class*="questao" i], [data-question-id], form [role="group"]'
    );

    for (const block of candidates) {
      if (found.length >= 12) break;
      if (!isElementVisible(block)) continue;
      if (block.closest(`#${HUD_ID}`)) continue;

      const text = (block.innerText || '').trim().replace(/\n{3,}/g, '\n\n');
      if (!text || text.length < 10 || text.length > 2200) continue;

      const options = [];
      block.querySelectorAll('[role="radio"], [role="checkbox"], label, [class*="option" i], [class*="alternativa" i]').forEach((opt) => {
        const optText = (opt.innerText || opt.getAttribute('aria-label') || '').trim();
        if (optText && optText.length < 300 && !options.includes(optText)) {
          options.push(optText);
        }
      });

      const key = text.slice(0, 120);
      if (seen.has(key)) continue;
      seen.add(key);

      found.push({
        prompt: text.slice(0, 900),
        options: options.slice(0, 8),
      });
    }

    return found;
  }

  function extractVisibleViewportText() {
    // Prefer PDF.js text layer if active in viewport
    const pdfLayers = document.querySelectorAll('.textLayer, [data-page-number] .textLayer');
    if (pdfLayers.length > 0) {
      const pdfTexts = [];
      pdfLayers.forEach((layer) => {
        if (!isElementVisible(layer)) return;
        const txt = (layer.innerText || '').trim();
        if (txt) pdfTexts.push(txt);
      });
      if (pdfTexts.length > 0) {
        return pdfTexts.join('\n\n').slice(0, 7500);
      }
    }

    const walker = document.createTreeWalker(
      document.body || document.documentElement,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          const val = node.nodeValue;
          if (!val || !val.trim()) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          const tag = parent.tagName;
          if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG') {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.closest(`#${HUD_ID}, #${SNIP_ID}`)) return NodeFilter.FILTER_REJECT;
          if (!isElementVisible(parent)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      }
    );

    const lines = [];
    let totalLen = 0;
    let node;
    while ((node = walker.nextNode())) {
      const clean = node.nodeValue.replace(/\s+/g, ' ').trim();
      if (!clean) continue;
      lines.push(clean);
      totalLen += clean.length + 1;
      if (totalLen > 7500) break;
    }

    return lines.join('\n').slice(0, 7500);
  }

  function extractPageContext() {
    const selectedText = (window.getSelection()?.toString() || '').trim().slice(0, 3000);
    return {
      title: document.title || '',
      url: location.href || '',
      selectedText,
      captions: extractCaptions(),
      questionsFound: extractStructuredQuestions(),
      visibleText: extractVisibleViewportText(),
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1,
      },
    };
  }

  function startRegionSnip() {
    return new Promise((resolve) => {
      const existing = document.getElementById(SNIP_ID);
      if (existing) existing.remove();

      const hudHost = document.getElementById(HUD_ID);
      const hudWasVisible = Boolean(hudVisible && hudHost);
      if (hudWasVisible) hudHost.style.display = 'none';

      const host = document.createElement('div');
      host.id = SNIP_ID;
      host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:auto;';
      const shadow = host.attachShadow({ mode: 'open' });

      shadow.innerHTML = `
        <style>
          .backdrop {
            position: fixed; inset: 0;
            background: rgba(8, 12, 24, 0.38);
            cursor: crosshair;
            user-select: none;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          }
          .hint {
            position: fixed; top: 18px; left: 50%; transform: translateX(-50%);
            background: rgba(15, 23, 42, 0.94);
            color: #e2e8f0;
            border: 1px solid rgba(56, 189, 248, 0.45);
            padding: 8px 16px;
            border-radius: 999px;
            font-size: 13px;
            font-weight: 500;
            box-shadow: 0 12px 30px rgba(0,0,0,0.45);
            pointer-events: none;
          }
          .selection {
            position: fixed;
            display: none;
            border: 2px solid #38bdf8;
            background: rgba(56, 189, 248, 0.14);
            box-shadow: 0 0 0 9999px rgba(8, 12, 24, 0.42);
            border-radius: 6px;
            pointer-events: none;
          }
          .size-tag {
            position: absolute;
            right: 0; bottom: -26px;
            background: #0f172a;
            color: #7dd3fc;
            font-size: 11px;
            padding: 2px 7px;
            border-radius: 4px;
            border: 1px solid rgba(56,189,248,0.4);
            white-space: nowrap;
          }
        </style>
        <div class="backdrop">
          <div class="hint">TelaIA: Arraste sobre a pergunta para capturar · ESC para cancelar</div>
          <div class="selection"><span class="size-tag"></span></div>
        </div>
      `;

      const backdrop = shadow.querySelector('.backdrop');
      const box = shadow.querySelector('.selection');
      const sizeTag = shadow.querySelector('.size-tag');

      let startX = 0;
      let startY = 0;
      let dragging = false;

      const cleanup = () => {
        window.removeEventListener('keydown', onKeyDown, true);
        host.remove();
      };

      const finish = (result) => {
        cleanup();
        if (hudWasVisible) {
          setTimeout(() => {
            if (hudVisible && hudHost) hudHost.style.display = 'block';
          }, 450);
        }
        // Wait two animation frames so the overlay disappears cleanly before tab capture
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(result)));
      };

      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finish({ cancelled: true });
        }
      };

      window.addEventListener('keydown', onKeyDown, true);

      backdrop.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        box.style.display = 'block';
        box.style.left = `${startX}px`;
        box.style.top = `${startY}px`;
        box.style.width = '0px';
        box.style.height = '0px';
      });

      backdrop.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const x = Math.min(startX, e.clientX);
        const y = Math.min(startY, e.clientY);
        const w = Math.abs(e.clientX - startX);
        const h = Math.abs(e.clientY - startY);
        box.style.left = `${x}px`;
        box.style.top = `${y}px`;
        box.style.width = `${w}px`;
        box.style.height = `${h}px`;
        sizeTag.textContent = `${Math.round(w)} × ${Math.round(h)}`;
      });

      const onMouseUp = (e) => {
        if (!dragging) return;
        dragging = false;
        const x = Math.min(startX, e.clientX);
        const y = Math.min(startY, e.clientY);
        const width = Math.abs(e.clientX - startX);
        const height = Math.abs(e.clientY - startY);
        if (width < 16 || height < 16) {
          finish({ cancelled: true });
          return;
        }
        finish({
          cancelled: false,
          rect: { x, y, width, height },
          devicePixelRatio: window.devicePixelRatio || 1,
        });
      };

      backdrop.addEventListener('mouseup', onMouseUp);
      (document.documentElement || document.body).appendChild(host);
    });
  }

  function escapeHudHtml(str = '') {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ensureHud() {
    let host = document.getElementById(HUD_ID);
    if (host) return host;

    host = document.createElement('div');
    host.id = HUD_ID;
    host.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:2147483646;pointer-events:auto;';
    const shadow = host.attachShadow({ mode: 'open' });

    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        .hud {
          width: 340px;
          max-width: calc(100vw - 24px);
          background: rgba(11, 16, 30, 0.94);
          backdrop-filter: blur(14px);
          color: #f1f5f9;
          border: 1px solid rgba(56, 189, 248, 0.35);
          border-radius: 14px;
          box-shadow: 0 18px 44px rgba(0, 0, 0, 0.55);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 13px;
          overflow: hidden;
        }
        .hud-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 9px 12px;
          background: linear-gradient(90deg, rgba(14,165,233,0.16), rgba(139,92,246,0.16));
          border-bottom: 1px solid rgba(148, 163, 184, 0.16);
          cursor: grab;
          user-select: none;
        }
        .hud-title {
          display: flex;
          align-items: center;
          gap: 7px;
          font-weight: 700;
          font-size: 12.5px;
          color: #e0f2fe;
        }
        .dot {
          width: 8px; height: 8px; border-radius: 50%;
          background: #38bdf8;
        }
        .dot.live { background: #22c55e; box-shadow: 0 0 8px #22c55e; }
        .dot.busy { background: #a855f7; box-shadow: 0 0 8px #a855f7; }
        .hud-actions {
          display: flex;
          gap: 5px;
          padding: 8px 10px;
          border-bottom: 1px solid rgba(148, 163, 184, 0.12);
        }
        button {
          appearance: none;
          border: 1px solid rgba(148, 163, 184, 0.24);
          background: rgba(30, 41, 59, 0.85);
          color: #e2e8f0;
          border-radius: 8px;
          padding: 5px 9px;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s, border-color 0.15s;
        }
        button:hover { background: rgba(51, 65, 85, 0.95); border-color: rgba(56,189,248,0.5); }
        button.primary {
          background: linear-gradient(135deg, #0284c7, #6366f1);
          border-color: transparent;
          color: #fff;
        }
        button.live-on {
          background: rgba(22, 163, 74, 0.22);
          border-color: rgba(34, 197, 94, 0.65);
          color: #86efac;
        }
        .hud-body {
          max-height: 290px;
          overflow-y: auto;
          padding: 10px 12px;
        }
        .meta { font-size: 11px; color: #94a3b8; margin-bottom: 6px; }
        .card {
          background: rgba(15, 23, 42, 0.8);
          border: 1px solid rgba(56, 189, 248, 0.22);
          border-radius: 10px;
          padding: 9px;
          margin-bottom: 8px;
        }
        .card:last-child { margin-bottom: 0; }
        .q { font-size: 11.5px; color: #94a3b8; margin-bottom: 5px; }
        .a {
          font-size: 13px; font-weight: 700; color: #67e8f9;
          background: rgba(8, 145, 178, 0.16);
          border-left: 3px solid #22d3ee;
          padding: 6px 8px;
          border-radius: 6px;
          margin-bottom: 5px;
          white-space: pre-wrap;
        }
        .exp { font-size: 12px; color: #cbd5e1; line-height: 1.4; white-space: pre-wrap; }
        .empty { font-size: 12px; color: #94a3b8; }
        .err { font-size: 12px; color: #fda4af; }
        .close-btn {
          background: transparent; border: none; color: #94a3b8;
          font-size: 14px; padding: 2px 5px; line-height: 1;
        }
      </style>
      <div class="hud">
        <div class="hud-head">
          <div class="hud-title"><span class="dot"></span><span>TelaIA HUD</span></div>
          <button class="close-btn" data-act="hide" title="Ocultar HUD (Alt+Shift+H)">✕</button>
        </div>
        <div class="hud-actions">
          <button class="primary" data-act="scan">⚡ Ler Agora</button>
          <button data-act="snip">✂️ Recortar</button>
          <button data-act="live">● Ao Vivo</button>
          <button data-act="panel">Painel</button>
        </div>
        <div class="hud-body">
          <div class="empty">Clique em "Ler Agora" ou pressione Alt+Shift+Q.</div>
        </div>
      </div>
    `;

    // Dragging support
    const head = shadow.querySelector('.hud-head');
    let dragOffset = null;
    head.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      const rect = host.getBoundingClientRect();
      dragOffset = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
      head.style.cursor = 'grabbing';
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragOffset) return;
      const left = Math.max(8, Math.min(window.innerWidth - 348, e.clientX - dragOffset.dx));
      const top = Math.max(8, Math.min(window.innerHeight - 120, e.clientY - dragOffset.dy));
      host.style.left = `${left}px`;
      host.style.top = `${top}px`;
      host.style.right = 'auto';
      host.style.bottom = 'auto';
    });
    window.addEventListener('mouseup', () => {
      dragOffset = null;
      head.style.cursor = 'grab';
    });

    shadow.querySelector('.hud-actions').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'scan') chrome.runtime.sendMessage({ type: 'SCAN_ACTIVE_TAB' });
      else if (act === 'snip') chrome.runtime.sendMessage({ type: 'SNIP_ACTIVE_TAB' });
      else if (act === 'live') chrome.runtime.sendMessage({ type: 'TOGGLE_LIVE_MODE' });
      else if (act === 'panel') chrome.runtime.sendMessage({ type: 'OPEN_SIDE_PANEL' });
    });

    shadow.querySelector('[data-act="hide"]').addEventListener('click', () => {
      setHudVisibility(false);
    });

    (document.documentElement || document.body).appendChild(host);
    return host;
  }

  function renderHud() {
    const host = document.getElementById(HUD_ID);
    if (!host) return;
    host.style.display = hudVisible ? 'block' : 'none';
    if (!hudVisible) return;

    const shadow = host.shadowRoot;
    const dot = shadow.querySelector('.dot');
    const liveBtn = shadow.querySelector('[data-act="live"]');
    const body = shadow.querySelector('.hud-body');

    dot.className = 'dot';
    if (hudState.status === 'capturing' || hudState.status === 'streaming') {
      dot.classList.add('busy');
    } else if (hudState.liveEnabled) {
      dot.classList.add('live');
    }

    liveBtn.classList.toggle('live-on', Boolean(hudState.liveEnabled));
    liveBtn.textContent = hudState.liveEnabled ? '● Ao Vivo ON' : '○ Ao Vivo';

    if (hudState.error) {
      body.innerHTML = `<div class="err">${escapeHudHtml(hudState.error)}</div>`;
      return;
    }

    const parts = [];
    if (hudState.metaLabel) {
      parts.push(`<div class="meta">${escapeHudHtml(hudState.metaLabel)}</div>`);
    }

    if (hudState.cards?.length > 0) {
      for (const c of hudState.cards) {
        parts.push(
          `<div class="card">` +
            (c.question ? `<div class="q"><b>Q${c.index || 1}:</b> ${escapeHudHtml(c.question)}</div>` : '') +
            (c.directAnswer ? `<div class="a">${escapeHudHtml(c.directAnswer)}</div>` : '') +
            (c.explanation ? `<div class="exp">${escapeHudHtml(c.explanation.slice(0, 260))}${c.explanation.length > 260 ? '…' : ''}</div>` : '') +
          `</div>`
        );
      }
    } else if (hudState.rawText) {
      parts.push(`<div class="exp">${escapeHudHtml(hudState.rawText.slice(0, 500))}</div>`);
    } else if (hudState.status === 'capturing' || hudState.status === 'streaming') {
      parts.push(`<div class="empty">Lendo a tela e analisando perguntas…</div>`);
    } else {
      parts.push(`<div class="empty">Pronto. Clique em "Ler Agora" ou use Alt+Shift+Q.</div>`);
    }

    body.innerHTML = parts.join('');
  }

  function setHudVisibility(visible) {
    hudVisible = Boolean(visible);
    if (hudVisible) ensureHud();
    renderHud();
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return;

    if (msg.type === 'PING_PAGE_AGENT') {
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === 'EXTRACT_PAGE_CONTEXT') {
      try {
        sendResponse({ ok: true, context: extractPageContext() });
      } catch (err) {
        sendResponse({ ok: false, error: err.message || String(err) });
      }
      return;
    }

    if (msg.type === 'START_REGION_SNIP') {
      startRegionSnip()
        .then((res) => sendResponse({ ok: true, ...res }))
        .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
      return true;
    }

    if (msg.type === 'HUD_TOGGLE') {
      setHudVisibility(msg.visible !== undefined ? msg.visible : !hudVisible);
      sendResponse({ ok: true, visible: hudVisible });
      return;
    }

    if (msg.type === 'HUD_UPDATE') {
      hudState = { ...hudState, ...(msg.state || {}) };
      if (hudVisible) renderHud();
      sendResponse({ ok: true });
    }
  });
})();
