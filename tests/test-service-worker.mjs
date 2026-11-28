import test from 'node:test';
import assert from 'node:assert/strict';

const storeLocal = new Map();
const storeSession = new Map();

function makeStorageArea(map) {
  return {
    async get(key) {
      if (typeof key === 'string') return { [key]: map.get(key) };
      const out = {};
      for (const [k, v] of map.entries()) out[k] = v;
      return out;
    },
    async set(obj) {
      for (const [k, v] of Object.entries(obj)) map.set(k, v);
    },
  };
}

let capturedCount = 0;
let currentPageText = 'Qual é o valor de 7 * 8?';

globalThis.chrome = {
  runtime: {
    onInstalled: { addListener() {} },
    onConnect: { addListener() {} },
    onMessage: { addListener() {} },
  },
  sidePanel: {
    setPanelBehavior: async () => {},
    open: async () => {},
  },
  contextMenus: {
    removeAll(cb) { cb?.(); },
    create() {},
    onClicked: { addListener() {} },
  },
  commands: { onCommand: { addListener() {} } },
  tabs: {
    async query() {
      return [{ id: 101, windowId: 1, title: 'Prova Online', url: 'https://example.com/quiz' }];
    },
    async captureVisibleTab() {
      capturedCount++;
      return 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    },
    async sendMessage(_tabId, msg) {
      if (msg.type === 'PING_PAGE_AGENT') return { ok: true };
      if (msg.type === 'EXTRACT_PAGE_CONTEXT') {
        return {
          ok: true,
          context: {
            title: 'Prova Online',
            url: 'https://example.com/quiz',
            visibleText: currentPageText,
          },
        };
      }
      return { ok: true };
    },
  },
  scripting: {
    async executeScript() {},
  },
  storage: {
    local: makeStorageArea(storeLocal),
    session: makeStorageArea(storeSession),
  },
};

const sw = await import('../extension/background/service-worker.js');
const { saveSettings, getHistory } = await import('../extension/shared/storage.js');

test('executeScreenScan captures screen, extracts DOM context, calls AI, and saves history', async () => {
  await saveSettings({
    activeProvider: 'openai',
    intelligenceMode: 'instant',
    captureMode: 'hybrid',
    providers: {
      openai: { apiKey: 'sk-test-sw', fastModel: 'gpt-6.1-terra', smartModel: 'gpt-6-astra' },
    },
  });

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{
      message: {
        content: `### PERGUNTA 1
**Pergunta identificada:** Qual é o valor de 7 * 8?
**Tipo:** Matemática
**Resposta Direta:** 56
**Confiança:** Alta
**Explicação:** 7 multiplicado por 8 é igual a 56.`,
      },
    }],
  }), { status: 200, headers: { 'content-type': 'application/json' } });

  try {
    const res = await sw.executeScreenScan({ mode: 'instant' });
    assert.equal(res.ok, true);
    assert.equal(capturedCount, 1);
    assert.equal(res.parsed.questions.length, 1);
    assert.equal(res.parsed.questions[0].directAnswer, '56');

    const history = await getHistory();
    assert.equal(history.length, 1);
    assert.equal(history[0].title, 'Prova Online');

    // Second live scan with same DOM & no OffscreenCanvas change should return skipped or deduplicated
    const liveDup = await sw.executeScreenScan({ mode: 'live' });
    assert.equal(Boolean(liveDup.skipped || liveDup.foundNew === false), true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('executeScreenScan explains file:// PDF permission clearly when capture fails', async () => {
  const origCap = chrome.tabs.captureVisibleTab;
  chrome.tabs.captureVisibleTab = async () => {
    throw new Error('Cannot access contents of url "file:///home/doc.pdf".');
  };

  try {
    const res = await sw.executeScreenScan({
      tab: { id: 102, windowId: 1, title: 'doc.pdf', url: 'file:///home/doc.pdf' },
      mode: 'instant',
    });
    assert.equal(res.ok, false);
    assert.match(res.error, /Permitir acesso aos URLs de arquivo/);
  } finally {
    chrome.tabs.captureVisibleTab = origCap;
  }
});
