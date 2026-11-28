/**
 * TelaIA Background Service Worker (Manifest V3).
 * Orchestrates tab screenshots, snip cropping, DOM context extraction,
 * Live Real-Time Watch loop, AI streaming, and Side Panel / HUD sync.
 */

import { analyzeScreen, runFollowUpChat } from '../shared/ai-client.js';
import {
  computeVisualSignatureFromRGBA,
  filterNewParsedQuestions,
  hasSignificantVisualChange,
} from '../shared/dedupe.js';
import { parseStructuredResponse } from '../shared/response-parser.js';
import {
  addHistoryEntry,
  getLiveSessionState,
  getSettings,
  setLiveSessionState,
} from '../shared/storage.js';

const panelPorts = new Set();
let currentAbortController = null;
let liveTimerId = null;
let liveBusy = false;
let lastLiveVisualSig = null;
let lastLiveDomFingerprint = '';
let lastCapturedImageForFollowUp = null;
let lastCapturedContextForFollowUp = null;
let lastConversation = [];

function broadcast(event) {
  for (const port of panelPorts) {
    try {
      port.postMessage(event);
    } catch {
      panelPorts.delete(port);
    }
  }
}

async function syncHud(tabId, state) {
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'HUD_UPDATE', state });
  } catch {
    // Tab may not have content script or is restricted (e.g. native PDF / chrome://)
  }
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

async function blobToDataUrl(blob) {
  const buf = await blob.arrayBuffer();
  return `data:${blob.type || 'image/jpeg'};base64,${arrayBufferToBase64(buf)}`;
}

/**
 * Crops (optional), resizes oversized screenshots cleanly, generates a small UI thumbnail,
 * and computes a 9x8 perceptual visual signature for Live Mode change detection.
 */
export async function processCapturedImage(dataUrl, { cropRect = null, devicePixelRatio = 1, maxWidth = 1760 } = {}) {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') {
    return {
      imageDataUrl: dataUrl,
      thumbnailDataUrl: dataUrl,
      visualSignature: null,
    };
  }

  const res = await fetch(dataUrl);
  const rawBlob = await res.blob();
  const bitmap = await createImageBitmap(rawBlob);

  try {
    let sx = 0;
    let sy = 0;
    let sw = bitmap.width;
    let sh = bitmap.height;

    if (cropRect && cropRect.width > 0 && cropRect.height > 0) {
      const dpr = Number(devicePixelRatio) || 1;
      sx = Math.max(0, Math.min(bitmap.width - 1, Math.round(cropRect.x * dpr)));
      sy = Math.max(0, Math.min(bitmap.height - 1, Math.round(cropRect.y * dpr)));
      sw = Math.max(1, Math.min(bitmap.width - sx, Math.round(cropRect.width * dpr)));
      sh = Math.max(1, Math.min(bitmap.height - sy, Math.round(cropRect.height * dpr)));
    }

    const scale = sw > maxWidth ? maxWidth / sw : 1;
    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));

    const canvas = new OffscreenCanvas(tw, th);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, tw, th);

    // Keep small crops in lossless PNG for ultra-crisp math/code OCR; full tabs in high-quality JPEG.
    const mime = cropRect && tw <= 1000 ? 'image/png' : 'image/jpeg';
    const outBlob = await canvas.convertToBlob({ type: mime, quality: 0.9 });
    const imageDataUrl = await blobToDataUrl(outBlob);

    // Thumbnail (~360px wide)
    const thumbScale = Math.min(1, 360 / tw);
    const thumbW = Math.max(1, Math.round(tw * thumbScale));
    const thumbH = Math.max(1, Math.round(th * thumbScale));
    const thumbCanvas = new OffscreenCanvas(thumbW, thumbH);
    const thumbCtx = thumbCanvas.getContext('2d');
    thumbCtx.drawImage(canvas, 0, 0, thumbW, thumbH);
    const thumbBlob = await thumbCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.72 });
    const thumbnailDataUrl = await blobToDataUrl(thumbBlob);

    // 9x8 perceptual signature
    const sigCanvas = new OffscreenCanvas(9, 8);
    const sigCtx = sigCanvas.getContext('2d');
    sigCtx.drawImage(canvas, 0, 0, 9, 8);
    const rgba = sigCtx.getImageData(0, 0, 9, 8).data;
    const visualSignature = computeVisualSignatureFromRGBA(rgba, 9, 8);

    return { imageDataUrl, thumbnailDataUrl, visualSignature };
  } finally {
    bitmap.close();
  }
}

