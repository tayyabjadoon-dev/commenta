(async function () {
  'use strict';
  const L = window.LMR;
  const $ = (id) => document.getElementById(id);
  const SKEY = 'lmr_settings';

  L.MOODS.forEach((m) => $('mood').append(new Option(m.emoji + ' ' + m.label, m.id)));
  L.LANGS.forEach((l) => $('language').append(new Option(l.label, l.id)));

  const KEY_LINKS = {
    anthropic: 'Create one at console.anthropic.com → API keys.',
    openai: 'Create one at platform.openai.com → API keys.',
    gemini: 'Create one at aistudio.google.com → Get API key.',
    custom: 'Optional for local servers such as Ollama.'
  };

  let s = L.mergeSettings((await chrome.storage.local.get(SKEY))[SKEY]);

  function fillProviderFields() {
    const p = $('provider').value;
    $('apiKey').value = s.apiKeys[p] || '';
    $('model').value = s.models[p] || '';
    $('baseWrap').hidden = p !== 'custom';
    $('keyHint').textContent = KEY_LINKS[p];
  }

  function load() {
    $('provider').value = s.provider;
    $('baseUrl').value = s.customBaseUrl || '';
    $('temperature').value = s.temperature;
    $('tempVal').textContent = '(' + s.temperature + ')';
    ['mood', 'length', 'language', 'emoji'].forEach((k) => { $(k).value = s[k]; });
    $('variants').value = String(s.variants);
    ['autoSuggestMood', 'askQuestion', 'useName', 'hashtags', 'enabled'].forEach((k) => { $(k).checked = s[k] !== false && !!s[k]; });
    ['name', 'role', 'company', 'industry', 'about', 'voice', 'avoid'].forEach((k) => { $('p_' + k).value = s.profile[k] || ''; });
    fillProviderFields();
  }

  function stashProviderFields() {
    const p = $('provider').value;
    s.apiKeys[p] = $('apiKey').value.trim();
    s.models[p] = $('model').value.trim();
  }

  $('provider').onchange = () => {
    // keep what was typed for the previous provider
    const prev = s.provider;
    s.apiKeys[prev] = $('apiKey').value.trim(); s.models[prev] = $('model').value.trim();
    s.provider = $('provider').value;
    fillProviderFields();
  };
  $('temperature').oninput = () => { $('tempVal').textContent = '(' + $('temperature').value + ')'; };

  async function collectAndSave() {
    stashProviderFields();
    s.provider = $('provider').value;
    s.customBaseUrl = $('baseUrl').value.trim();
    s.temperature = parseFloat($('temperature').value);
    ['mood', 'length', 'language', 'emoji'].forEach((k) => { s[k] = $(k).value; });
    s.variants = parseInt($('variants').value, 10);
    ['autoSuggestMood', 'askQuestion', 'useName', 'hashtags', 'enabled'].forEach((k) => { s[k] = $(k).checked; });
    ['name', 'role', 'company', 'industry', 'about', 'voice', 'avoid'].forEach((k) => { s.profile[k] = $('p_' + k).value.trim(); });

    if (s.provider === 'custom' && s.customBaseUrl) {
      try {
        const origin = new URL(s.customBaseUrl).origin + '/*';
        const has = await chrome.permissions.contains({ origins: [origin] });
        if (!has) {
          const ok = await chrome.permissions.request({ origins: [origin] });
          if (!ok) { $('saved').textContent = 'Saved, but Chrome did not grant access to ' + origin + ' so calls will fail.'; $('saved').className = 'bad'; }
        }
      } catch (e) { $('saved').textContent = 'That Base URL does not look valid.'; $('saved').className = 'bad'; return false; }
    }
    await chrome.storage.local.set({ [SKEY]: s });
    return true;
  }

  $('save').onclick = async () => {
    const ok = await collectAndSave();
    if (ok && !/bad/.test($('saved').className)) { $('saved').textContent = 'Saved ✓'; $('saved').className = 'ok'; }
    setTimeout(() => { $('saved').textContent = ''; $('saved').className = 'mut'; }, 3500);
  };

  $('test').onclick = async () => {
    $('testOut').className = 'mut'; $('testOut').textContent = 'Testing…';
    if (!(await collectAndSave())) return;
    const r = await chrome.runtime.sendMessage({ type: 'ping' });
    if (r && r.ok) { $('testOut').className = 'ok'; $('testOut').textContent = '✓ Works (' + r.sample + ')'; }
    else { $('testOut').className = 'bad'; $('testOut').textContent = '✗ ' + ((r && r.error) || 'Failed'); }
  };

  $('clearHist').onclick = async () => {
    await chrome.storage.local.remove('lmr_history');
    $('saved').className = 'ok'; $('saved').textContent = 'History cleared';
    setTimeout(() => { $('saved').textContent = ''; }, 2500);
  };

  load();
})();
