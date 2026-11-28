/**
 * TelaIA Side Panel UI Controller.
 * Connects to the background Service Worker, streams real-time Question/Answer cards,
 * manages External Desktop Screen Sharing (getDisplayMedia), History, and Quick Settings.
 */

import { testProviderConnection } from '../shared/ai-client.js';
import {
  checkChromeAIAvailability,
  runChromeBuiltInAI,
} from '../shared/chrome-ai.js';
import {
  computeVisualSignatureFromRGBA,
  hasSignificantVisualChange,
} from '../shared/dedupe.js';
import {
  buildScreenUserPrompt,
  buildSystemPrompt,
} from '../shared/prompts.js';
import {
  INTELLIGENCE_MODES,
  PROVIDERS,
  getProviderMeta,
  isProviderKeyless,
} from '../shared/providers.js';
import {
  escapeHtml,
  parseStructuredResponse,
  renderSafeMarkdown,
} from '../shared/response-parser.js';
import {
  clearHistory,
  getHistory,
  getSettings,
  saveSettings,
} from '../shared/storage.js';

const $ = (id) => document.getElementById(id);

let currentSettings = null;
let port = null;
let isBusy = false;
let liveEnabled = false;
let externalStream = null;
let externalLiveTimer = null;
let externalLastSig = null;
let externalBusy = false;
let latestCandidates = [];
let followUpHistory = [];
let chromeAiAbortController = null;

function connectPort() {
  try {
    port = chrome.runtime.connect({ name: 'telaia-panel' });
    port.onMessage.addListener(handleWorkerEvent);
    port.onDisconnect.addListener(() => {
      port = null;
      setTimeout(connectPort, 600);
    });
  } catch {
    setTimeout(connectPort, 1000);
  }
}

function showView(viewId) {
  for (const el of document.querySelectorAll('.view')) {
    el.classList.toggle('hidden', el.id !== viewId);
    el.classList.toggle('active', el.id === viewId);
  }
  $('btnViewHistory').classList.toggle('active', viewId === 'viewHistory');
  $('btnViewSettings').classList.toggle('active', viewId === 'viewSettings');
}

function hasProviderConfigured(settings, providerId) {
  const pid = providerId || settings.activeProvider;
  const cfg = settings.providers?.[pid];
  if (!cfg) return false;
  if (pid === 'chrome_ai') return true;
  if (pid === 'custom') return Boolean(cfg.baseUrl?.trim());
  return Boolean(cfg.apiKey?.trim());
}

function updateHeaderBadge() {
  if (!currentSettings) return;
  const pid = currentSettings.activeProvider;
  const meta = getProviderMeta(pid);
  const cfg = currentSettings.providers?.[pid] || {};
  const mode = currentSettings.intelligenceMode;

  let text = '';
  if (mode === INTELLIGENCE_MODES.CONSENSUS) {
    text = `🏆 Consenso · ${meta.shortName}`;
  } else if (mode === INTELLIGENCE_MODES.SMART) {
    text = `🧠 ${cfg.smartModel || meta.defaultSmartModel}`;
  } else if (mode === INTELLIGENCE_MODES.INSTANT) {
    text = `⚡ ${cfg.fastModel || meta.defaultFastModel}`;
  } else {
    text = `🤖 Auto · ${meta.shortName}`;
  }
  $('activeModelBadge').textContent = text;
}

function syncControlsFromSettings() {
  if (!currentSettings) return;
  $('quickProviderSelect').value = currentSettings.activeProvider;
  $('quickCaptureSelect').value = currentSettings.captureMode || 'hybrid';

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === currentSettings.intelligenceMode);
  });

  const configured = hasProviderConfigured(currentSettings, currentSettings.activeProvider);
  $('setupBanner').classList.toggle('hidden', configured);
  if (!configured) {
    $('setupProviderSelect').value = currentSettings.activeProvider;
    const isKeyless = isProviderKeyless(currentSettings.activeProvider);
    $('setupApiKeyInput').classList.toggle('hidden', isKeyless);
  }

  updateHeaderBadge();
}

function setBusyState(busy, label = 'Analisando tela…') {
  isBusy = busy;
  $('btnStop').classList.toggle('hidden', !busy);
  $('statusBar').classList.toggle('hidden', !busy);
  if (busy) {
    $('statusText').textContent = label;
    $('errorAlert').classList.add('hidden');
  }
}

