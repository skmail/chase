// The bridge is a tool on top of the game, so it looks like the system and not like the game. Everything is inside one shadow root:
// the styles of the game do not reach it, and its styles do not reach the game.
export const CSS = `
:host{all:initial;color-scheme:light dark;--bg:light-dark(#fff,#1e1e20);--fg:light-dark(#1b1b1d,#ececee);--dim:light-dark(#66666b,#a0a0a6);
  --line:light-dark(#d9d9dd,#3a3a3f);--accent:light-dark(#2458c5,#8fb0ff);--on-accent:light-dark(#fff,#10131c);font:14px/1.45 system-ui,sans-serif;color:var(--fg)}
[hidden]{display:none!important}
button,select,textarea{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:5px 10px}
button{cursor:pointer}
button.main,button[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.panel,.note,.set{background:var(--bg);border:1px solid var(--line);border-radius:10px;box-shadow:0 6px 24px rgb(0 0 0/.25)}
.panel{position:fixed;z-index:10002;left:50%;bottom:20px;transform:translateX(-50%);box-sizing:border-box;width:min(560px,calc(100vw - 32px));padding:12px;display:grid;gap:10px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.row select{flex:1;min-width:0}
textarea{box-sizing:border-box;width:100%;resize:vertical}
.debug{height:150px;font:12px/1.4 ui-monospace,monospace;white-space:pre}
.shot{height:56px;border-radius:6px;border:1px solid var(--line)}
.dim{color:var(--dim)}
.grow{flex:1}
.notes{position:fixed;z-index:10003;top:16px;right:16px;width:min(320px,calc(100vw - 32px));display:grid;gap:8px}
.note{padding:10px 12px;display:grid;gap:6px;overflow-wrap:anywhere}
.sets{position:fixed;z-index:10001;top:16px;left:50%;transform:translateX(-50%);display:grid;gap:6px}
.set{display:flex;gap:6px;align-items:center;padding:6px 8px}
`;

export const PANEL = `
<div class="row"><select class="session" aria-label="Agent session"></select><select class="skill" aria-label="Skill"></select><button class="close" aria-label="Close">Close</button></div>
<div class="row" hidden data-new><span class="dim grow">No agent session is open.</span><button data-agent="claude">Claude</button><button data-agent="antigravity">Antigravity</button><button data-agent="codex">Codex</button></div>
<textarea class="message" rows="2" placeholder="Message to the agent"></textarea>
<div class="row"><img class="shot" alt="Screenshot of the game" hidden><label><input type="checkbox" class="with-shot" checked> Screenshot</label><label><input type="checkbox" class="with-debug" checked> Debug info</label><label><input type="checkbox" class="visual" checked> Agent may take screenshots</label></div>
<details><summary class="dim">Debug info</summary><textarea class="debug" spellcheck="false" aria-label="Debug info"></textarea></details>
<div class="row"><span class="status dim grow">Enter sends. Shift+Enter makes a new line. Esc closes.</span><button class="main send">Send</button></div>`;