export async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tabs?.[0] || null;
}

export function isRestrictedTabUrl(url = '') {
  return /^(chrome|chrome-extension|edge|about|view-source|devtools):/i.test(url) ||
    /^https:\/\/chromewebstore\.google\.com\//i.test(url) ||
    /^https:\/\/chrome\.google\.com\/webstore/i.test(url);
}

export async function ensurePageAgent(tabId) {
  try {
    const ping = await chrome.tabs.sendMessage(tabId, { type: 'PING_PAGE_AGENT' });
    if (ping?.ok) return true;
  } catch {
    // Not injected yet
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content/page-agent.js'],
    });
    return true;
  } catch {
    return false;
  }
}

async function extractTabContext(tab) {
  if (!tab?.id || isRestrictedTabUrl(tab.url || '')) {
    return { title: tab?.title || '', url: tab?.url || '', visibleText: '' };
  }
  const injected = await ensurePageAgent(tab.id);
  if (!injected) {
    return { title: tab.title || '', url: tab.url || '', visibleText: '' };
  }
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_PAGE_CONTEXT' });
    if (res?.ok && res.context) return res.context;
  } catch {
    // Fallback for native PDF viewer or protected frames
  }
  return { title: tab.title || '', url: tab.url || '', visibleText: '' };
}

function formatCaptureError(err, tabUrl = '') {
  const msg = err?.message || String(err);
  if (/file:\/\//i.test(tabUrl)) {
    return 'Não foi possível capturar este PDF/arquivo local. Vá em chrome://extensions → TelaIA → Detalhes e ative "Permitir acesso aos URLs de arquivo", ou use o botão "Compartilhar Tela / Janela".';
  }
  if (isRestrictedTabUrl(tabUrl) || /Cannot access|restricted|permission/i.test(msg)) {
    return 'O Chrome bloqueia captura direta de páginas internas (chrome:// ou Web Store). Para ler qualquer janela ou PDF restrito, clique em "Compartilhar Tela" no painel.';
  }
  return `Falha ao capturar tela: ${msg}`;
}