function updateLiveButtonUI(enabled) {
  liveEnabled = Boolean(enabled);
  const btn = $('btnLiveToggle');
  btn.classList.toggle('active-live', liveEnabled);
  $('liveToggleLabel').textContent = liveEnabled ? 'Ao Vivo: ON' : 'Ao Vivo: OFF';
}

function showError(msg) {
  setBusyState(false);
  const el = $('errorAlert');
  el.textContent = msg;
  el.classList.remove('hidden');
}

function clearError() {
  $('errorAlert').classList.add('hidden');
}

function confidenceBadgeClass(conf = '') {
  const c = conf.toLowerCase();
  if (c.includes('alta')) return 'badge-conf-alta';
  if (c.includes('baixa')) return 'badge-conf-baixa';
  return 'badge-conf-media';
}

function renderConsensusBox(candidates = []) {
  latestCandidates = candidates;
  const box = $('consensusBox');
  if (!candidates || candidates.length === 0) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');

  const chipsHtml = candidates.map((c) => {
    const icon = c.status === 'done' ? '✓' : c.status === 'error' ? '✕' : '⏳';
    const cls = c.status === 'done' ? 'done' : c.status === 'error' ? 'error' : '';
    return `<span class="c-chip ${cls}">${icon} ${escapeHtml(c.providerLabel)} (${escapeHtml(c.model)})</span>`;
  }).join('');
  $('consensusChips').innerHTML = chipsHtml;

  const detailsHtml = candidates.map((c) => {
    const body = c.status === 'error'
      ? `<span style="color:#fda4af">Erro: ${escapeHtml(c.error || 'Falha')}</span>`
      : renderSafeMarkdown(c.text || 'Processando…');
    return `
      <div class="candidate-panel">
        <div class="candidate-title">${escapeHtml(c.providerLabel)} · ${escapeHtml(c.model)}</div>
        <div>${body}</div>
      </div>
    `;
  }).join('');
  $('consensusDetails').innerHTML = detailsHtml;
}

function renderResults({ parsed, rawText = '', meta = null, isStreaming = false } = {}) {
  const container = $('resultsContainer');
  if (!parsed || parsed.status === 'empty') {
    return;
  }

  if (parsed.status === 'no_question_found') {
    container.innerHTML = `
      <div class="q-card">
        <div class="q-card-head">
          <div class="q-badges"><span class="badge badge-type">Tela analisada</span></div>
        </div>
        <div class="q-prompt-box">Nenhuma pergunta explícita encontrada na tela.</div>
        <div class="q-explain">${renderSafeMarkdown(parsed.summary || rawText)}</div>
      </div>
    `;
    return;
  }

  if (parsed.status === 'raw') {
    container.innerHTML = `
      <div class="q-card">
        <div class="q-card-head">
          <div class="q-badges">
            <span class="badge badge-num">Resposta IA</span>
            ${meta ? `<span class="badge badge-type">${escapeHtml(meta.providerLabel)} · ${escapeHtml(meta.model)}</span>` : ''}
          </div>
        </div>
        <div class="q-explain">${renderSafeMarkdown(rawText)}</div>
      </div>
    `;
    return;
  }

  const cardsHtml = parsed.questions.map((q) => {
    const confClass = confidenceBadgeClass(q.confidence);
    return `
      <article class="q-card">
        <div class="q-card-head">
          <div class="q-badges">
            <span class="badge badge-num">PERGUNTA ${q.index}</span>
            ${q.type ? `<span class="badge badge-type">${escapeHtml(q.type)}</span>` : ''}
            ${q.confidence ? `<span class="badge ${confClass}">Confiança: ${escapeHtml(q.confidence)}</span>` : ''}
          </div>
          ${meta && q.index === 1 ? `<span class="badge badge-type">${escapeHtml(meta.model)}</span>` : ''}
        </div>

        ${q.question ? `<div class="q-prompt-box">${escapeHtml(q.question)}</div>` : ''}

        ${q.directAnswer ? `
          <div class="q-answer-box">
            <div class="q-answer-label">
              <span>Resposta Direta</span>
              <button type="button" class="mini-btn" data-copy-answer="1">Copiar</button>
            </div>
            <div class="q-answer-text">${escapeHtml(q.directAnswer)}</div>
          </div>
        ` : ''}

        ${q.explanation ? `
          <div class="q-explain">${renderSafeMarkdown(q.explanation)}</div>
        ` : ''}
      </article>
    `;
  }).join('');

  const escalateHtml = !isStreaming ? `
    <div class="result-footer-actions">
      <button type="button" class="mini-btn" id="btnRetrySmart">🧠 Reanalisar com IA Mais Esperta</button>
      <button type="button" class="mini-btn" id="btnRetryConsensus">🏆 Validar com Consenso Multi-IA</button>
    </div>
  ` : '';

  container.innerHTML = cardsHtml + escalateHtml;

  // Bind escalate buttons
  const smartBtn = $('btnRetrySmart');
  if (smartBtn) {
    smartBtn.addEventListener('click', () => triggerScan({ intelligenceOverride: INTELLIGENCE_MODES.SMART }));
  }
  const consBtn = $('btnRetryConsensus');
  if (consBtn) {
    consBtn.addEventListener('click', () => triggerScan({ intelligenceOverride: INTELLIGENCE_MODES.CONSENSUS }));
  }
}

