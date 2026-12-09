/* Styles for the in-page panel (lives inside a Shadow DOM so LinkedIn's CSS can't touch it). */
window.LMR_CSS = `
:host { all: initial; }
* { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Noto Nastaliq Urdu", Helvetica, Arial, sans-serif; }
[hidden] { display: none !important; }
.layer {
  position: fixed; inset: 0; pointer-events: none; z-index: 2147483000;
  --bg: #ffffff; --fg: #1d2226; --mut: #66707a; --bd: #dfe3e8; --card: #f3f6f8; --acc: #0a66c2; --acc2: #7c3aed; --ok: #057642; --warn: #b45309;
}
@media (prefers-color-scheme: dark) {
  .layer { --bg: #1b1f23; --fg: #e9edf1; --mut: #9aa5b1; --bd: #38414a; --card: #262c33; --acc: #70b5f9; --acc2: #b794f6; --ok: #5fd08f; --warn: #fbbf24; }
}

/* floating trigger next to the text box */
.fab {
  position: fixed; pointer-events: auto; display: inline-flex; align-items: center; gap: 4px;
  height: 26px; padding: 0 11px; border: 0; border-radius: 13px; cursor: pointer;
  background: linear-gradient(135deg, #0a66c2, #7c3aed); color: #fff; font-size: 12px; font-weight: 600;
  box-shadow: 0 2px 8px rgba(0,0,0,.28); transition: transform .12s ease, box-shadow .12s ease;
}
.fab:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(0,0,0,.32); }

/* panel */
.panel {
  position: fixed; pointer-events: auto; width: 384px; max-height: calc(100vh - 16px);
  display: flex; flex-direction: column; background: var(--bg); color: var(--fg);
  border: 1px solid var(--bd); border-radius: 14px; overflow: hidden;
  box-shadow: 0 14px 44px rgba(0,0,0,.30); font-size: 13px; line-height: 1.4;
}
.hdr { display: flex; align-items: center; justify-content: space-between; padding: 9px 10px 9px 12px; cursor: grab; user-select: none;
  background: linear-gradient(135deg, rgba(10,102,194,.14), rgba(124,58,237,.14)); border-bottom: 1px solid var(--bd); }
.hdr:active { cursor: grabbing; }
.ttl { display: flex; align-items: center; gap: 7px; }
.ttl b { font-size: 14px; }
.chip { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: var(--acc); color: #fff; font-weight: 600; }
.hbtns button { border: 0; background: transparent; color: var(--fg); font-size: 15px; width: 28px; height: 28px; border-radius: 8px; cursor: pointer; }
.hbtns button:hover { background: var(--card); }
.tabs { display: flex; border-bottom: 1px solid var(--bd); }
.tabs button { flex: 1; padding: 8px; border: 0; background: transparent; color: var(--mut); font-weight: 600; font-size: 12px; cursor: pointer; border-bottom: 2px solid transparent; }
.tabs button.on { color: var(--acc); border-bottom-color: var(--acc); }
.body { padding: 10px 12px 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 9px; }
.ftr { padding: 6px 12px; font-size: 11px; color: var(--mut); border-top: 1px solid var(--bd); text-align: center; }

.banner { padding: 8px 10px; border-radius: 10px; font-size: 12px; background: rgba(180,83,9,.12); color: var(--warn); border: 1px solid rgba(180,83,9,.35); }
.banner.err { background: rgba(200,30,30,.10); color: #c0392b; border-color: rgba(200,30,30,.35); }
.banner button { margin-left: 6px; }

details.ctx { border: 1px solid var(--bd); border-radius: 10px; background: var(--card); }
details.ctx summary { cursor: pointer; padding: 7px 10px; font-weight: 600; font-size: 12px; list-style: none; }
details.ctx summary::-webkit-details-marker { display: none; }
details.ctx .inner { padding: 0 10px 9px; display: flex; flex-direction: column; gap: 6px; }
.mini { font-weight: 400; color: var(--mut); font-size: 11px; margin-left: 4px; }
.analysis { display: flex; flex-wrap: wrap; gap: 5px; }
.tag { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: var(--bg); border: 1px solid var(--bd); color: var(--mut); }
.tag.pos { color: var(--ok); } .tag.neg { color: #c0392b; }

textarea, input[type=text], select {
  width: 100%; border: 1px solid var(--bd); border-radius: 8px; background: var(--bg); color: var(--fg);
  padding: 7px 9px; font-size: 13px; outline: none;
}
textarea { resize: vertical; min-height: 64px; }
textarea:focus, input:focus, select:focus { border-color: var(--acc); box-shadow: 0 0 0 2px rgba(10,102,194,.2); }
.lbl { font-weight: 600; font-size: 12px; display: flex; align-items: center; justify-content: space-between; }
.sugg-txt { font-weight: 500; color: var(--warn); font-size: 11px; cursor: pointer; }

.moods { display: flex; flex-wrap: wrap; gap: 6px; }
.mood { border: 1px solid var(--bd); background: var(--card); color: var(--fg); border-radius: 999px; padding: 4px 9px; font-size: 12px; cursor: pointer; }
.mood:hover { border-color: var(--acc); }
.mood[aria-pressed="true"] { background: var(--acc); border-color: var(--acc); color: #fff; }
.mood.sugg:not([aria-pressed="true"]) { outline: 2px dashed #f59e0b; outline-offset: 1px; }

.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.grid2 label { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: var(--mut); font-weight: 600; }
.toggles { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; }
.toggles label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }

button.primary { border: 0; border-radius: 10px; padding: 10px; font-size: 14px; font-weight: 700; color: #fff; cursor: pointer;
  background: linear-gradient(135deg, #0a66c2, #7c3aed); }
button.primary:disabled { opacity: .6; cursor: progress; }
button.link { border: 0; background: transparent; color: var(--acc); cursor: pointer; font-size: 12px; padding: 0; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }

.card { border: 1px solid var(--bd); border-radius: 12px; background: var(--card); padding: 9px 10px; display: flex; flex-direction: column; gap: 7px; }
.cardtxt { white-space: pre-wrap; outline: none; font-size: 13px; line-height: 1.45; min-height: 20px; border-radius: 6px; padding: 2px; }
.cardtxt:focus { background: var(--bg); box-shadow: 0 0 0 2px rgba(10,102,194,.25); }
.cbar { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
.cbar button { border: 1px solid var(--bd); background: var(--bg); color: var(--fg); border-radius: 8px; padding: 3px 8px; font-size: 12px; cursor: pointer; }
.cbar button.ins { background: var(--acc); border-color: var(--acc); color: #fff; font-weight: 600; }
.cbar button:hover { filter: brightness(1.08); }
.count { margin-left: auto; font-size: 11px; color: var(--mut); }
.count.over { color: #c0392b; font-weight: 700; }
.skel { height: 64px; border-radius: 12px; background: linear-gradient(90deg, var(--card), var(--bd), var(--card)); background-size: 200% 100%; animation: sh 1.1s linear infinite; }
@keyframes sh { to { background-position: -200% 0; } }
.empty { text-align: center; color: var(--mut); padding: 14px 0; font-size: 12px; }
.hist-meta { font-size: 11px; color: var(--mut); }
.toast { position: absolute; left: 50%; bottom: 40px; transform: translateX(-50%); background: #111; color: #fff; padding: 7px 12px; border-radius: 999px; font-size: 12px; box-shadow: 0 4px 14px rgba(0,0,0,.35); pointer-events: none; }
`;
