(async function () {
  'use strict';
  const L = window.LMR;
  const $ = (id) => document.getElementById(id);

  const MOOD_SEL = $('mood'), LANG_SEL = $('lang');
  L.MOODS.forEach((m) => MOOD_SEL.append(new Option(m.emoji + ' ' + m.label, m.id)));
  L.LANGS.forEach((l) => LANG_SEL.append(new Option(l.label, l.id)));

  const res = await chrome.runtime.sendMessage({ type: 'getSettings' });
  const s = (res && res.settings) || L.mergeSettings({});
  MOOD_SEL.value = s.mood; LANG_SEL.value = s.language; $('len').value = s.length;
  $('enabled').checked = s.enabled !== false;

  const st = $('status');
  if (!s.hasKey) {
    st.className = 'status';
    st.append('No AI key yet, so only simple offline templates work. ');
    const a = document.createElement('a'); a.href = '#'; a.textContent = 'Add your key'; a.onclick = openOptions;
    st.append(a, '.');
  } else {
    st.className = 'status ok';
    st.textContent = 'Connected: ' + s.provider + ' · ' + (s.models[s.provider] || '');
  }

  function openOptions(e) { if (e) e.preventDefault(); chrome.runtime.openOptionsPage(); window.close(); }
  $('settings').onclick = openOptions;

  $('enabled').onchange = async (e) => {
    const o = await chrome.storage.local.get('lmr_settings');
    const cur = L.mergeSettings(o.lmr_settings);
    cur.enabled = e.target.checked;
    await chrome.storage.local.set({ lmr_settings: cur });
  };

  $('openPanel').onclick = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !/^https:\/\/www\.linkedin\.com\//.test(tab.url || '')) { alert('Open a LinkedIn tab first (feed, a post, or messaging).'); return; }
    try { await chrome.tabs.sendMessage(tab.id, { type: 'openPanel' }); window.close(); }
    catch (e) { alert('Please refresh the LinkedIn tab once, then try again.'); }
  };

  $('go').onclick = async () => {
    const text = $('src').value.trim();
    const out = $('out'); out.textContent = '';
    if (!text) { out.append(Object.assign(document.createElement('div'), { className: 'err', textContent: 'Paste some text first.' })); return; }
    const kind = $('kind').value;
    const ctx = { mainText: '', author: '', otherName: '', charLimit: 300, selection: '', existingComments: [], mediaHints: [] };
    ctx.mainText = text;
    $('go').disabled = true; $('go').textContent = 'Writing…';
    const r = await chrome.runtime.sendMessage({
      type: 'generate',
      req: { kind, mood: MOOD_SEL.value, customMood: '', length: $('len').value, language: LANG_SEL.value, emoji: s.emoji, variants: 2, askQuestion: !!s.askQuestion, useName: s.useName !== false, hashtags: false, angle: '', draft: '', refine: null, context: ctx }
    });
    $('go').disabled = false; $('go').textContent = 'Generate';
    if (!r || !r.ok) { out.append(Object.assign(document.createElement('div'), { className: 'err', textContent: (r && r.error) || 'Something went wrong.' })); return; }
    r.variants.forEach((v) => {
      const card = document.createElement('div'); card.className = 'card';
      const t = document.createElement('div'); t.className = 't'; t.textContent = v;
      const b = document.createElement('button'); b.textContent = 'Copy';
      b.onclick = async () => { await navigator.clipboard.writeText(v); b.textContent = 'Copied ✓'; };
      card.append(t, b); out.append(card);
    });
  };
})();
