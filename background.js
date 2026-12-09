/* Service worker: owns the API keys, talks to the AI providers, stores history. */
importScripts('shared/moods.js');

const LMR = self.LMR;
const SKEY = 'lmr_settings';
const HKEY = 'lmr_history';
const PREF_FIELDS = ['mood', 'length', 'language', 'emoji', 'variants', 'askQuestion', 'useName', 'hashtags'];

/* ---------------------------- settings ---------------------------- */
async function loadSettings() {
  const o = await chrome.storage.local.get(SKEY);
  return LMR.mergeSettings(o[SKEY]);
}

function publicSettings(s) {
  const out = JSON.parse(JSON.stringify(s));
  const key = s.apiKeys[s.provider];
  out.hasKey = s.provider === 'custom' ? !!s.customBaseUrl : !!key;
  delete out.apiKeys;
  delete out.customBaseUrl;
  return out;
}

async function patchSettings(patch) {
  const s = await loadSettings();
  PREF_FIELDS.forEach(function (k) { if (patch && patch[k] !== undefined) s[k] = patch[k]; });
  await chrome.storage.local.set({ [SKEY]: s });
}

/* ---------------------------- history ----------------------------- */
async function getHistory() {
  const o = await chrome.storage.local.get(HKEY);
  return Array.isArray(o[HKEY]) ? o[HKEY] : [];
}
async function addHistory(item) {
  const h = await getHistory();
  h.unshift({ t: Date.now(), kind: item.kind, mood: item.mood, text: String(item.text || '').slice(0, 4000), who: item.who || '' });
  await chrome.storage.local.set({ [HKEY]: h.slice(0, 40) });
}
async function deleteHistory(t) {
  const h = (await getHistory()).filter(function (x) { return x.t !== t; });
  await chrome.storage.local.set({ [HKEY]: h });
}

/* --------------------------- AI providers ------------------------- */
async function httpJson(url, headers, body, retryWithoutTemp) {
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, 60000);
  let res, text;
  try {
    res = await fetch(url, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, headers), body: JSON.stringify(body), signal: ctrl.signal });
    text = await res.text();
  } catch (e) {
    clearTimeout(timer);
    if (e.name === 'AbortError') throw new Error('The AI provider took too long to answer (60s). Try again.');
    throw new Error('Could not reach the AI provider. Check your internet connection' + (url.indexOf('localhost') > -1 ? ' and that your local server is running.' : '.'));
  }
  clearTimeout(timer);
  let data = null;
  try { data = JSON.parse(text); } catch (e) { /* non-JSON */ }
  if (!res.ok) {
    const msg = (data && (data.error && (data.error.message || data.error) || data.message)) || text.slice(0, 200);
    // Some newer models reject a custom temperature — retry once without it.
    if (res.status === 400 && retryWithoutTemp && /temperature/i.test(String(msg))) {
      const b2 = Object.assign({}, body); delete b2.temperature;
      if (b2.generationConfig) { b2.generationConfig = Object.assign({}, b2.generationConfig); delete b2.generationConfig.temperature; }
      return httpJson(url, headers, b2, false);
    }
    if (res.status === 401 || res.status === 403) throw new Error('The API key was rejected (' + res.status + '). Check it in the extension settings.');
    if (res.status === 404) throw new Error('Model or endpoint not found. Check the model name in settings. (' + String(msg).slice(0, 120) + ')');
    if (res.status === 429) throw new Error('Rate limit or quota reached on your AI account. Wait a bit or check billing.');
    throw new Error('AI provider error ' + res.status + ': ' + String(msg).slice(0, 220));
  }
  return data;
}

