/**
 * TelaIA Full Options & Multi-Provider Management Controller.
 */

import { testProviderConnection } from '../shared/ai-client.js';
import { checkChromeAIAvailability } from '../shared/chrome-ai.js';
import {
  PROVIDERS,
  fetchAvailableModels,
  getProviderMeta,
  isProviderKeyless,
} from '../shared/providers.js';
import { escapeHtml } from '../shared/response-parser.js';
import { getSettings, saveSettings } from '../shared/storage.js';

const $ = (id) => document.getElementById(id);

let settings = null;
let discoveredModels = {}; // providerId -> [{ id, label }]

function showToast(msg, isError = false) {
  const el = $('globalToast');
  el.textContent = msg;
  el.classList.toggle('err', isError);
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3200);
}

function buildModelOptionsHtml(providerId, selectedValue) {
  const meta = getProviderMeta(providerId);
  const dynamic = discoveredModels[providerId] || [];
  const merged = [...meta.models];
  const existingIds = new Set(merged.map((m) => m.id));
  for (const item of dynamic) {
    if (!existingIds.has(item.id)) {
      merged.push({ id: item.id, label: item.label || item.id });
    }
  }
  if (selectedValue && !merged.some((m) => m.id === selectedValue)) {
    merged.unshift({ id: selectedValue, label: `${selectedValue} (customizado)` });
  }
  return merged
    .map((m) => `<option value="${escapeHtml(m.id)}" ${m.id === selectedValue ? 'selected' : ''}>${escapeHtml(m.label)}</option>`)
    .join('');
}

function renderProviders() {
  const grid = $('providersGrid');
  grid.innerHTML = '';

  for (const meta of Object.values(PROVIDERS)) {
    const cfg = settings.providers[meta.id] || {};
    const isConfigured = meta.id === 'chrome_ai'
      ? true
      : meta.id === 'custom'
        ? Boolean(cfg.baseUrl?.trim())
        : Boolean(cfg.apiKey?.trim());

    const card = document.createElement('div');
    card.className = `provider-card ${isConfigured ? 'configured' : ''}`;
    card.dataset.providerId = meta.id;

    card.innerHTML = `
      <div class="provider-head">
        <div class="provider-name">${escapeHtml(meta.name)}</div>
        <span class="pill ${isConfigured ? 'ok' : ''}">${isConfigured ? (meta.noApiKey ? 'Sem Chave' : 'Configurado') : 'Sem chave'}</span>
      </div>

      <label class="field ${isProviderKeyless(meta.id) && meta.id !== 'custom' ? 'hidden' : ''}">
        <span>Chave de API ${meta.docsUrl ? `(<a href="${meta.docsUrl}" target="_blank" rel="noopener noreferrer">Obter ↗</a>)` : ''}</span>
        <input type="password" data-field="apiKey" value="${escapeHtml(cfg.apiKey || '')}" placeholder="${escapeHtml(meta.keyPlaceholder)}" autocomplete="off" />
      </label>

      <label class="field ${meta.id === 'chrome_ai' ? 'hidden' : ''}">
        <span>Base URL</span>
        <input type="url" data-field="baseUrl" value="${escapeHtml(cfg.baseUrl || meta.baseUrl)}" />
      </label>

      <div class="form-grid">
        <label class="field">
          <span>Modelo Rápido (Na Hora)</span>
          <select data-field="fastModel">${buildModelOptionsHtml(meta.id, cfg.fastModel || meta.defaultFastModel)}</select>
          <input type="text" data-field="fastModelCustom" placeholder="Ou ID manual..." />
        </label>
        <label class="field">
          <span>Modelo Mais Esperto (Fronteira)</span>
          <select data-field="smartModel">${buildModelOptionsHtml(meta.id, cfg.smartModel || meta.defaultSmartModel)}</select>
          <input type="text" data-field="smartModelCustom" placeholder="Ou ID manual..." />
        </label>
      </div>

      <div class="provider-actions">
        <button type="button" class="btn btn-secondary" data-action="test">Testar Conexão</button>
        <button type="button" class="btn btn-secondary" data-action="discover">Buscar Modelos</button>
      </div>
      <div class="status-line" data-role="status"></div>
    `;

    card.querySelector('[data-action="test"]').addEventListener('click', async () => {
      const statusEl = card.querySelector('[data-role="status"]');
      const snap = readCardConfig(card, meta.id);
      statusEl.className = 'status-line';
      statusEl.textContent = 'Testando conexão…';
      try {
        if (meta.id === 'chrome_ai') {
          const avail = await checkChromeAIAvailability();
          if (!avail.supported) throw new Error('Chrome IA Local indisponível neste navegador.');
          statusEl.className = 'status-line ok';
          statusEl.textContent = `Disponível (${avail.multimodal ? 'Texto + Visão' : 'Texto'}, status: ${avail.status})`;
          return;
        }
        const res = await testProviderConnection({
          providerId: meta.id,
          apiKey: snap.apiKey,
          baseUrl: snap.baseUrl,
          model: snap.fastModel,
        });
        statusEl.className = 'status-line ok';
        statusEl.textContent = `OK (${res.latencyMs}ms): ${res.reply}`;
      } catch (err) {
        statusEl.className = 'status-line err';
        statusEl.textContent = err.message || String(err);
      }
    });

    card.querySelector('[data-action="discover"]').addEventListener('click', async () => {
      const statusEl = card.querySelector('[data-role="status"]');
      const snap = readCardConfig(card, meta.id);
      statusEl.className = 'status-line';
      statusEl.textContent = 'Consultando lista de modelos na API…';
      try {
        const list = await fetchAvailableModels(meta.id, {
          apiKey: snap.apiKey,
          baseUrl: snap.baseUrl,
        });
        discoveredModels[meta.id] = list;
        // Preserve typed values in state before re-rendering
        settings.providers[meta.id] = { ...settings.providers[meta.id], ...snap };
        renderProviders();
        const refreshedCard = grid.querySelector(`[data-provider-id="${meta.id}"]`);
        const refreshedStatus = refreshedCard?.querySelector('[data-role="status"]');
        if (refreshedStatus) {
          refreshedStatus.className = 'status-line ok';
          refreshedStatus.textContent = `${list.length} modelos carregados da API.`;
        }
      } catch (err) {
        statusEl.className = 'status-line err';
        statusEl.textContent = `Falha ao listar modelos: ${err.message || err}`;
      }
    });

    grid.appendChild(card);
  }
}