export async function executeScreenScan({
  tab = null,
  cropRect = null,
  devicePixelRatio = 1,
  externalImageDataUrl = null,
  externalLabel = '',
  mode = 'instant',
  intelligenceOverride = null,
  userHint = '',
} = {}) {
  const settings = await getSettings();

  if (currentAbortController && mode !== 'live') {
    currentAbortController.abort();
  }
  const controller = new AbortController();
  currentAbortController = controller;

  const targetTab = tab || (externalImageDataUrl ? null : await getActiveTab());
  const pageTitle = externalLabel || targetTab?.title || 'Tela capturada';
  const pageUrl = targetTab?.url || '';

  if (mode !== 'live') {
    await setLiveSessionState({
      status: 'capturing',
      lastError: null,
      lastPageTitle: pageTitle,
      lastPageUrl: pageUrl,
    });
    broadcast({ type: 'SCAN_STATUS', status: 'capturing', title: pageTitle });
    if (targetTab?.id) {
      await syncHud(targetTab.id, { status: 'capturing', error: '', metaLabel: 'Capturando tela…' });
    }
  }

  let processed = null;
  let pageContext = null;

  try {
    const needsVision = settings.captureMode !== 'text' || Boolean(cropRect) || Boolean(externalImageDataUrl);
    const needsText = !externalImageDataUrl && settings.captureMode !== 'vision' && Boolean(targetTab);

    if (needsText) {
      pageContext = await extractTabContext(targetTab);
    } else {
      pageContext = { title: pageTitle, url: pageUrl };
    }

    if (needsVision) {
      let rawDataUrl = externalImageDataUrl;
      if (!rawDataUrl) {
        if (!targetTab?.windowId) {
          throw new Error('Nenhuma aba ativa encontrada para capturar.');
        }
        try {
          rawDataUrl = await chrome.tabs.captureVisibleTab(targetTab.windowId, {
            format: 'png',
          });
        } catch (capErr) {
          throw new Error(formatCaptureError(capErr, targetTab.url));
        }
      }
      processed = await processCapturedImage(rawDataUrl, { cropRect, devicePixelRatio });
    }

    const sessionState = await getLiveSessionState();

    // In live mode, skip AI call if neither visual frame nor visible DOM text changed meaningfully.
    if (mode === 'live') {
      const domSig = `${pageContext?.selectedText || ''}|${pageContext?.captions || ''}|${pageContext?.visibleText || ''}`;
      const visualChanged = processed?.visualSignature
        ? hasSignificantVisualChange(lastLiveVisualSig, processed.visualSignature)
        : false;
      const domChanged = domSig !== lastLiveDomFingerprint;

      if (!visualChanged && !domChanged && (lastLiveVisualSig || lastLiveDomFingerprint)) {
        return { skipped: true };
      }
      lastLiveVisualSig = processed?.visualSignature || lastLiveVisualSig;
      lastLiveDomFingerprint = domSig;
    }

    lastCapturedImageForFollowUp = processed?.imageDataUrl || null;
    lastCapturedContextForFollowUp = pageContext;

    if (processed?.thumbnailDataUrl) {
      await setLiveSessionState({ lastThumbnail: processed.thumbnailDataUrl });
      broadcast({ type: 'SCAN_THUMBNAIL', thumbnailDataUrl: processed.thumbnailDataUrl });
    }

    // Chrome Built-in AI (LanguageModel) only exists in Window contexts (Side Panel), not Service Workers.
    if (settings.activeProvider === 'chrome_ai') {
      const task = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tabId: targetTab?.id || null,
        title: pageTitle,
        url: pageUrl,
        mode,
        imageDataUrl: settings.captureMode === 'text' ? null : (processed?.imageDataUrl || null),
        thumbnailDataUrl: processed?.thumbnailDataUrl || '',
        pageContext: settings.captureMode === 'vision' ? { title: pageTitle, url: pageUrl } : pageContext,
        recentQuestions: sessionState.recentQuestions || [],
        userHint,
        source: externalImageDataUrl ? 'desktop' : cropRect ? 'snip' : 'tab',
      };
      await setLiveSessionState({ pendingChromeAiTask: task, status: 'streaming' });
      broadcast({ type: 'CHROME_AI_SCREEN_TASK', task });
      return { ok: true, delegatedToChromeAI: true };
    }

    let streamMeta = null;
    let latestText = '';
    let latestCandidates = [];

    const result = await analyzeScreen({
      settings,
      mode,
      captureMode: cropRect || externalImageDataUrl ? 'vision' : settings.captureMode,
      imageDataUrl: processed?.imageDataUrl || null,
      pageContext,
      recentQuestions: sessionState.recentQuestions || [],
      userHint,
      intelligenceOverride,
      signal: controller.signal,
      onMeta: (meta) => {
        streamMeta = meta;
        broadcast({ type: 'SCAN_META', meta, mode });
        if (targetTab?.id && mode !== 'live') {
          syncHud(targetTab.id, {
            status: 'streaming',
            metaLabel: `${meta.providerLabel} · ${meta.model}`,
            rawText: '',
            cards: [],
          });
        }
      },
      onCandidateProgress: (candidates) => {
        latestCandidates = candidates;
        broadcast({ type: 'CONSENSUS_PROGRESS', candidates });
      },
      onDelta: (_delta, fullText) => {
        latestText = fullText;
        // In live mode, wait to confirm it's not NO_NEW_QUESTION before flooding UI
        if (mode === 'live' && fullText.length < 18 && /^N/i.test(fullText)) {
          return;
        }
        const parsed = parseStructuredResponse(fullText);
        if (parsed.status === 'no_new_question') return;
        broadcast({
          type: 'SCAN_STREAM',
          rawText: fullText,
          parsed,
          meta: streamMeta,
          mode,
        });
        if (targetTab?.id) {
          syncHud(targetTab.id, {
            status: 'streaming',
            metaLabel: streamMeta ? `${streamMeta.providerLabel} · ${streamMeta.model}` : '',
            rawText: fullText,
            cards: parsed.questions,
          });
        }
      },
    });

    const finalText = result.text || latestText;
    const finalParsed = parseStructuredResponse(finalText);
    const finalMeta = result.meta || streamMeta;
    const finalCandidates = result.candidates?.length ? result.candidates : latestCandidates;

    if (mode === 'live' && finalParsed.status === 'no_new_question') {
      broadcast({ type: 'LIVE_HEARTBEAT', foundNew: false, checkedAt: Date.now() });
      return { skipped: false, foundNew: false };
    }

    // Deduplicate in live mode
    let effectiveQuestions = finalParsed.questions || [];
    if (mode === 'live' && effectiveQuestions.length > 0) {
      effectiveQuestions = filterNewParsedQuestions(
        effectiveQuestions,
        sessionState.recentQuestions || []
      );
      if (effectiveQuestions.length === 0) {
        broadcast({ type: 'LIVE_HEARTBEAT', foundNew: false, checkedAt: Date.now() });
        return { skipped: false, foundNew: false };
      }
    }

    const updatedParsed = { ...finalParsed, questions: effectiveQuestions };
    const newQuestionTexts = effectiveQuestions
      .map((q) => q.question || q.directAnswer)
      .filter(Boolean);
    const updatedRecent = [...(sessionState.recentQuestions || []), ...newQuestionTexts].slice(-20);

    // Seed follow-up conversation context
    lastConversation = [
      {
        role: 'user',
        text: `Analise esta tela (${pageTitle}).`,
        imageDataUrl: processed?.imageDataUrl || null,
      },
      {
        role: 'assistant',
        text: finalText,
      },
    ];

    await setLiveSessionState({
      status: 'done',
      lastError: null,
      lastRunAt: Date.now(),
      lastMeta: finalMeta,
      lastRawText: finalText,
      lastCandidates: finalCandidates,
      lastPageTitle: pageTitle,
      lastPageUrl: pageUrl,
      recentQuestions: updatedRecent,
    });

    if (finalParsed.status !== 'no_new_question') {
      await addHistoryEntry({
        title: pageTitle,
        url: pageUrl,
        source: externalImageDataUrl ? 'desktop' : cropRect ? 'snip' : 'tab',
        meta: finalMeta,
        rawText: finalText,
        parsed: updatedParsed,
        candidates: finalCandidates,
      });
    }

    broadcast({
      type: 'SCAN_COMPLETE',
      rawText: finalText,
      parsed: updatedParsed,
      meta: finalMeta,
      candidates: finalCandidates,
      thumbnailDataUrl: processed?.thumbnailDataUrl || '',
      title: pageTitle,
      url: pageUrl,
      mode,
    });

    if (targetTab?.id) {
      await syncHud(targetTab.id, {
        status: 'done',
        error: '',
        metaLabel: finalMeta ? `${finalMeta.providerLabel} · ${finalMeta.model}` : '',
        rawText: finalText,
        cards: effectiveQuestions,
      });
    }

    return { ok: true, parsed: updatedParsed, meta: finalMeta };
  } catch (err) {
    if (err?.name === 'AbortError') {
      await setLiveSessionState({ status: 'idle' });
      broadcast({ type: 'SCAN_ABORTED' });
      return { aborted: true };
    }
    const message = err?.message || String(err);
    const isAllQuotas = /ALL_QUOTAS_EXCEEDED/i.test(message);
    if (isAllQuotas) {
      const fallbackTask = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tabId: targetTab?.id || null,
        title: pageTitle,
        url: pageUrl,
        mode,
        imageDataUrl: processed?.imageDataUrl || null,
        thumbnailDataUrl: processed?.thumbnailDataUrl || '',
        pageContext,
        recentQuestions: [],
        userHint,
        source: externalImageDataUrl ? 'desktop' : cropRect ? 'snip' : 'tab',
        quotaFallback: true,
        cloudError: message,
      };
      await setLiveSessionState({ status: 'error', lastError: message, pendingChromeAiTask: fallbackTask });
      broadcast({ type: 'SCAN_ERROR', error: message, fallbackTask });
    } else {
      await setLiveSessionState({ status: 'error', lastError: message });
      broadcast({ type: 'SCAN_ERROR', error: message });
    }
    if (targetTab?.id) {
      await syncHud(targetTab.id, { status: 'error', error: message });
    }
    return { ok: false, error: message };
  } finally {
    if (currentAbortController === controller) {
      currentAbortController = null;
    }
  }
}