async function callProvider(s, system, user) {
  const p = s.provider;
  const model = (s.models[p] || '').trim();
  const temp = LMR.clamp(Number(s.temperature), 0, 1.2);
  if (!model) throw new Error('No model name set for "' + p + '". Open the extension settings.');

  if (p === 'anthropic') {
    const d = await httpJson('https://api.anthropic.com/v1/messages', {
      'x-api-key': s.apiKeys.anthropic, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true'
    }, { model: model, max_tokens: 1500, temperature: Math.min(temp, 1), system: system, messages: [{ role: 'user', content: user }] }, true);
    return (d.content || []).map(function (b) { return b.text || ''; }).join('');
  }
  if (p === 'openai' || p === 'custom') {
    const base = p === 'openai' ? 'https://api.openai.com/v1' : String(s.customBaseUrl).replace(/\/+$/, '');
    const headers = {};
    if (s.apiKeys[p]) headers.authorization = 'Bearer ' + s.apiKeys[p];
    const body = { model: model, temperature: temp, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
    if (p === 'openai') body.response_format = { type: 'json_object' };
    const d = await httpJson(base + '/chat/completions', headers, body, true);
    return (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
  }
  if (p === 'gemini') {
    const d = await httpJson('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
      { 'x-goog-api-key': s.apiKeys.gemini },
      { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { temperature: temp, responseMimeType: 'application/json' } }, true);
    const c = d.candidates && d.candidates[0];
    if (!c) throw new Error('Gemini returned no answer' + (d.promptFeedback && d.promptFeedback.blockReason ? ' (blocked: ' + d.promptFeedback.blockReason + ')' : '.'));
    return ((c.content && c.content.parts) || []).map(function (x) { return x.text || ''; }).join('');
  }
  throw new Error('Unknown provider: ' + p);
}

function providerReady(s) {
  if (s.provider === 'custom') return !!s.customBaseUrl;
  return !!s.apiKeys[s.provider];
}

async function generate(req) {
  const s = await loadSettings();
  if (!providerReady(s)) {
    const off = LMR.offlineGenerate(req);
    if (off.error) return { ok: false, error: off.error };
    return { ok: true, offline: true, variants: off.variants, analysis: LMR.analyzeText((req.context && (req.context.mainText || req.context.selection)) || '', req.kind) };
  }
  const built = LMR.buildPrompt(req, s);
  const raw = await callProvider(s, built.system, built.user);
  const parsed = LMR.parseModelOutput(raw);
  let variants = parsed.variants.slice(0, built.count);
  if (built.limit) variants = variants.map(function (v) { return LMR.trimToLimit(v, built.limit); });
  if (!variants.length) throw new Error('The AI answered, but no usable text came back. Please press Generate again.');
  return { ok: true, offline: false, variants: variants, analysis: parsed.analysis };
}

/* ---------------------------- messages ---------------------------- */
const handlers = {
  getSettings: async function () { return { ok: true, settings: publicSettings(await loadSettings()) }; },
  patchSettings: async function (m) { await patchSettings(m.patch); return { ok: true }; },
  generate: async function (m) { return generate(m.req); },
  getHistory: async function () { return { ok: true, history: await getHistory() }; },
  addHistory: async function (m) { await addHistory(m.item); return { ok: true }; },
  deleteHistory: async function (m) { await deleteHistory(m.t); return { ok: true }; },
  openOptions: async function () { await chrome.runtime.openOptionsPage(); return { ok: true }; },
  ping: async function () {
    const s = await loadSettings();
    if (!providerReady(s)) return { ok: false, error: 'Add an API key (or custom endpoint) first.' };
    const raw = await callProvider(s, 'Reply with JSON only: {"variants":["pong"]}', 'ping');
    const out = LMR.parseModelOutput(raw);
    return { ok: true, sample: (out.variants[0] || raw || '').slice(0, 60) };
  }
};

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  const fn = msg && handlers[msg.type];
  if (!fn) return false;
  fn(msg).then(sendResponse).catch(function (e) { sendResponse({ ok: false, error: (e && e.message) || String(e) }); });
  return true;
});

/* ----------------- context menu + keyboard shortcut ---------------- */
function tellTab(tabId, payload) {
  if (tabId == null) return;
  chrome.tabs.sendMessage(tabId, payload).catch(function () { /* page not ready / not LinkedIn */ });
}

chrome.runtime.onInstalled.addListener(async function (details) {
  const o = await chrome.storage.local.get(SKEY);
  if (!o[SKEY]) await chrome.storage.local.set({ [SKEY]: LMR.mergeSettings({}) });
  chrome.contextMenus.removeAll(function () {
    chrome.contextMenus.create({
      id: 'lmr-selection', title: 'Mood Reply AI: draft a reply to “%s”', contexts: ['selection'],
      documentUrlPatterns: ['https://www.linkedin.com/*']
    });
  });
  if (details.reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId === 'lmr-selection') tellTab(tab && tab.id, { type: 'openPanel', selection: info.selectionText || '' });
});

chrome.commands.onCommand.addListener(async function (cmd) {
  if (cmd !== 'open-panel') return;
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tabs[0]) tellTab(tabs[0].id, { type: 'openPanel' });
});