function renderFollowUpMessages() {
  const el = $('followUpContainer');
  if (followUpHistory.length === 0) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }
  el.classList.remove('hidden');
  el.innerHTML = followUpHistory.map((m) => {
    if (m.role === 'user') {
      return `<div class="msg-bubble msg-user">${escapeHtml(m.text)}</div>`;
    }
    return `<div class="msg-bubble msg-ai">${renderSafeMarkdown(m.text || 'Pensando…')}</div>`;
  }).join('');
  el.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

function handleWorkerEvent(msg) {
  if (!msg || !msg.type) return;

  if (msg.type === 'SCAN_STATUS') {
    clearError();
    setBusyState(true, `Lendo "${msg.title || 'tela'}"…`);
  } else if (msg.type === 'SCAN_META') {
    const fb = msg.meta?.fallbackReason ? ` · ${msg.meta.fallbackReason}` : '';
    setBusyState(true, `${msg.meta.providerLabel} (${msg.meta.model}) analisando…${fb}`);
    if (msg.meta?.mode !== INTELLIGENCE_MODES.CONSENSUS) {
      $('consensusBox').classList.add('hidden');
    }
  } else if (msg.type === 'CHROME_AI_SCREEN_TASK') {
    runChromeScreenTask(msg.task);
  } else if (msg.type === 'CHROME_AI_FOLLOWUP_TASK') {
    runChromeFollowUpTask(msg);
  } else if (msg.type === 'SCAN_THUMBNAIL') {
    if (msg.thumbnailDataUrl) {
      $('capturedThumbImg').src = msg.thumbnailDataUrl;
      $('thumbDetails').classList.remove('hidden');
    }
  } else if (msg.type === 'CONSENSUS_PROGRESS') {
    renderConsensusBox(msg.candidates);
  } else if (msg.type === 'SCAN_STREAM') {
    setBusyState(true, msg.meta ? `Gerando com ${msg.meta.model}…` : 'Respondendo…');
    renderResults({ parsed: msg.parsed, rawText: msg.rawText, meta: msg.meta, isStreaming: true });
  } else if (msg.type === 'SCAN_COMPLETE') {
    setBusyState(false);
    if (msg.candidates?.length) renderConsensusBox(msg.candidates);
    renderResults({ parsed: msg.parsed, rawText: msg.rawText, meta: msg.meta, isStreaming: false });
    if (msg.thumbnailDataUrl) {
      $('capturedThumbImg').src = msg.thumbnailDataUrl;
      $('thumbDetails').classList.remove('hidden');
    }
  } else if (msg.type === 'SCAN_ERROR') {
    if (msg.fallbackTask) {
      tryChromeAiQuotaRescue(msg.fallbackTask, msg.error);
    } else {
      showError(msg.error);
    }
  } else if (msg.type === 'SCAN_ABORTED') {
    setBusyState(false);
  } else if (msg.type === 'LIVE_STATE') {
    updateLiveButtonUI(msg.liveEnabled);
  } else if (msg.type === 'LIVE_HEARTBEAT') {
    if (liveEnabled && !isBusy) {
      $('statusBar').classList.remove('hidden');
      $('statusSpinner').classList.add('hidden');
      $('statusText').textContent = `Ao Vivo ativo · última checagem ${new Date().toLocaleTimeString('pt-BR')} (sem novas perguntas)`;
    }
  } else if (msg.type === 'FOLLOWUP_START') {
    followUpHistory.push({ role: 'user', text: msg.question });
    followUpHistory.push({ role: 'assistant', text: '' });
    renderFollowUpMessages();
    setBusyState(true, 'Respondendo continuação…');
  } else if (msg.type === 'FOLLOWUP_STREAM') {
    const last = followUpHistory[followUpHistory.length - 1];
    if (last && last.role === 'assistant') {
      last.text = msg.text;
      renderFollowUpMessages();
    }
  } else if (msg.type === 'FOLLOWUP_COMPLETE') {
    setBusyState(false);
    const last = followUpHistory[followUpHistory.length - 1];
    if (last && last.role === 'assistant') {
      last.text = msg.text;
      renderFollowUpMessages();
    }
  } else if (msg.type === 'FOLLOWUP_ERROR') {
    setBusyState(false);
    showError(msg.error);
  }
}

