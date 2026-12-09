/*
 * Content script (runs on linkedin.com).
 *  - finds comment / reply / message / connection-note / post text boxes
 *  - shows a small "✨ AI" button next to them
 *  - opens a panel docked beside the box (next to the chat), reads the post / conversation / profile,
 *    lets the user pick a mood, asks the background worker for drafts and inserts the chosen one.
 *  It NEVER presses Send/Post for the user.
 */
(() => {
  'use strict';
  const L = window.LMR;
  if (window.__lmrLoaded || !L || !window.LMR_CSS) return;
  window.__lmrLoaded = true;

  const EDITOR_SEL = [
    'div.msg-form__contenteditable[contenteditable="true"]',
    'div[contenteditable="true"][role="textbox"]',
    '.ql-editor[contenteditable="true"]',
    '#custom-message',
    'textarea[name="message"]',
    '.msg-form textarea'
  ].join(',');

  /* ------------------------------------------------------------------ */
  /* tiny helpers                                                        */
  /* ------------------------------------------------------------------ */
  const clamp = L.clamp;
  const emptyCtx = () => ({ mainText: '', author: '', authorHeadline: '', quoted: '', articleTitle: '', mediaHints: [], existingComments: [], targetComment: null, otherName: '', profileText: '', selection: '', charLimit: 0 });

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k in el && k !== 'list') { try { el[k] = v; } catch (e) { el.setAttribute(k, v); } }
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    kids.flat(Infinity).forEach((c) => { if (c == null || c === false) return; el.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  }

  const cleanText = (s) => String(s || '')
    .replace(/ /g, ' ').replace(/hashtag\s*#/gi, '#').replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ')
    .replace(/(\.\.\.|…)\s*(see )?more\s*$/i, '').trim();

  const firstLine = (s) => cleanText(s).split('\n')[0].replace(/\s*[•·].*$/, '').replace(/\s*(Verified|View .*profile).*$/i, '').trim();

  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          const err = chrome.runtime.lastError;
          if (err) resolve({ ok: false, error: /context invalidated|receiving end/i.test(err.message) ? 'The extension was updated or reloaded. Please refresh this LinkedIn tab.' : err.message });
          else resolve(res || { ok: false, error: 'No answer from the extension.' });
        });
      } catch (e) { resolve({ ok: false, error: 'The extension was updated or reloaded. Please refresh this LinkedIn tab.' }); }
    });
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const isTextarea = (el) => el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT');
  const editorText = (el) => !el ? '' : (isTextarea(el) ? el.value : (el.innerText || '')).replace(/​/g, '').trim();

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 30 || r.height < 8) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }

  /* ------------------------------------------------------------------ */
  /* state                                                               */
  /* ------------------------------------------------------------------ */
  const state = {
    settings: null, host: null, shadow: null, layer: null, panel: null, refs: {},
    editors: new Map(), lastEditor: null, editor: null, kind: 'generic', ctx: emptyCtx(),
    opts: null, results: [], analysis: null, busy: false, userMoved: false, tab: 'gen',
    suggested: null, moodTouched: false, open: false, toastTimer: 0, saveTimer: 0, scanTimer: 0, raf: 0
  };

  async function loadSettings() {
    const r = await send({ type: 'getSettings' });
    if (r && r.ok) state.settings = r.settings;
    else if (!state.settings) { state.settings = Object.assign(L.mergeSettings({}), { hasKey: false }); state.settings.loadError = r && r.error; }
    return state.settings;
  }

  function initOpts() {
    const s = state.settings;
    state.opts = {
      mood: s.mood, customMood: '', length: s.length, language: s.language, emoji: s.emoji,
      variants: s.variants, askQuestion: !!s.askQuestion, useName: s.useName !== false, hashtags: !!s.hashtags,
      polishDraft: false, angle: ''
    };
  }

  /* ------------------------------------------------------------------ */
  /* Shadow DOM host                                                     */
  /* ------------------------------------------------------------------ */
  function ensureHost() {
    if (state.host && state.host.isConnected) return;
    const host = document.createElement('div');
    host.id = 'lmr-host';
    host.style.cssText = 'all:initial;position:fixed;inset:0;width:0;height:0;z-index:2147483000;';
    const shadow = host.attachShadow({ mode: 'open' });
    try { const sheet = new CSSStyleSheet(); sheet.replaceSync(window.LMR_CSS); shadow.adoptedStyleSheets = [sheet]; }
    catch (e) { const st = document.createElement('style'); st.textContent = window.LMR_CSS; shadow.append(st); }
    const layer = h('div', { class: 'layer' });
    shadow.append(layer);
    document.documentElement.append(host);
    Object.assign(state, { host, shadow, layer, panel: null });
  }

  /* ------------------------------------------------------------------ */
  /* Finding the text boxes                                              */
  /* ------------------------------------------------------------------ */
  function classify(el) {
    const label = ((el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('data-placeholder') || '') + ' ' + (el.getAttribute('placeholder') || '')).toLowerCase();
    if (el.id === 'custom-message' || el.closest('.send-invite, [data-test-modal-id="send-invite-modal"], [aria-labelledby*="send-invite"]')) return 'connect';
    if (/comment|reply/.test(label)) {
      return (/reply/.test(label) || el.closest('.comments-comment-item, article.comments-comment-entity, [class*="comments-comment-entity"]')) ? 'reply' : 'comment';
    }
    if (/message/.test(label)) return 'message';
    if (el.closest('.msg-form, .msg-overlay-conversation-bubble, .msg-convo-wrapper, .msg-thread, [class*="msg-overlay"], [class*="msg-form"]')) return 'message';
    if (el.closest('.comments-comment-box, .comments-comment-texteditor, [class*="comments-comment-box"], [class*="comment-box"]')) {
      return el.closest('.comments-comment-item, article.comments-comment-entity, [class*="comments-comment-entity"]') ? 'reply' : 'comment';
    }
    if (/talk about|start a post|share/.test(label) || el.closest('.share-creation-state, .share-box, [class*="share-creation"], [class*="share-box"]')) return 'post';
    return null;
  }

  function createFab(editor) {
    const btn = h('button', {
      class: 'fab', title: 'Mood Reply AI (Alt+Shift+L)',
      onMousedown: (e) => e.preventDefault(),
      onClick: (e) => { e.preventDefault(); e.stopPropagation(); openPanel({ editor }); }
    }, '✨ AI');
    state.layer.append(btn);
    return btn;
  }

  function scan() {
    if (!state.settings) return;
    ensureHost();
    if (state.settings.enabled === false) { state.editors.forEach((r) => r.btn.remove()); state.editors.clear(); return; }
    const found = new Set();
    document.querySelectorAll(EDITOR_SEL).forEach((el) => {
      if (!isVisible(el)) return;
      const kind = classify(el);
      if (!kind) return;
      found.add(el);
      const rec = state.editors.get(el);
      if (!rec) state.editors.set(el, { kind, btn: createFab(el) });
      else { rec.kind = kind; if (!rec.btn.isConnected) state.layer.append(rec.btn); }
    });
    for (const [el, rec] of state.editors) {
      if (!found.has(el)) { rec.btn.remove(); state.editors.delete(el); }
    }
    positionAll();
  }

  function positionAll() {
    for (const [el, rec] of state.editors) {
      const r = el.getBoundingClientRect();
      const onScreen = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
      rec.btn.hidden = !onScreen;
      if (!onScreen) continue;
      rec.btn.style.left = clamp(r.right - 64, 4, innerWidth - 70) + 'px';
      rec.btn.style.top = clamp(r.top - 31, 4, innerHeight - 30) + 'px';
    }
  }

  function scheduleScan() { clearTimeout(state.scanTimer); state.scanTimer = setTimeout(scan, 350); }
  function scheduleLayout() {
    if (state.raf) return;
    state.raf = requestAnimationFrame(() => {
      state.raf = 0;
      positionAll();
      if (state.open && !state.userMoved) placePanel();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Context extraction                                                  */
  /* ------------------------------------------------------------------ */
  function textsOf(root, selectors, skip) {
    for (const s of selectors) {
      const els = Array.from(root.querySelectorAll(s)).filter((el) => !(skip && el.closest(skip)));
      const keep = els.filter((el) => !els.some((o) => o !== el && o.contains(el)));
      const texts = [];
      keep.forEach((el) => { const t = cleanText(el.innerText); if (t.length > 15 && !texts.includes(t)) texts.push(t); });
      if (texts.length) return texts;
    }
    return [];
  }

  const COMMENT_AREA = '.comments-comments-list, .comments-comment-item, .comments-comment-entity, [class*="comments-comment-item"], [class*="comments-comment-entity"], [class*="comments-comments-list"]';

  function findPost(editor) {
    const sels = ['.feed-shared-update-v2', '[data-urn^="urn:li:activity"]', '[data-id^="urn:li:activity"]', '[data-urn^="urn:li:ugcPost"]', '[data-urn^="urn:li:share"]', '.occludable-update', 'div[role="listitem"]', 'article'];
    for (const s of sels) { const c = editor.closest(s); if (c) return c; }
    let n = editor;
    for (let i = 0; i < 14 && n.parentElement; i++) {
      n = n.parentElement;
      const t = n.innerText || '';
      if (t.length > 200 && /\b(like|comment|repost|send)\b/i.test(t) && n.querySelector('a[href*="/in/"], a[href*="/company/"]')) return n;
    }
    return document.querySelector('main') || document.body;
  }

  function extractPostContext(editor, isReply) {
    const ctx = emptyCtx();
    const root = findPost(editor);
    const texts = textsOf(root, ['.update-components-text', '.feed-shared-inline-show-more-text', '.feed-shared-update-v2__description', '.feed-shared-text', '[data-testid="expandable-text-box"]', '.update-components-update-v2__commentary', '.break-words'], COMMENT_AREA);
    if (texts.length) { ctx.mainText = texts[0]; if (texts.length > 1) ctx.quoted = texts.slice(1).join('\n\n'); }
    if (!ctx.mainText) {
      let best = '';
      root.querySelectorAll('span[dir="ltr"], div[dir="ltr"], p').forEach((el) => { if (el.closest(COMMENT_AREA)) return; const t = cleanText(el.innerText); if (t.length > best.length) best = t; });
      ctx.mainText = best;
    }
    const pickFirst = (sels, r) => { for (const s of sels) { const el = (r || root).querySelector(s); const t = el && firstLine(el.innerText); if (t) return t; } return ''; };
    ctx.author = pickFirst(['.update-components-actor__title [aria-hidden="true"]', '.update-components-actor__name [aria-hidden="true"]', '.update-components-actor__title', '.update-components-actor__name', '.feed-shared-actor__name', 'a[href*="/in/"] span[aria-hidden="true"]', 'a[href*="/company/"] span[aria-hidden="true"]']);
    ctx.authorHeadline = pickFirst(['.update-components-actor__description [aria-hidden="true"]', '.update-components-actor__description', '.feed-shared-actor__description']);
    const art = root.querySelector('.update-components-article__title, .update-components-article-first-party__title');
    if (art) ctx.articleTitle = cleanText(art.innerText).slice(0, 160);
    const alts = [];
    root.querySelectorAll('.update-components-image img[alt], .update-components-carousel img[alt], .feed-shared-image img[alt], .update-components-linkedin-video img[alt]').forEach((img) => {
      const a = (img.alt || '').trim();
      if (a.length > 12 && !/no alternative text|image preview|may be (an )?image|profile photo|photo of/i.test(a) && !alts.includes(a)) alts.push(a.slice(0, 160));
    });
    ctx.mediaHints = alts.slice(0, 2);

    const commentSel = '.comments-comment-item__main-content, .comments-comment-entity__content, .comments-comment-item-content-body';
    if (isReply) {
      const item = editor.closest('.comments-comment-item, article.comments-comment-entity, [class*="comments-comment-entity"]');
      if (item) {
        const body = item.querySelector(commentSel);
        const who = item.querySelector('.comments-post-meta__name-text [aria-hidden="true"], .comments-post-meta__name-text, .comments-comment-meta__description-title');
        if (body) ctx.targetComment = { author: who ? firstLine(who.innerText) : '', text: cleanText(body.innerText).slice(0, 700) };
      }
    } else {
      const ex = [];
      root.querySelectorAll(commentSel).forEach((el) => { const t = cleanText(el.innerText); if (t && ex.length < 3) ex.push(t.slice(0, 200)); });
      ctx.existingComments = ex;
    }
    return ctx;
  }

  const sameName = (a, b) => {
    const x = (a || '').toLowerCase().replace(/[^\p{L}\s]/gu, '').trim(), y = (b || '').toLowerCase().replace(/[^\p{L}\s]/gu, '').trim();
    if (!x || !y) return false;
    return x === y || x.includes(y) || y.includes(x) || x.split(/\s+/)[0] === y.split(/\s+/)[0];
  };

  function extractMessageContext(editor) {
    const ctx = emptyCtx();
    const root = editor.closest('.msg-overlay-conversation-bubble, .msg-convo-wrapper, .msg-thread, [class*="msg-overlay-conversation-bubble"]')
      || document.querySelector('.msg-convo-wrapper, .msg-thread') || document.body;
    for (const s of ['.msg-overlay-bubble-header__title a', '.msg-overlay-bubble-header__title', '.msg-thread__link-to-profile', '.msg-entity-lockup__entity-title', '.msg-title-bar h2', '.msg-overlay-conversation-bubble-header h2']) {
      const el = root.querySelector(s);
      const t = el && firstLine(el.innerText);
      if (t && !/^(messaging|new message)$/i.test(t)) { ctx.otherName = t; break; }
    }
    ctx.author = ctx.otherName;
    let items = Array.from(root.querySelectorAll('li.msg-s-message-list__event'));
    if (!items.length) items = Array.from(root.querySelectorAll('.msg-s-event-listitem'));
    const lines = [];
    let lastSender = '';
    items.forEach((li) => {
      const nm = li.querySelector('.msg-s-message-group__name, .msg-s-message-group__profile-link');
      if (nm) lastSender = firstLine(nm.innerText);
      const bodies = Array.from(li.querySelectorAll('.msg-s-event-listitem__body, .msg-s-event__content p')).map((b) => cleanText(b.innerText)).filter(Boolean);
      if (!bodies.length) return;
      const other = li.matches('.msg-s-event-listitem--other') || !!li.querySelector('.msg-s-event-listitem--other')
        || (ctx.otherName && lastSender && sameName(lastSender, ctx.otherName));
      bodies.forEach((b) => lines.push((other ? 'Them' : 'Me') + ': ' + b));
    });
    ctx.mainText = lines.slice(-12).join('\n');
    if (!ctx.mainText) {
      const card = root.querySelector('.msg-s-profile-card, [class*="msg-s-profile-card"]');
      if (card) ctx.profileText = cleanText(card.innerText).slice(0, 500);
    }
    return ctx;
  }

  function extractProfileContext(editor) {
    const ctx = emptyCtx();
    const modal = editor.closest('.artdeco-modal, [role="dialog"]');
    const mtxt = modal ? (modal.innerText || '') : '';
    const lim = mtxt.match(/\d+\s*\/\s*(\d+)/);
    ctx.charLimit = (isTextarea(editor) && editor.maxLength > 0 ? editor.maxLength : 0) || (lim ? parseInt(lim[1], 10) : 0) || 300;
    if (location.pathname.startsWith('/in/')) {
      const q = (s) => { const el = document.querySelector(s); return el ? cleanText(el.innerText) : ''; };
      ctx.author = firstLine(q('main h1') || q('h1'));
      const headline = firstLine(q('main .text-body-medium.break-words') || q('.text-body-medium.break-words'));
      const loc = firstLine(q('main .text-body-small.inline.t-black--light.break-words'));
      const aboutSec = document.querySelector('#about') && document.querySelector('#about').closest('section');
      const about = aboutSec ? cleanText((aboutSec.querySelector('.inline-show-more-text, .pv-shared-text-with-see-more, span[aria-hidden="true"]') || {}).innerText || '').slice(0, 500) : '';
      ctx.authorHeadline = headline;
      ctx.mainText = [headline && 'Headline: ' + headline, loc && 'Location: ' + loc, about && 'About: ' + about].filter(Boolean).join('\n');
    } else {
      const m = mtxt.match(/(?:invite|connect(?:ing)? with|to)\s+([^\n?.]{2,50})/i);
      if (m) ctx.author = firstLine(m[1]);
    }
    return ctx;
  }

  function collectContext(editor, kind) {
    try {
      if (!editor) return emptyCtx();
      if (kind === 'comment' || kind === 'reply') return extractPostContext(editor, kind === 'reply');
      if (kind === 'message') return extractMessageContext(editor);
      if (kind === 'connect') return extractProfileContext(editor);
    } catch (e) { console.warn('[Mood Reply AI] context scan failed', e); }
    return emptyCtx();
  }

  /* ------------------------------------------------------------------ */
  /* Insert / copy                                                       */
  /* ------------------------------------------------------------------ */
  function placeCaretEnd(el) {
    try { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) { /* ignore */ }
  }

  function insertIntoEditor(el, text) {
    if (!el || !el.isConnected) return false;
    el.focus();
    if (isTextarea(el)) {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, el.maxLength > 0 ? text.slice(0, el.maxLength) : text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    try {
      const sel = getSelection(); const range = document.createRange();
      range.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(range);
      document.execCommand('delete');
      let ok = true;
      text.split('\n').forEach((line, i) => {
        if (i > 0) ok = document.execCommand('insertLineBreak') && ok;
        if (line) ok = document.execCommand('insertText', false, line) && ok;
      });
      if (ok && editorText(el).length >= Math.min(6, text.replace(/\s/g, '').length)) return true;
    } catch (e) { /* fall through to manual insert */ }
    while (el.firstChild) el.removeChild(el.firstChild);
    text.split('\n').forEach((line) => { const p = document.createElement('p'); if (line) p.textContent = line; else p.append(document.createElement('br')); el.append(p); });
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    placeCaretEnd(el);
    return true;
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.append(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { /* ignore */ }
      ta.remove(); return ok;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Panel UI                                                            */
  /* ------------------------------------------------------------------ */
  function select(id, items, onChange) {
    const el = h('select', { onChange: (e) => onChange(e.target.value) }, items.map(([v, t]) => h('option', { value: v }, t)));
    state.refs[id] = el;
    return el;
  }

  function buildPanel() {
    const R = state.refs = {};
    const ref = (id, el) => (R[id] = el);
    const panel = h('div', { class: 'panel', role: 'dialog', 'aria-label': 'Mood Reply AI', hidden: true, onKeydown: (e) => { if (e.key === 'Escape') closePanel(); e.stopPropagation(); }, onKeyup: (e) => e.stopPropagation(), onKeypress: (e) => e.stopPropagation() },
      h('div', { class: 'hdr', onMousedown: startDrag },
        h('div', { class: 'ttl' }, h('span', null, '✨'), h('b', null, 'Mood Reply AI'), ref('kindChip', h('span', { class: 'chip' }, 'Comment'))),
        h('div', { class: 'hbtns' },
          h('button', { title: 'Settings', onClick: () => send({ type: 'openOptions' }) }, '⚙'),
          h('button', { title: 'Close (Esc)', onClick: closePanel }, '✕'))),
      h('div', { class: 'tabs' },
        ref('tabGen', h('button', { class: 'on', onClick: () => setTab('gen') }, 'Generate')),
        ref('tabHist', h('button', { onClick: () => setTab('hist') }, 'History'))),
      ref('bodyGen', h('div', { class: 'body' },
        ref('banner', h('div', { class: 'banner', hidden: true })),
        ref('ctxBox', h('details', { class: 'ctx', open: true },
          h('summary', null, '📌 What I read from the page', ref('ctxMeta', h('span', { class: 'mini' }))),
          h('div', { class: 'inner' },
            ref('analysis', h('div', { class: 'analysis' })),
            ref('ctxText', h('textarea', { rows: 4, placeholder: 'Nothing detected. Paste the post / chat text here (or highlight text on the page and use the right-click menu).', onInput: (e) => { state.ctx.mainText = e.target.value; refreshSuggestion(); } })),
            h('div', { class: 'row' }, h('button', { class: 'link', onClick: rescan }, '↻ Re-scan page'), ref('ctxWho', h('span', { class: 'mini' })))))),
        h('div', { class: 'lbl' }, 'Mood', ref('suggTxt', h('span', { class: 'sugg-txt', hidden: true, onClick: () => { if (state.suggested) setMood(state.suggested, true); } }))),
        ref('moods', h('div', { class: 'moods' })),
        ref('customMood', h('input', { type: 'text', placeholder: 'Or type your own mood… e.g. "warm but to the point"', onInput: (e) => { state.opts.customMood = e.target.value; renderMoods(); } })),
        h('div', { class: 'grid2' },
          h('label', null, 'Length', select('selLength', [['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']], (v) => setOpt('length', v))),
          h('label', null, 'Language', select('selLang', L.LANGS.map((l) => [l.id, l.label]), (v) => setOpt('language', v))),
          h('label', null, 'Emoji', select('selEmoji', [['none', 'None'], ['few', 'A few'], ['more', 'More']], (v) => setOpt('emoji', v))),
          h('label', null, 'Variants', select('selVar', [['1', '1'], ['2', '2'], ['3', '3']], (v) => setOpt('variants', parseInt(v, 10))))),
        h('div', { class: 'toggles' },
          h('label', null, ref('tQ', h('input', { type: 'checkbox', onChange: (e) => setOpt('askQuestion', e.target.checked) })), 'Ask a question'),
          h('label', null, ref('tN', h('input', { type: 'checkbox', onChange: (e) => setOpt('useName', e.target.checked) })), 'Use their name'),
          ref('lblHash', h('label', null, ref('tH', h('input', { type: 'checkbox', onChange: (e) => setOpt('hashtags', e.target.checked) })), 'Hashtags')),
          ref('lblDraft', h('label', null, ref('tD', h('input', { type: 'checkbox', onChange: (e) => { state.opts.polishDraft = e.target.checked; } })), 'Polish my draft'))),
        ref('angle', h('input', { type: 'text', placeholder: 'My angle / what I want to say (optional)', onInput: (e) => { state.opts.angle = e.target.value; } })),
        ref('btnGen', h('button', { class: 'primary', onClick: () => runGenerate(null) }, '✨ Generate')),
        ref('results', h('div', { class: 'results', style: 'display:flex;flex-direction:column;gap:8px' })))),
      ref('bodyHist', h('div', { class: 'body', hidden: true })),
      h('div', { class: 'ftr' }, 'Drafts only: you review and press Send yourself · Alt+Shift+L'),
      ref('toast', h('div', { class: 'toast', hidden: true })));
    state.layer.append(panel);
    state.panel = panel;
  }

  function setTab(t) {
    state.tab = t;
    state.refs.tabGen.className = t === 'gen' ? 'on' : '';
    state.refs.tabHist.className = t === 'hist' ? 'on' : '';
    state.refs.bodyGen.hidden = t !== 'gen';
    state.refs.bodyHist.hidden = t !== 'hist';
    if (t === 'hist') renderHistory();
  }

  function toast(msg) {
    const t = state.refs.toast; if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  function setBanner(text, isErr, withSettings) {
    const b = state.refs.banner;
    b.className = 'banner' + (isErr ? ' err' : '');
    b.textContent = '';
    if (!text) { b.hidden = true; return; }
    b.append(text);
    if (withSettings) b.append(h('button', { class: 'link', onClick: () => send({ type: 'openOptions' }) }, 'Open settings'));
    b.hidden = false;
  }

  function renderMoods() {
    const wrap = state.refs.moods; wrap.textContent = '';
    const custom = !!state.opts.customMood.trim();
    L.MOODS.forEach((m) => {
      const on = !custom && state.opts.mood === m.id;
      wrap.append(h('button', {
        class: 'mood' + (state.suggested === m.id ? ' sugg' : ''), title: m.hint, 'aria-pressed': String(on),
        onClick: () => setMood(m.id, true)
      }, m.emoji + ' ' + m.label));
    });
  }

  function setMood(id, touched) {
    state.opts.mood = id; state.opts.customMood = ''; state.refs.customMood.value = '';
    if (touched) { state.moodTouched = true; persistPrefs(); }
    renderMoods();
  }

  function setOpt(k, v) { state.opts[k] = v; persistPrefs(); }

  function persistPrefs() {
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => {
      const o = state.opts;
      send({ type: 'patchSettings', patch: { mood: o.mood, length: o.length, language: o.language, emoji: o.emoji, variants: o.variants, askQuestion: o.askQuestion, useName: o.useName, hashtags: o.hashtags } });
    }, 500);
  }

  function renderAnalysis() {
    const box = state.refs.analysis; box.textContent = '';
    const a = state.analysis; if (!a) return;
    if (a.type) box.append(h('span', { class: 'tag' }, '🏷 ' + a.type));
    if (a.sentiment) box.append(h('span', { class: 'tag ' + (a.sentiment === 'positive' ? 'pos' : a.sentiment === 'negative' ? 'neg' : '') }, (a.sentiment === 'positive' ? '🙂 ' : a.sentiment === 'negative' ? '🙁 ' : '😐 ') + a.sentiment));
    if (a.keywords && a.keywords.length) box.append(h('span', { class: 'tag' }, '🔑 ' + a.keywords.slice(0, 4).join(', ')));
  }

  function refreshSuggestion() {
    const text = state.ctx.mainText || state.ctx.selection || '';
    const a = L.analyzeText(text, state.kind);
    state.analysis = Object.assign({}, state.analysis || {}, { type: a.type, sentiment: a.sentiment, keywords: a.keywords });
    state.suggested = a.suggestedMood;
    const sm = state.refs.suggTxt;
    const m = L.moodById(state.suggested);
    if (m && text.trim()) { sm.textContent = '✨ suggested: ' + m.emoji + ' ' + m.label; sm.hidden = false; } else { sm.hidden = true; state.suggested = null; }
    renderAnalysis(); renderMoods();
  }

  function renderContext() {
    const R = state.refs, c = state.ctx;
    R.ctxText.value = c.mainText || c.selection || '';
    const bits = [];
    if (c.author) bits.push((state.kind === 'message' ? 'chat with ' : state.kind === 'connect' ? 'profile: ' : 'by ') + c.author);
    if (state.kind === 'reply' && c.targetComment) bits.push('replying to ' + (c.targetComment.author || 'a comment'));
    R.ctxWho.textContent = bits.join(' · ');
    R.ctxMeta.textContent = (c.mainText || c.selection) ? '(' + (c.mainText || c.selection).length + ' chars)' : '(nothing found)';
  }

  function syncControls() {
    const R = state.refs, o = state.opts;
    R.selLength.value = o.length; R.selLang.value = o.language; R.selEmoji.value = o.emoji; R.selVar.value = String(o.variants);
    R.tQ.checked = o.askQuestion; R.tN.checked = o.useName; R.tH.checked = o.hashtags; R.tD.checked = o.polishDraft;
    R.customMood.value = o.customMood; R.angle.value = o.angle;
    R.lblHash.hidden = state.kind !== 'post';
    const draft = state.editor ? editorText(state.editor) : '';
    R.lblDraft.hidden = !(draft && state.kind !== 'post');
    if (!R.lblDraft.hidden) { o.polishDraft = true; R.tD.checked = true; }
    R.angle.placeholder = state.kind === 'post' ? 'What is the post about? (idea, story, key points)' : 'My angle / what I want to say (optional)';
  }

  function rescan() {
    state.ctx = collectContext(state.editor, state.kind);
    renderContext(); refreshSuggestion(); syncControls();
    toast(state.ctx.mainText ? 'Context refreshed' : 'Still nothing found — paste it in the box');
  }

  /* ------------------------------ results ----------------------------- */
  const wordCount = (t) => (t.trim().match(/\S+/g) || []).length;

  function renderResults() {
    const box = state.refs.results; box.textContent = '';
    if (state.busy) { for (let i = 0; i < Math.max(1, state.opts.variants); i++) box.append(h('div', { class: 'skel' })); return; }
    if (!state.results.length) return;
    const limit = L.limitFor(state.kind, state.ctx);
    state.results.forEach((text, i) => {
      const txt = h('div', { class: 'cardtxt', contenteditable: 'true' }, text);
      const cnt = h('span', { class: 'count' });
      const upd = () => { const t = txt.innerText; cnt.textContent = limit ? t.length + '/' + limit + ' chars' : wordCount(t) + ' words'; cnt.className = 'count' + (limit && t.length > limit ? ' over' : ''); };
      txt.addEventListener('input', upd); upd();
      const get = () => txt.innerText.replace(/\n{3,}/g, '\n\n').trim();
      box.append(h('div', { class: 'card' }, txt,
        h('div', { class: 'cbar' },
          h('button', { class: 'ins', onClick: () => doInsert(get()) }, '⤵ Insert'),
          h('button', { onClick: () => doCopy(get()) }, '⧉ Copy'),
          h('button', { title: 'Make it shorter', onClick: () => runGenerate({ action: 'shorter', text: get() }, i) }, '− Shorter'),
          h('button', { title: 'Make it longer', onClick: () => runGenerate({ action: 'longer', text: get() }, i) }, '+ Longer'),
          h('button', { title: 'Another version', onClick: () => runGenerate({ action: 'redo', text: get() }, i) }, '↻'),
          cnt)));
    });
  }

  async function doInsert(text) {
    if (!text) return;
    const ed = state.editor && state.editor.isConnected ? state.editor : (state.lastEditor && state.lastEditor.isConnected ? state.lastEditor : null);
    if (!ed) { await doCopy(text); toast('No text box found, so I copied it instead'); return; }
    insertIntoEditor(ed, text);
    saveHistory(text);
    toast('Inserted ✓ Review it, then press Send yourself (Ctrl+Z to undo)');
  }

  async function doCopy(text) {
    const ok = await copyText(text);
    saveHistory(text);
    toast(ok ? 'Copied ✓' : 'Could not copy — select the text manually');
  }

  function saveHistory(text) {
    send({ type: 'addHistory', item: { kind: state.kind, mood: state.opts.customMood.trim() || state.opts.mood, text, who: state.ctx.author || state.ctx.otherName || '' } });
  }

  async function renderHistory() {
    const box = state.refs.bodyHist; box.textContent = '';
    const r = await send({ type: 'getHistory' });
    const list = (r && r.history) || [];
    if (!list.length) { box.append(h('div', { class: 'empty' }, 'Nothing yet. Drafts you insert or copy will show up here.')); return; }
    list.forEach((it) => {
      const m = L.moodById(it.mood);
      box.append(h('div', { class: 'card' },
        h('div', { class: 'hist-meta' }, (L.KINDS[it.kind] ? L.KINDS[it.kind].label : 'Text') + ' · ' + (m ? m.emoji + ' ' + m.label : it.mood) + (it.who ? ' · ' + it.who : '') + ' · ' + new Date(it.t).toLocaleString()),
        h('div', { class: 'cardtxt' }, it.text),
        h('div', { class: 'cbar' },
          h('button', { class: 'ins', onClick: () => doInsert(it.text) }, '⤵ Insert'),
          h('button', { onClick: () => doCopy(it.text) }, '⧉ Copy'),
          h('button', { onClick: async () => { await send({ type: 'deleteHistory', t: it.t }); renderHistory(); } }, '🗑'))));
    });
  }

  /* ----------------------------- generating --------------------------- */
  function buildRequest(refine) {
    const o = state.opts;
    const draft = state.editor ? editorText(state.editor) : '';
    const ctx = Object.assign({}, state.ctx);
    return {
      kind: state.kind, mood: o.mood, customMood: o.customMood.trim(), length: o.length, language: o.language, emoji: o.emoji,
      variants: refine ? 1 : o.variants, askQuestion: o.askQuestion, useName: o.useName, hashtags: o.hashtags && state.kind === 'post',
      angle: o.angle.trim(), draft: ((o.polishDraft && draft) || (state.kind === 'post' && draft)) ? draft : '',
      refine: refine || null, context: ctx
    };
  }

  async function runGenerate(refine, index) {
    if (state.busy) return;
    const o = state.opts;
    if (state.kind === 'post' && !o.angle.trim() && !(state.editor && editorText(state.editor))) {
      setBanner('Tell me what the post is about: type the idea in the box above or in "My angle".', true); return;
    }
    if (!refine && !(state.ctx.mainText || state.ctx.selection || o.angle.trim() || (state.editor && editorText(state.editor))) && state.kind !== 'message') {
      setBanner('I could not read any text from the page. Paste the post / profile text into the context box above, or add your angle.', true); return;
    }
    setBanner('', false);
    state.busy = true; state.refs.btnGen.disabled = true; state.refs.btnGen.textContent = '⏳ Writing…';
    const keep = state.results.slice();
    if (!refine) { state.results = []; renderResults(); }
    const res = await send({ type: 'generate', req: buildRequest(refine) });
    state.busy = false; state.refs.btnGen.disabled = false; state.refs.btnGen.textContent = '✨ Generate';
    if (!res || !res.ok) {
      state.results = keep; renderResults();
      setBanner((res && res.error) || 'Something went wrong. Please try again.', true, /key|model|settings/i.test((res && res.error) || ''));
      return;
    }
    if (refine && typeof index === 'number') { keep[index] = res.variants[0] || keep[index]; state.results = keep; }
    else state.results = res.variants;
    if (res.analysis) {
      state.analysis = Object.assign({}, state.analysis || {}, { type: res.analysis.type || (state.analysis && state.analysis.type), sentiment: res.analysis.sentiment || (state.analysis && state.analysis.sentiment) });
      if (res.analysis.suggestedMood) state.suggested = res.analysis.suggestedMood;
      renderAnalysis(); renderMoods();
    }
    if (res.offline) setBanner('Offline basic mode: these are simple templates. Add your AI key in Settings for accurate, personalised drafts.', false, true);
    renderResults();
    if (!state.userMoved) requestAnimationFrame(placePanel);
  }

  /* ------------------------ open / close / position ------------------- */
  function pickEditor() {
    const ae = document.activeElement;
    const live = (e) => e && e.isConnected && isVisible(e);
    const fromActive = ae && state.editors.has(ae) ? ae : (ae && ae.closest ? Array.from(state.editors.keys()).find((e) => e.contains(ae)) : null);
    if (live(fromActive)) return fromActive;
    if (live(state.lastEditor) && state.editors.has(state.lastEditor)) return state.lastEditor;
    for (const e of state.editors.keys()) if (live(e)) return e;
    return null;
  }

  async function openPanel(opts) {
    opts = opts || {};
    if (!state.settings || !state.settings.loaded) { await loadSettings(); state.settings.loaded = true; }
    ensureHost();
    if (!state.panel || !state.panel.isConnected) buildPanel();
    if (!state.opts) initOpts();

    const editor = opts.editor || pickEditor();
    const kind = editor ? ((state.editors.get(editor) || {}).kind || classify(editor) || 'generic') : 'generic';
    const changed = editor !== state.editor || kind !== state.kind;
    state.editor = editor; state.kind = kind;
    if (editor) state.lastEditor = editor;
    if (changed || opts.selection == null) { state.results = []; state.analysis = null; state.moodTouched = false; state.opts.angle = ''; state.opts.customMood = ''; state.opts.polishDraft = false; }

    state.ctx = collectContext(editor, kind);
    if (opts.selection) {
      state.ctx.selection = opts.selection.trim().slice(0, 1500);
      if (kind === 'generic' || (!state.ctx.mainText && kind !== 'message')) { state.ctx.mainText = state.ctx.selection; state.ctx.selection = ''; }
    }
    state.userMoved = false; state.open = true;
    state.refs.kindChip.textContent = (L.KINDS[kind] || L.KINDS.generic).label;
    setTab('gen'); setBanner('', false);
    renderContext(); refreshSuggestion();
    if (state.settings.autoSuggestMood !== false && !state.moodTouched && state.suggested) setMood(state.suggested, false);
    syncControls(); renderMoods(); renderResults();
    if (state.settings.hasKey === false) setBanner('No AI key yet: basic offline mode. Add a key for accurate, personalised drafts. ', false, true);
    if (state.settings.loadError) setBanner(state.settings.loadError, true);
    state.panel.hidden = false;
    placePanel();
  }

  function closePanel() {
    state.open = false;
    if (state.panel) state.panel.hidden = true;
    if (state.editor && state.editor.isConnected) { try { state.editor.focus(); } catch (e) { /* ignore */ } }
  }

  function placePanel() {
    const p = state.panel; if (!p || p.hidden) return;
    const pw = p.offsetWidth || 384, ph = Math.min(p.offsetHeight || 560, innerHeight - 16), gap = 12, vw = innerWidth, vh = innerHeight;
    let left, top;
    const ed = state.editor && state.editor.isConnected ? state.editor : null;
    if (ed) {
      const root = ed.closest('.msg-overlay-conversation-bubble, .msg-convo-wrapper') || ed;
      const a = root.getBoundingClientRect();
      const cands = [
        { left: a.left - pw - gap, top: a.bottom - ph },
        { left: a.right + gap, top: a.bottom - ph },
        { left: a.right - pw, top: a.top - ph - gap },
        { left: a.right - pw, top: a.bottom + gap }
      ];
      const fits = (c) => c.left >= 8 && c.left + pw <= vw - 8 && c.top >= 8 && c.top + ph <= vh - 8;
      const hit = cands.find(fits) || cands.find((c) => c.left >= 8 && c.left + pw <= vw - 8) || { left: vw - pw - 16, top: vh - ph - 16 };
      left = hit.left; top = hit.top;
    } else { left = vw - pw - 16; top = vh - ph - 16; }
    p.style.left = clamp(left, 8, Math.max(8, vw - pw - 8)) + 'px';
    p.style.top = clamp(top, 8, Math.max(8, vh - ph - 8)) + 'px';
  }

  function startDrag(e) {
    if (e.button !== 0 || e.target.closest('button')) return;
    const p = state.panel, r = p.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = (ev) => {
      state.userMoved = true;
      p.style.left = clamp(ev.clientX - dx, 0, innerWidth - 80) + 'px';
      p.style.top = clamp(ev.clientY - dy, 0, innerHeight - 40) + 'px';
    };
    const up = () => { removeEventListener('mousemove', move, true); removeEventListener('mouseup', up, true); };
    addEventListener('mousemove', move, true); addEventListener('mouseup', up, true);
    e.preventDefault();
  }

  /* ------------------------------------------------------------------ */
  /* wiring                                                              */
  /* ------------------------------------------------------------------ */
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'openPanel') openPanel({ selection: msg.selection || null });
  });

  document.addEventListener('focusin', (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    const ed = state.editors.has(t) ? t : Array.from(state.editors.keys()).find((x) => x.contains(t));
    if (ed) state.lastEditor = ed;
  }, true);

  addEventListener('scroll', scheduleLayout, true);
  addEventListener('resize', scheduleLayout);
  new MutationObserver(scheduleScan).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => { if (document.visibilityState === 'visible') scan(); }, 2500);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.lmr_settings) loadSettings().then(() => { state.settings.loaded = true; scan(); });
  });

  (async () => {
    await loadSettings();
    state.settings.loaded = true;
    initOpts();
    ensureHost();
    scan();
  })();

  // exposed for automated tests only (isolated world, invisible to the page)
  window.__lmrTest = { classify, collectContext, insertIntoEditor, state, openPanel, scan, runGenerate };
})();