async function handleSnipTab(tab) {
  const targetTab = tab || await getActiveTab();
  if (!targetTab?.id) return { ok: false, error: 'Nenhuma aba ativa.' };

  if (isRestrictedTabUrl(targetTab.url || '')) {
    return executeScreenScan({ tab: targetTab, mode: 'instant' });
  }

  const injected = await ensurePageAgent(targetTab.id);
  if (!injected) {
    // Native PDF viewer or restricted tab: capture visible tab directly
    return executeScreenScan({ tab: targetTab, mode: 'instant' });
  }

  try {
    const snipRes = await chrome.tabs.sendMessage(targetTab.id, { type: 'START_REGION_SNIP' });
    if (!snipRes?.ok || snipRes.cancelled) {
      broadcast({ type: 'SCAN_ABORTED' });
      return { cancelled: true };
    }
    return executeScreenScan({
      tab: targetTab,
      cropRect: snipRes.rect,
      devicePixelRatio: snipRes.devicePixelRatio,
      mode: 'instant',
    });
  } catch {
    // Fallback cleanly if tab rejects region overlay
    return executeScreenScan({ tab: targetTab, mode: 'instant' });
  }
}

async function startLiveMonitor(tabId) {
  const settings = await getSettings();
  const intervalMs = Math.max(2000, Math.min(30000, (Number(settings.liveIntervalSec) || 3) * 1000));

  if (liveTimerId) clearInterval(liveTimerId);
  lastLiveVisualSig = null;
  lastLiveDomFingerprint = '';

  await setLiveSessionState({ liveEnabled: true, liveTabId: tabId || null });
  broadcast({ type: 'LIVE_STATE', liveEnabled: true });

  const activeTab = tabId ? await chrome.tabs.get(tabId).catch(() => null) : await getActiveTab();
  if (activeTab?.id) {
    await syncHud(activeTab.id, { liveEnabled: true });
  }

  // Trigger first check immediately
  runLiveTick();

  liveTimerId = setInterval(runLiveTick, intervalMs);
}