function readCardConfig(card, providerId) {
  const meta = getProviderMeta(providerId);
  const apiKey = card.querySelector('[data-field="apiKey"]').value.trim();
  const baseUrl = card.querySelector('[data-field="baseUrl"]').value.trim() || meta.baseUrl;
  const fastCustom = card.querySelector('[data-field="fastModelCustom"]').value.trim();
  const smartCustom = card.querySelector('[data-field="smartModelCustom"]').value.trim();
  const fastModel = fastCustom || card.querySelector('[data-field="fastModel"]').value;
  const smartModel = smartCustom || card.querySelector('[data-field="smartModel"]').value;

  return {
    ...(settings.providers[providerId] || {}),
    apiKey,
    baseUrl,
    fastModel,
    smartModel,
  };
}

function renderConsensusSlots() {
  const listEl = $('consensusSlotsList');
  const slots = settings.consensusSlots || [];

  if (slots.length === 0) {
    listEl.innerHTML = '<p class="muted">Modo automático ativo: o Consenso usará até 3 provedores com chave configurada acima.</p>';
    return;
  }

  listEl.innerHTML = '';
  slots.forEach((slot, idx) => {
    const row = document.createElement('div');
    row.className = 'slot-row';

    const providerOpts = Object.values(PROVIDERS)
      .map((p) => `<option value="${p.id}" ${p.id === slot.providerId ? 'selected' : ''}>${escapeHtml(p.shortName)}</option>`)
      .join('');

    row.innerHTML = `
      <select data-slot="providerId">${providerOpts}</select>
      <input type="text" data-slot="model" value="${escapeHtml(slot.model || '')}" placeholder="ID do modelo (ex: openai/gpt-6-astra)" />
      <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;">
        <input type="checkbox" data-slot="enabled" ${slot.enabled !== false ? 'checked' : ''} style="width:auto;" />
        Ativo
      </label>
      <button type="button" class="btn btn-danger" data-slot="remove">Remover</button>
    `;

    row.querySelector('[data-slot="providerId"]').addEventListener('change', (e) => {
      const pid = e.target.value;
      settings.consensusSlots[idx].providerId = pid;
      const meta = getProviderMeta(pid);
      settings.consensusSlots[idx].model = meta.defaultSmartModel;
      row.querySelector('[data-slot="model"]').value = meta.defaultSmartModel;
    });
    row.querySelector('[data-slot="model"]').addEventListener('input', (e) => {
      settings.consensusSlots[idx].model = e.target.value.trim();
    });
    row.querySelector('[data-slot="enabled"]').addEventListener('change', (e) => {
      settings.consensusSlots[idx].enabled = e.target.checked;
    });
    row.querySelector('[data-slot="remove"]').addEventListener('click', () => {
      settings.consensusSlots.splice(idx, 1);
      renderConsensusSlots();
    });

    listEl.appendChild(row);
  });
}

function populateGeneralForm() {
  const activeSel = $('optActiveProvider');
  activeSel.innerHTML = '';
  for (const p of Object.values(PROVIDERS)) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    activeSel.appendChild(opt);
  }
  activeSel.value = settings.activeProvider;
  $('optIntelligenceMode').value = settings.intelligenceMode;
  $('optCaptureMode').value = settings.captureMode;
  $('optAnswerStyle').value = settings.answerStyle;
  $('optLanguage').value = settings.responseLanguage;
  $('optLiveInterval').value = String(settings.liveIntervalSec || 3);
}

async function saveAll() {
  const updatedProviders = {};
  document.querySelectorAll('.provider-card').forEach((card) => {
    const pid = card.dataset.providerId;
    updatedProviders[pid] = readCardConfig(card, pid);
  });

  settings = await saveSettings({
    activeProvider: $('optActiveProvider').value,
    intelligenceMode: $('optIntelligenceMode').value,
    captureMode: $('optCaptureMode').value,
    answerStyle: $('optAnswerStyle').value,
    responseLanguage: $('optLanguage').value,
    liveIntervalSec: Math.max(2, Math.min(30, Number($('optLiveInterval').value) || 3)),
    providers: updatedProviders,
    consensusSlots: (settings.consensusSlots || []).filter((s) => s.model),
  });

  renderProviders();
  showToast('Todas as configurações foram salvas com sucesso!');
}

async function init() {
  settings = await getSettings();
  populateGeneralForm();
  renderProviders();
  renderConsensusSlots();

  $('btnSaveAll').addEventListener('click', saveAll);
  $('btnAddConsensusSlot').addEventListener('click', () => {
    settings.consensusSlots = settings.consensusSlots || [];
    const pid = $('optActiveProvider').value || 'openrouter';
    const meta = getProviderMeta(pid);
    settings.consensusSlots.push({
      providerId: pid,
      model: meta.defaultSmartModel,
      enabled: true,
    });
    renderConsensusSlots();
  });
}

init();