async function tryChromeAiQuotaRescue(task, cloudError) {
  const avail = await checkChromeAIAvailability();
  if (!avail.supported) {
    showError(cloudError);
    return;
  }
  await runChromeScreenTask({ ...task, quotaFallback: true });
}

async function runChromeScreenTask(task) {
  if (!task) return;
  if (chromeAiAbortController) chromeAiAbortController.abort();
  chromeAiAbortController = new AbortController();

  const meta = {
    providerId: 'chrome_ai',
    providerLabel: task.quotaFallback ? 'Chrome IA Local (Fallback 429)' : 'Chrome IA Local',
    model: 'gemini-nano',
    tier: 'fast',
  };

  clearError();
  $('consensusBox').classList.add('hidden');
  if (task.thumbnailDataUrl) {
    $('capturedThumbImg').src = task.thumbnailDataUrl;
    $('thumbDetails').classList.remove('hidden');
  }
  setBusyState(true, `${meta.providerLabel} analisando…`);

  try {
    const systemPrompt = buildSystemPrompt({
      mode: task.mode || 'instant',
      answerStyle: currentSettings?.answerStyle || 'balanced',
      responseLanguage: currentSettings?.responseLanguage || 'pt-BR',
    });
    const userPrompt = buildScreenUserPrompt({
      mode: task.mode || 'instant',
      pageContext: task.pageContext,
      recentQuestions: task.recentQuestions || [],
      userHint: task.userHint || '',
    });

    const fullText = await runChromeBuiltInAI({
      systemPrompt,
      userPrompt,
      imageDataUrl: task.imageDataUrl,
      signal: chromeAiAbortController.signal,
      onDownloadProgress: (loaded) => {
        const pct = Math.round((Number(loaded) || 0) * 100);
        setBusyState(true, `Baixando Gemini Nano local no Chrome (${pct}%)…`);
      },
      onDelta: (_d, full) => {
        const parsed = parseStructuredResponse(full);
        if (parsed.status === 'no_new_question') return;
        renderResults({ parsed, rawText: full, meta, isStreaming: true });
      },
    });

    const saved = await chrome.runtime.sendMessage({
      type: 'CHROME_AI_COMPLETE',
      task,
      rawText: fullText,
      meta,
    });
    setBusyState(false);
    renderResults({
      parsed: saved?.parsed || parseStructuredResponse(fullText),
      rawText: fullText,
      meta,
      isStreaming: false,
    });
  } catch (err) {
    await chrome.runtime.sendMessage({ type: 'CLEAR_PENDING_CHROME_AI' }).catch(() => {});
    if (err?.name === 'AbortError') {
      setBusyState(false);
      return;
    }
    showError(err?.message || String(err));
  } finally {
    chromeAiAbortController = null;
  }
}

async function runChromeFollowUpTask({ question, imageDataUrl, pageContext }) {
  followUpHistory.push({ role: 'user', text: question });
  followUpHistory.push({ role: 'assistant', text: '' });
  renderFollowUpMessages();
  setBusyState(true, 'Chrome IA Local respondendo…');

  try {
    const systemPrompt = buildSystemPrompt({
      mode: 'followup',
      answerStyle: currentSettings?.answerStyle || 'balanced',
      responseLanguage: currentSettings?.responseLanguage || 'pt-BR',
    });
    const ctxText = pageContext?.visibleText
      ? `Contexto da tela:\n${pageContext.visibleText.slice(0, 3500)}\n\nPergunta: ${question}`
      : question;
    const text = await runChromeBuiltInAI({
      systemPrompt,
      userPrompt: ctxText,
      imageDataUrl,
      onDelta: (_d, full) => {
        const last = followUpHistory[followUpHistory.length - 1];
        if (last && last.role === 'assistant') {
          last.text = full;
          renderFollowUpMessages();
        }
      },
    });
    const last = followUpHistory[followUpHistory.length - 1];
    if (last && last.role === 'assistant') {
      last.text = text;
      renderFollowUpMessages();
    }
    setBusyState(false);
  } catch (err) {
    showError(err?.message || String(err));
  }
}