async function runLiveTick() {
  if (liveBusy) return;
  const state = await getLiveSessionState();
  if (!state.liveEnabled) {
    stopLiveMonitor();
    return;
  }
  liveBusy = true;
  try {
    const tab = await getActiveTab();
    if (!tab || isRestrictedTabUrl(tab.url || '')) return;
    await executeScreenScan({ tab, mode: 'live' });
  } finally {
    liveBusy = false;
  }
}

async function stopLiveMonitor() {
  if (liveTimerId) {
    clearInterval(liveTimerId);
    liveTimerId = null;
  }
  liveBusy = false;
  await setLiveSessionState({ liveEnabled: false, liveTabId: null });
  broadcast({ type: 'LIVE_STATE', liveEnabled: false });
  const tab = await getActiveTab();
  if (tab?.id) {
    await syncHud(tab.id, { liveEnabled: false });
  }
}

async function toggleLiveMonitor(tabId) {
  const state = await getLiveSessionState();
  if (state.liveEnabled) {
    await stopLiveMonitor();
    return false;
  }
  await startLiveMonitor(tabId);
  return true;
}

async function handleFollowUp(questionText) {
  const settings = await getSettings();
  if (currentAbortController) currentAbortController.abort();
  const controller = new AbortController();
  currentAbortController = controller;

  const conversation = [
    ...lastConversation,
    {
      role: 'user',
      text: lastConversation.length === 0 && lastCapturedContextForFollowUp?.visibleText
        ? `Contexto da tela:\n${lastCapturedContextForFollowUp.visibleText.slice(0, 4000)}\n\nPergunta: ${questionText}`
        : questionText,
      imageDataUrl: lastConversation.length === 0 ? lastCapturedImageForFollowUp : null,
    },
  ];

  broadcast({ type: 'FOLLOWUP_START', question: questionText });

  try {
    let metaUsed = null;
    const res = await runFollowUpChat({
      settings,
      conversation,
      signal: controller.signal,
      onMeta: (meta) => {
        metaUsed = meta;
        broadcast({ type: 'FOLLOWUP_META', meta });
      },
      onDelta: (_delta, fullText) => {
        broadcast({ type: 'FOLLOWUP_STREAM', text: fullText, meta: metaUsed });
      },
    });

    lastConversation = [
      ...conversation,
      { role: 'assistant', text: res.text },
    ].slice(-8);

    broadcast({ type: 'FOLLOWUP_COMPLETE', text: res.text, meta: res.meta });
    return { ok: true, text: res.text, meta: res.meta };
  } catch (err) {
    if (err?.name === 'AbortError') {
      broadcast({ type: 'SCAN_ABORTED' });
      return { aborted: true };
    }
    const error = err?.message || String(err);
    broadcast({ type: 'FOLLOWUP_ERROR', error });
    return { ok: false, error };
  } finally {
    if (currentAbortController === controller) {
      currentAbortController = null;
    }
  }
}

