/**
 * Persistent settings, scan history, and runtime session state backed by chrome.storage.
 */

import { INTELLIGENCE_MODES, PROVIDERS } from './providers.js';

export const DEFAULT_SETTINGS = Object.freeze({
  activeProvider: 'openai',
  intelligenceMode: INTELLIGENCE_MODES.AUTO,
  captureMode: 'hybrid', // 'hybrid' | 'vision' | 'text'
  answerStyle: 'balanced', // 'concise' | 'balanced' | 'study'
  responseLanguage: 'pt-BR', // 'pt-BR' | 'auto' | 'en'
  liveIntervalSec: 3,
  showFloatingHud: false,
  autoFallbackOn429: true,
  providers: {
    openai: {
      apiKey: '',
      fastModel: PROVIDERS.openai.defaultFastModel,
      smartModel: PROVIDERS.openai.defaultSmartModel,
      baseUrl: PROVIDERS.openai.baseUrl,
      imageDetail: 'auto',
    },
    anthropic: {
      apiKey: '',
      fastModel: PROVIDERS.anthropic.defaultFastModel,
      smartModel: PROVIDERS.anthropic.defaultSmartModel,
      baseUrl: PROVIDERS.anthropic.baseUrl,
    },
    gemini: {
      apiKey: '',
      fastModel: PROVIDERS.gemini.defaultFastModel,
      smartModel: PROVIDERS.gemini.defaultSmartModel,
      baseUrl: PROVIDERS.gemini.baseUrl,
    },
    groq: {
      apiKey: '',
      fastModel: PROVIDERS.groq.defaultFastModel,
      smartModel: PROVIDERS.groq.defaultSmartModel,
      baseUrl: PROVIDERS.groq.baseUrl,
    },
    github: {
      apiKey: '',
      fastModel: PROVIDERS.github.defaultFastModel,
      smartModel: PROVIDERS.github.defaultSmartModel,
      baseUrl: PROVIDERS.github.baseUrl,
    },
    openrouter: {
      apiKey: '',
      fastModel: PROVIDERS.openrouter.defaultFastModel,
      smartModel: PROVIDERS.openrouter.defaultSmartModel,
      baseUrl: PROVIDERS.openrouter.baseUrl,
    },
    chrome_ai: {
      apiKey: '',
      fastModel: PROVIDERS.chrome_ai.defaultFastModel,
      smartModel: PROVIDERS.chrome_ai.defaultSmartModel,
      baseUrl: '',
    },
    custom: {
      apiKey: '',
      fastModel: PROVIDERS.custom.defaultFastModel,
      smartModel: PROVIDERS.custom.defaultSmartModel,
      baseUrl: PROVIDERS.custom.baseUrl,
    },
  },
  consensusSlots: [],
});

const KEYS = {
  SETTINGS: 'telaia_settings_v1',
  HISTORY: 'telaia_history_v1',
  LIVE_STATE: 'telaia_live_state_v1',
};

const memoryFallback = new Map();

function getStorageLocal() {
  return globalThis.chrome?.storage?.local || null;
}

function getStorageSession() {
  return globalThis.chrome?.storage?.session || globalThis.chrome?.storage?.local || null;
}

export function mergeSettings(stored = {}) {
  const mergedProviders = {};
  for (const pid of Object.keys(DEFAULT_SETTINGS.providers)) {
    mergedProviders[pid] = {
      ...DEFAULT_SETTINGS.providers[pid],
      ...(stored?.providers?.[pid] || {}),
    };
  }
  return {
    ...DEFAULT_SETTINGS,
    ...(stored || {}),
    providers: mergedProviders,
    consensusSlots: Array.isArray(stored?.consensusSlots) ? stored.consensusSlots : [],
  };
}

export async function getSettings() {
  const storage = getStorageLocal();
  if (!storage) {
    return mergeSettings(memoryFallback.get(KEYS.SETTINGS));
  }
  const res = await storage.get(KEYS.SETTINGS);
  return mergeSettings(res?.[KEYS.SETTINGS]);
}

export async function saveSettings(partialOrFull) {
  const current = await getSettings();
  const next = mergeSettings({
    ...current,
    ...partialOrFull,
    providers: {
      ...current.providers,
      ...(partialOrFull?.providers || {}),
    },
  });
  const storage = getStorageLocal();
  if (!storage) {
    memoryFallback.set(KEYS.SETTINGS, next);
    return next;
  }
  await storage.set({ [KEYS.SETTINGS]: next });
  return next;
}

export async function getHistory() {
  const storage = getStorageLocal();
  if (!storage) {
    return memoryFallback.get(KEYS.HISTORY) || [];
  }
  const res = await storage.get(KEYS.HISTORY);
  return Array.isArray(res?.[KEYS.HISTORY]) ? res[KEYS.HISTORY] : [];
}

export async function addHistoryEntry(entry) {
  const list = await getHistory();
  const item = {
    id: entry.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: entry.createdAt || Date.now(),
    title: entry.title || 'Captura de tela',
    url: entry.url || '',
    source: entry.source || 'tab',
    meta: entry.meta || null,
    rawText: entry.rawText || '',
    parsed: entry.parsed || null,
    candidates: (entry.candidates || []).map((c) => ({
      providerLabel: c.providerLabel,
      model: c.model,
      status: c.status,
      text: c.text,
      error: c.error,
    })),
  };
  const next = [item, ...list].slice(0, 50);
  const storage = getStorageLocal();
  if (!storage) {
    memoryFallback.set(KEYS.HISTORY, next);
    return next;
  }
  await storage.set({ [KEYS.HISTORY]: next });
  return next;
}

export async function clearHistory() {
  const storage = getStorageLocal();
  if (!storage) {
    memoryFallback.set(KEYS.HISTORY, []);
    return;
  }
  await storage.set({ [KEYS.HISTORY]: [] });
}

export async function getLiveSessionState() {
  const storage = getStorageSession();
  const defaults = {
    liveEnabled: false,
    liveTabId: null,
    status: 'idle', // 'idle' | 'capturing' | 'streaming' | 'done' | 'error'
    lastError: null,
    lastRunAt: null,
    lastMeta: null,
    lastRawText: '',
    lastCandidates: [],
    lastThumbnail: '',
    lastPageTitle: '',
    lastPageUrl: '',
    recentQuestions: [],
  };
  if (!storage) {
    return { ...defaults, ...(memoryFallback.get(KEYS.LIVE_STATE) || {}) };
  }
  const res = await storage.get(KEYS.LIVE_STATE);
  return { ...defaults, ...(res?.[KEYS.LIVE_STATE] || {}) };
}

export async function setLiveSessionState(patch) {
  const current = await getLiveSessionState();
  const next = { ...current, ...patch };
  const storage = getStorageSession();
  if (!storage) {
    memoryFallback.set(KEYS.LIVE_STATE, next);
    return next;
  }
  await storage.set({ [KEYS.LIVE_STATE]: next });
  return next;
}