async function triggerScan(extra = {}) {
  clearError();
  followUpHistory = [];
  renderFollowUpMessages();

  if (externalStream && !extra.forceTab) {
    return captureAndAnalyzeExternalFrame('instant', extra.intelligenceOverride || null);
  }

  setBusyState(true, 'Capturando tela…');
  try {
    await chrome.runtime.sendMessage({ type: 'SCAN_ACTIVE_TAB', ...extra });
  } catch (err) {
    showError(err?.message || String(err));
  }
}

async function triggerSnip() {
  clearError();
  setBusyState(true, 'Selecione a área da pergunta na página…');
  try {
    await chrome.runtime.sendMessage({ type: 'SNIP_ACTIVE_TAB' });
  } catch (err) {
    showError(err?.message || String(err));
  }
}

async function startExternalScreenShare() {
  clearError();
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 5, max: 15 } },
      audio: false,
    });
    externalStream = stream;
    externalLastSig = null;

    const video = $('shareVideo');
    video.srcObject = stream;
    await video.play().catch(() => {});

    $('sharePreviewBox').classList.remove('hidden');
    $('btnShareScreen').classList.add('active-share');
    $('btnShareScreen').innerHTML = '<span>🖥️ Compartilhando</span>';

    stream.getVideoTracks()[0]?.addEventListener('ended', stopExternalScreenShare);

    // Automatically scan first shared frame after short settle
    setTimeout(() => {
      if (externalStream) captureAndAnalyzeExternalFrame('instant');
    }, 350);
  } catch (err) {
    if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
      showError(`Não foi possível iniciar compartilhamento de tela: ${err.message}`);
    }
  }
}

function stopExternalScreenShare() {
  if (externalLiveTimer) {
    clearInterval(externalLiveTimer);
    externalLiveTimer = null;
  }
  if (externalStream) {
    externalStream.getTracks().forEach((t) => t.stop());
    externalStream = null;
  }
  $('shareVideo').srcObject = null;
  $('sharePreviewBox').classList.add('hidden');
  $('btnShareScreen').classList.remove('active-share');
  $('btnShareScreen').innerHTML = '<span>🖥️ Compartilhar Tela</span>';
}