async function toggleHudOnTab(tab) {
  const target = tab || await getActiveTab();
  if (!target?.id || isRestrictedTabUrl(target.url || '')) return;
  const injected = await ensurePageAgent(target.id);
  if (!injected) return;
  const session = await getLiveSessionState();
  const res = await chrome.tabs.sendMessage(target.id, { type: 'HUD_TOGGLE' }).catch(() => null);
  if (res?.visible) {
    const parsed = parseStructuredResponse(session.lastRawText || '');
    await syncHud(target.id, {
      status: session.status,
      liveEnabled: session.liveEnabled,
      metaLabel: session.lastMeta ? `${session.lastMeta.providerLabel} · ${session.lastMeta.model}` : '',
      rawText: session.lastRawText,
      cards: parsed.questions,
    });
  }
}

function registerLifecycleListeners() {
  if (!globalThis.chrome?.runtime) return;

  chrome.runtime.onInstalled?.addListener(() => {
    chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true }).catch(() => {});

    chrome.contextMenus?.removeAll?.(() => {
      chrome.contextMenus.create({
        id: 'telaia-scan-tab',
        title: 'TelaIA: Ler tela agora e responder',
        contexts: ['page', 'frame', 'image'],
      });
      chrome.contextMenus.create({
        id: 'telaia-scan-selection',
        title: 'TelaIA: Responder texto selecionado',
        contexts: ['selection'],
      });
      chrome.contextMenus.create({
        id: 'telaia-snip-area',
        title: 'TelaIA: Recortar área e responder',
        contexts: ['page', 'frame', 'image'],
      });
    });
  });

  chrome.contextMenus?.onClicked?.addListener((info, tab) => {
    if (tab?.windowId) {
      chrome.sidePanel?.open?.({ windowId: tab.windowId }).catch(() => {});
    }
    if (info.menuItemId === 'telaia-snip-area') {
      handleSnipTab(tab);
    } else if (info.menuItemId === 'telaia-scan-selection') {
      executeScreenScan({
        tab,
        mode: 'instant',
        userHint: info.selectionText ? `Foque especialmente nesta seleção: "${info.selectionText}"` : '',
      });
    } else if (info.menuItemId === 'telaia-scan-tab') {
      executeScreenScan({ tab, mode: 'instant' });
    }
  });

  chrome.commands?.onCommand?.addListener((command, tab) => {
    if (command === 'scan-screen-now') {
      if (tab?.windowId) chrome.sidePanel?.open?.({ windowId: tab.windowId }).catch(() => {});
      executeScreenScan({ tab, mode: 'instant' });
    } else if (command === 'snip-region-now') {
      if (tab?.windowId) chrome.sidePanel?.open?.({ windowId: tab.windowId }).catch(() => {});
      handleSnipTab(tab);
    } else if (command === 'toggle-live-mode') {
      toggleLiveMonitor(tab?.id);
    } else if (command === 'toggle-overlay-hud') {
      toggleHudOnTab(tab);
    }
  });

  chrome.runtime.onConnect?.addListener((port) => {
    if (port.name !== 'telaia-panel') return;
    panelPorts.add(port);
    port.onDisconnect.addListener(() => {
      panelPorts.delete(port);
    });
  });

  chrome.runtime.onMessage?.addListener((msg, sender, sendResponse) => {
    if (!msg || !msg.type) return;

    if (msg.type === 'OPEN_SIDE_PANEL') {
      const winId = sender?.tab?.windowId;
      if (winId) chrome.sidePanel?.open?.({ windowId: winId }).catch(() => {});
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === 'SCAN_ACTIVE_TAB') {
      executeScreenScan({
        intelligenceOverride: msg.intelligenceOverride || null,
        userHint: msg.userHint || '',
      }).then(sendResponse);
      return true;
    }

    if (msg.type === 'SNIP_ACTIVE_TAB') {
      handleSnipTab(null).then(sendResponse);
      return true;
    }

    if (msg.type === 'ANALYZE_EXTERNAL_FRAME') {
      executeScreenScan({
        externalImageDataUrl: msg.imageDataUrl,
        externalLabel: msg.label || 'Tela / Janela compartilhada',
        mode: msg.mode || 'instant',
        intelligenceOverride: msg.intelligenceOverride || null,
      }).then(sendResponse);
      return true;
    }

    if (msg.type === 'TOGGLE_LIVE_MODE') {
      toggleLiveMonitor(sender?.tab?.id).then((liveEnabled) => sendResponse({ ok: true, liveEnabled }));
      return true;
    }

    if (msg.type === 'SET_LIVE_MODE') {
      const action = msg.enabled ? startLiveMonitor(sender?.tab?.id) : stopLiveMonitor();
      action.then(() => sendResponse({ ok: true, liveEnabled: Boolean(msg.enabled) }));
      return true;
    }

    if (msg.type === 'FOLLOW_UP_QUESTION') {
      getSettings().then((settings) => {
        if (settings.activeProvider === 'chrome_ai') {
          broadcast({
            type: 'CHROME_AI_FOLLOWUP_TASK',
            question: msg.question || '',
            conversation: lastConversation,
            imageDataUrl: lastCapturedImageForFollowUp,
            pageContext: lastCapturedContextForFollowUp,
          });
          sendResponse({ ok: true, delegatedToChromeAI: true });
          return;
        }
        handleFollowUp(msg.question || '').then(sendResponse);
      });
      return true;
    }

    if (msg.type === 'CHROME_AI_COMPLETE') {
      const { task, rawText, meta } = msg;
      const parsed = parseStructuredResponse(rawText || '');
      const sessionPromise = getLiveSessionState().then(async (sessionState) => {
        let effectiveQuestions = parsed.questions || [];
        if (task?.mode === 'live' && effectiveQuestions.length > 0) {
          effectiveQuestions = filterNewParsedQuestions(effectiveQuestions, sessionState.recentQuestions || []);
        }
        const updatedParsed = { ...parsed, questions: effectiveQuestions };
        const newQs = effectiveQuestions.map((q) => q.question || q.directAnswer).filter(Boolean);
        const updatedRecent = [...(sessionState.recentQuestions || []), ...newQs].slice(-20);

        lastConversation = [
          { role: 'user', text: `Analise esta tela (${task?.title || 'Tela'}).`, imageDataUrl: task?.imageDataUrl || null },
          { role: 'assistant', text: rawText || '' },
        ];

        await setLiveSessionState({
          status: 'done',
          lastError: null,
          lastRunAt: Date.now(),
          lastMeta: meta,
          lastRawText: rawText,
          lastCandidates: [],
          pendingChromeAiTask: null,
          recentQuestions: updatedRecent,
        });

        if (parsed.status !== 'no_new_question') {
          await addHistoryEntry({
            title: task?.title || 'Chrome IA Local',
            url: task?.url || '',
            source: task?.source || 'tab',
            meta,
            rawText,
            parsed: updatedParsed,
            candidates: [],
          });
        }

        if (task?.tabId) {
          await syncHud(task.tabId, {
            status: 'done',
            error: '',
            metaLabel: `${meta?.providerLabel || 'Chrome IA'} · ${meta?.model || 'gemini-nano'}`,
            rawText,
            cards: effectiveQuestions,
          });
        }
        return { ok: true, parsed: updatedParsed };
      });
      sessionPromise.then(sendResponse);
      return true;
    }

    if (msg.type === 'CLEAR_PENDING_CHROME_AI') {
      setLiveSessionState({ pendingChromeAiTask: null }).then(() => sendResponse({ ok: true }));
      return true;
    }

    if (msg.type === 'ABORT_ACTIVE_RUN') {
      if (currentAbortController) {
        currentAbortController.abort();
      }
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === 'HUD_TOGGLE_REQUEST') {
      toggleHudOnTab(null).then(() => sendResponse({ ok: true }));
      return true;
    }

    if (msg.type === 'GET_SESSION_STATE') {
      getLiveSessionState().then((state) => {
        sendResponse({
          ok: true,
          state,
          parsed: parseStructuredResponse(state.lastRawText || ''),
        });
      });
      return true;
    }

    if (msg.type === 'CLEAR_LIVE_QUESTIONS') {
      lastLiveVisualSig = null;
      lastLiveDomFingerprint = '';
      setLiveSessionState({ recentQuestions: [], lastRawText: '', lastCandidates: [], lastError: null })
        .then(() => sendResponse({ ok: true }));
      return true;
    }
  });
}

registerLifecycleListeners();