async function captureAndAnalyzeExternalFrame(mode = 'instant', intelligenceOverride = null) {
  const video = $('shareVideo');
  if (!externalStream || !video.videoWidth || !video.videoHeight) return;

  const maxW = 1760;
  const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
  const w = Math.max(1, Math.round(video.videoWidth * scale));
  const h = Math.max(1, Math.round(video.videoHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, w, h);

  if (mode === 'live') {
    const sigCanvas = document.createElement('canvas');
    sigCanvas.width = 9;
    sigCanvas.height = 8;
    const sCtx = sigCanvas.getContext('2d');
    sCtx.drawImage(canvas, 0, 0, 9, 8);
    const rgba = sCtx.getImageData(0, 0, 9, 8).data;
    const sig = computeVisualSignatureFromRGBA(rgba, 9, 8);
    if (!hasSignificantVisualChange(externalLastSig, sig)) {
      return;
    }
    externalLastSig = sig;
  }

  const imageDataUrl = canvas.toDataURL('image/jpeg', 0.9);
  await chrome.runtime.sendMessage({
    type: 'ANALYZE_EXTERNAL_FRAME',
    imageDataUrl,
    label: 'Tela / Janela compartilhada',
    mode,
    intelligenceOverride,
  });
}

async function toggleLiveMode() {
  if (externalStream) {
    const next = !liveEnabled;
    updateLiveButtonUI(next);
    if (next) {
      const intervalMs = Math.max(2000, (Number(currentSettings?.liveIntervalSec) || 3) * 1000);
      externalLiveTimer = setInterval(async () => {
        if (externalBusy || !externalStream) return;
        externalBusy = true;
        try {
          await captureAndAnalyzeExternalFrame('live');
        } finally {
          externalBusy = false;
        }
      }, intervalMs);
    } else if (externalLiveTimer) {
      clearInterval(externalLiveTimer);
      externalLiveTimer = null;
    }
    return;
  }

  const res = await chrome.runtime.sendMessage({ type: 'TOGGLE_LIVE_MODE' });
  updateLiveButtonUI(Boolean(res?.liveEnabled));
}

async function renderHistoryView() {
  const list = await getHistory();
  const container = $('historyList');
  if (!list.length) {
    container.innerHTML = '<div class="empty-state"><p>Nenhuma captura salva ainda.</p></div>';
    return;
  }
  container.innerHTML = list.map((item) => {
    const date = new Date(item.createdAt).toLocaleString('pt-BR');
    const firstQ = item.parsed?.questions?.[0];
    const preview = firstQ?.directAnswer || firstQ?.question || item.rawText.slice(0, 120);
    return `
      <div class="history-item" data-history-id="${escapeHtml(item.id)}">
        <div class="history-title">${escapeHtml(item.title)}</div>
        <div class="history-meta">${escapeHtml(date)} · ${escapeHtml(item.meta?.model || 'IA')}</div>
        <div class="history-preview">${escapeHtml(preview)}</div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.history-item').forEach((card) => {
    card.addEventListener('click', () => {
      const item = list.find((x) => x.id === card.dataset.historyId);
      if (!item) return;
      showView('viewScanner');
      if (item.candidates?.length) renderConsensusBox(item.candidates);
      else $('consensusBox').classList.add('hidden');
      renderResults({
        parsed: item.parsed || parseStructuredResponse(item.rawText),
        rawText: item.rawText,
        meta: item.meta,
        isStreaming: false,
      });
    });
  });
}

function populateQuickSettingsForm(providerIdOverride = null) {
  const providerSelect = $('cfgProvider');
  if (providerSelect.options.length === 0) {
    for (const p of Object.values(PROVIDERS)) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      providerSelect.appendChild(opt);
    }
  }

  const pid = providerIdOverride || currentSettings.activeProvider;
  providerSelect.value = pid;
  const meta = getProviderMeta(pid);
  const cfg = currentSettings.providers[pid] || {};

  $('cfgApiKey').value = cfg.apiKey || '';
  $('cfgApiKey').placeholder = meta.keyPlaceholder;
  $('cfgApiKey').closest('.field').classList.toggle('hidden', isProviderKeyless(pid) && pid !== 'custom');
  $('cfgBaseUrl').value = cfg.baseUrl || meta.baseUrl;
  $('cfgBaseUrlField').classList.toggle('hidden', pid !== 'custom');

  if (meta.docsUrl) {
    $('cfgKeyLink').href = meta.docsUrl;
    $('cfgKeyLink').classList.remove('hidden');
  } else {
    $('cfgKeyLink').classList.add('hidden');
  }

  const fillModelSelect = (selectEl, customEl, currentVal, fallbackVal) => {
    selectEl.innerHTML = '';
    let matched = false;
    for (const m of meta.models) {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label;
      if (m.id === currentVal) matched = true;
      selectEl.appendChild(opt);
    }
    const customOpt = document.createElement('option');
    customOpt.value = '__custom__';
    customOpt.textContent = 'Outro (digitar ID abaixo)…';
    selectEl.appendChild(customOpt);

    if (matched) {
      selectEl.value = currentVal;
      customEl.value = '';
    } else if (currentVal) {
      selectEl.value = '__custom__';
      customEl.value = currentVal;
    } else {
      selectEl.value = fallbackVal;
      customEl.value = '';
    }
  };

  fillModelSelect($('cfgFastModelSelect'), $('cfgFastModelCustom'), cfg.fastModel, meta.defaultFastModel);
  fillModelSelect($('cfgSmartModelSelect'), $('cfgSmartModelCustom'), cfg.smartModel, meta.defaultSmartModel);

  $('cfgAnswerStyle').value = currentSettings.answerStyle || 'balanced';
  $('cfgResponseLanguage').value = currentSettings.responseLanguage || 'pt-BR';
  $('cfgLiveInterval').value = String(currentSettings.liveIntervalSec || 3);
  $('cfgLiveIntervalLabel').textContent = `${currentSettings.liveIntervalSec || 3}s`;
  $('cfgFeedback').textContent = '';
}

function readQuickSettingsFromForm() {
  const pid = $('cfgProvider').value;
  const meta = getProviderMeta(pid);
  const fastCustom = $('cfgFastModelCustom').value.trim();
  const smartCustom = $('cfgSmartModelCustom').value.trim();
  const fastModel = fastCustom || ($('cfgFastModelSelect').value === '__custom__' ? meta.defaultFastModel : $('cfgFastModelSelect').value);
  const smartModel = smartCustom || ($('cfgSmartModelSelect').value === '__custom__' ? meta.defaultSmartModel : $('cfgSmartModelSelect').value);

  return {
    activeProvider: pid,
    answerStyle: $('cfgAnswerStyle').value,
    responseLanguage: $('cfgResponseLanguage').value,
    liveIntervalSec: Number($('cfgLiveInterval').value) || 3,
    providers: {
      [pid]: {
        ...(currentSettings.providers[pid] || {}),
        apiKey: $('cfgApiKey').value.trim(),
        baseUrl: ($('cfgBaseUrl').value.trim() || meta.baseUrl),
        fastModel,
        smartModel,
      },
    },
  };
}

function bindEvents() {
  $('btnScanNow').addEventListener('click', () => triggerScan());
  $('btnSnipNow').addEventListener('click', triggerSnip);
  $('btnStop').addEventListener('click', () => {
    if (chromeAiAbortController) chromeAiAbortController.abort();
    chrome.runtime.sendMessage({ type: 'ABORT_ACTIVE_RUN' });
  });
  $('btnLiveToggle').addEventListener('click', toggleLiveMode);

  $('btnShareScreen').addEventListener('click', () => {
    if (externalStream) stopExternalScreenShare();
    else startExternalScreenShare();
  });
  $('btnScanSharedFrame').addEventListener('click', () => captureAndAnalyzeExternalFrame('instant'));
  $('btnStopShare').addEventListener('click', stopExternalScreenShare);

  $('btnClearSession').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'CLEAR_LIVE_QUESTIONS' });
    followUpHistory = [];
    renderFollowUpMessages();
    $('consensusBox').classList.add('hidden');
    $('thumbDetails').classList.add('hidden');
    clearError();
    $('resultsContainer').innerHTML = `
      <div class="empty-state">
        <div class="empty-hero">👁️✨</div>
        <h3>Pronto para uma nova captura</h3>
        <p>Clique em <strong>⚡ Ler Tela Agora</strong> ou use <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Q</kbd>.</p>
      </div>
    `;
  });

  $('btnToggleHud').addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'HUD_TOGGLE_REQUEST' });
  });

  $('btnViewHistory').addEventListener('click', async () => {
    await renderHistoryView();
    showView('viewHistory');
  });

  $('btnViewSettings').addEventListener('click', () => {
    populateQuickSettingsForm();
    showView('viewSettings');
  });

  document.querySelectorAll('[data-back-scanner]').forEach((btn) => {
    btn.addEventListener('click', () => showView('viewScanner'));
  });

  $('btnClearHistory').addEventListener('click', async () => {
    await clearHistory();
    await renderHistoryView();
  });

  // Intelligence Mode strip
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      currentSettings = await saveSettings({ intelligenceMode: btn.dataset.mode });
      syncControlsFromSettings();
    });
  });

  $('quickProviderSelect').addEventListener('change', async (e) => {
    currentSettings = await saveSettings({ activeProvider: e.target.value });
    syncControlsFromSettings();
  });

  $('quickCaptureSelect').addEventListener('change', async (e) => {
    currentSettings = await saveSettings({ captureMode: e.target.value });
  });

  // Quick Setup Onboarding
  $('setupProviderSelect').addEventListener('change', (e) => {
    const pid = e.target.value;
    const meta = getProviderMeta(pid);
    $('setupApiKeyInput').placeholder = meta.keyPlaceholder;
    $('setupApiKeyInput').classList.toggle('hidden', isProviderKeyless(pid));
  });

  $('btnSaveQuickKey').addEventListener('click', async () => {
    const pid = $('setupProviderSelect').value;
    const key = $('setupApiKeyInput').value.trim();
    const fb = $('setupFeedback');
    if (!isProviderKeyless(pid) && !key) {
      fb.className = 'setup-feedback err';
      fb.textContent = 'Cole uma chave de API válida primeiro.';
      return;
    }
    currentSettings = await saveSettings({
      activeProvider: pid,
      providers: {
        [pid]: {
          ...currentSettings.providers[pid],
          apiKey: key,
        },
      },
    });
    fb.className = 'setup-feedback ok';
    fb.textContent = 'Chave salva! Lendo agora…';
    syncControlsFromSettings();
    setTimeout(() => { fb.textContent = ''; }, 1800);
  });

  $('btnOpenFullOptions').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('btnOpenOptionsTab').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('btnManageAllProviders').addEventListener('click', () => chrome.runtime.openOptionsPage());

  // Quick Settings View
  $('cfgProvider').addEventListener('change', (e) => {
    populateQuickSettingsForm(e.target.value);
  });

  $('cfgLiveInterval').addEventListener('input', (e) => {
    $('cfgLiveIntervalLabel').textContent = `${e.target.value}s`;
  });

  $('btnSaveQuickSettings').addEventListener('click', async () => {
    const patch = readQuickSettingsFromForm();
    currentSettings = await saveSettings(patch);
    syncControlsFromSettings();
    const fb = $('cfgFeedback');
    fb.className = 'setup-feedback ok';
    fb.textContent = 'Configurações salvas!';
  });

  $('btnTestConn').addEventListener('click', async () => {
    const patch = readQuickSettingsFromForm();
    const pid = patch.activeProvider;
    const cfg = patch.providers[pid];
    const fb = $('cfgFeedback');
    fb.className = 'setup-feedback';
    fb.textContent = 'Testando conexão…';
    try {
      if (pid === 'chrome_ai') {
        const avail = await checkChromeAIAvailability();
        if (!avail.supported) {
          throw new Error('Chrome IA Local indisponível neste navegador (requer Chrome 138+ com Gemini Nano habilitado).');
        }
        fb.className = 'setup-feedback ok';
        fb.textContent = `Chrome IA Local disponível (${avail.multimodal ? 'Texto + Visão' : 'Somente Texto'}, status: ${avail.status}).`;
        return;
      }
      const res = await testProviderConnection({
        providerId: pid,
        apiKey: cfg.apiKey,
        baseUrl: cfg.baseUrl,
        model: cfg.fastModel,
      });
      fb.className = 'setup-feedback ok';
      fb.textContent = `Conectado com sucesso (${res.latencyMs}ms): ${res.reply}`;
    } catch (err) {
      fb.className = 'setup-feedback err';
      fb.textContent = err.message || String(err);
    }
  });

  $('btnToggleCandidates').addEventListener('click', () => {
    const el = $('consensusDetails');
    const hidden = el.classList.toggle('hidden');
    $('btnToggleCandidates').textContent = hidden ? 'Ver respostas individuais' : 'Ocultar respostas';
  });

  // Delegated Copy handlers (Direct answer + code blocks)
  document.body.addEventListener('click', async (e) => {
    const copyAnsBtn = e.target.closest('[data-copy-answer]');
    if (copyAnsBtn) {
      const text = copyAnsBtn.closest('.q-answer-box')?.querySelector('.q-answer-text')?.textContent || '';
      if (text) {
        await navigator.clipboard.writeText(text);
        copyAnsBtn.textContent = 'Copiado!';
        setTimeout(() => { copyAnsBtn.textContent = 'Copiar'; }, 1400);
      }
      return;
    }

    const copyCodeBtn = e.target.closest('[data-copy-code]');
    if (copyCodeBtn) {
      const code = copyCodeBtn.closest('.md-code-wrap')?.querySelector('pre code')?.textContent || '';
      if (code) {
        await navigator.clipboard.writeText(code);
        copyCodeBtn.textContent = 'Copiado!';
        setTimeout(() => { copyCodeBtn.textContent = 'Copiar'; }, 1400);
      }
    }
  });

  // Follow-up form
  $('followUpForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('followUpInput');
    const q = input.value.trim();
    if (!q) return;
    input.value = '';
    clearError();
    await chrome.runtime.sendMessage({ type: 'FOLLOW_UP_QUESTION', question: q });
  });

  // Refresh settings if changed in full Options page
  chrome.storage?.onChanged?.addListener(async (changes) => {
    if (changes?.telaia_settings_v1) {
      currentSettings = await getSettings();
      syncControlsFromSettings();
    }
  });
}

async function init() {
  connectPort();
  bindEvents();

  currentSettings = await getSettings();
  syncControlsFromSettings();

  // Hydrate current worker state
  try {
    const session = await chrome.runtime.sendMessage({ type: 'GET_SESSION_STATE' });
    if (session?.ok && session.state) {
      updateLiveButtonUI(session.state.liveEnabled);
      if (session.state.pendingChromeAiTask) {
        runChromeScreenTask(session.state.pendingChromeAiTask);
      } else if (session.state.lastError) {
        showError(session.state.lastError);
      }
      if (session.state.lastThumbnail) {
        $('capturedThumbImg').src = session.state.lastThumbnail;
        $('thumbDetails').classList.remove('hidden');
      }
      if (session.state.lastCandidates?.length) {
        renderConsensusBox(session.state.lastCandidates);
      }
      if (!session.state.pendingChromeAiTask && session.state.lastRawText) {
        renderResults({
          parsed: session.parsed,
          rawText: session.state.lastRawText,
          meta: session.state.lastMeta,
          isStreaming: false,
        });
      }
    }
  } catch {
    // Ignore initial hydration error if service worker is waking up
  }
}

init();
