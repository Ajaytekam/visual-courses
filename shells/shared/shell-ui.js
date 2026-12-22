/* Shared interactive terminal + built-in vi & nano TUI editors + MemFS workspace */
const SHELL_LINKS = [
  { id: "bash", label: "Bash", href: "../bash/" },
  { id: "python", label: "Python", href: "../python/" },
  { id: "docker", label: "Docker", href: "../docker/" },
  { id: "terraform", label: "Terraform", href: "../terraform/" },
  { id: "kubernetes", label: "Kubernetes", href: "../kubernetes/" }
];

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function mountShell(config) {
  const rootEl = document.getElementById("shell-root");
  const savedTheme = localStorage.getItem("vc-theme");
  const initTheme =
    savedTheme || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", initTheme);

  const tabsHtml = SHELL_LINKS.map(
    (s) =>
      `<a class="shell-tab${s.id === config.id ? " active" : ""}" href="${s.href}">${s.label}</a>`
  ).join("");

  const chipsHtml = (config.quickCommands || [])
    .map((c) => `<button class="cmd-chip" type="button" data-cmd="${esc(c)}">${esc(c)}</button>`)
    .join("");

  rootEl.innerHTML = `
    <div class="shell-app">
      <header class="topbar">
        <div class="topbar-left">
          <a class="icon-btn" href="../../" title="Visual Courses Home" aria-label="Return to Visual Courses home">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
          </a>
          <a class="brand" href="../../${config.courseDir}/">
            <span class="brand-mark">${esc(config.badge)}</span>
            <span class="brand-copy">
              <strong>${esc(config.title)}</strong>
              <small>${esc(config.subtitle)}</small>
            </span>
          </a>
          <nav class="shell-tabs" aria-label="Interactive WASM Shells">${tabsHtml}</nav>
        </div>

        <div class="topbar-right">
          <select id="lesson-picker" class="lesson-select" aria-label="Load a course lesson into /workspace">
            <option value="">Load lesson into /workspace…</option>
          </select>
          <span id="wasm-pill" class="status-pill">loading wasm…</span>
          <button id="clear-btn" class="btn" type="button">Clear</button>
          <button id="reset-btn" class="btn" type="button" title="Reset workspace">Reset</button>
          <button id="theme-btn" class="btn" type="button" title="Toggle theme (T)">${initTheme === "dark" ? "Light" : "Dark"}</button>
        </div>
      </header>

      <div class="workspace">
        <aside class="files-pane">
          <div class="pane-head">
            <span>Workspace Files</span>
            <button id="new-file-btn" class="tiny-btn" type="button">+ New (vi)</button>
          </div>
          <div id="files-list" class="files-list"></div>
          <div class="quick-chips">
            <small>Try Commands</small>
            <div class="chip-list">${chipsHtml}</div>
          </div>
        </aside>

        <section class="term-wrap" aria-label="Interactive terminal">
          <div id="term-output" class="term-output" role="log" aria-live="polite">
            <div id="active-prompt" class="term-prompt-bar">
              <span id="prompt-label" class="prompt-label">learner@sandbox:/workspace$</span>
              <input
                id="cmd-input"
                class="cmd-input"
                type="text"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                placeholder="Type a command, Tab to autocomplete, or run: vi / nano / help"
                autofocus
              />
            </div>
          </div>

          <div id="tui-overlay" class="tui-overlay" hidden>
            <div class="tui-header">
              <span id="tui-title">GNU nano 7.2</span>
              <span id="tui-dirty-badge"></span>
            </div>
            <div class="tui-body">
              <div id="vi-gutter" class="vi-gutter" aria-hidden="true"></div>
              <textarea
                id="tui-textarea"
                class="tui-textarea"
                spellcheck="false"
                autocomplete="off"
                autocapitalize="off"
              ></textarea>
            </div>
            <div class="tui-statusbar">
              <div class="tui-status-left">
                <span id="tui-mode-badge" class="tui-mode-badge normal">NORMAL</span>
                <input id="vi-cmd-input" class="vi-cmd-input" type="text" hidden autocomplete="off" spellcheck="false" />
                <span id="tui-status-msg"></span>
              </div>
              <span id="tui-cursor-pos">Ln 1, Col 1</span>
            </div>
            <div id="tui-shortcuts" class="tui-shortcuts"></div>
          </div>
        </section>
      </div>
    </div>
  `;

  const els = {
    lessonPicker: document.getElementById("lesson-picker"),
    wasmPill: document.getElementById("wasm-pill"),
    clearBtn: document.getElementById("clear-btn"),
    resetBtn: document.getElementById("reset-btn"),
    themeBtn: document.getElementById("theme-btn"),
    newFileBtn: document.getElementById("new-file-btn"),
    filesList: document.getElementById("files-list"),
    termOutput: document.getElementById("term-output"),
    activePrompt: document.getElementById("active-prompt"),
    promptLabel: document.getElementById("prompt-label"),
    cmdInput: document.getElementById("cmd-input"),
    tuiOverlay: document.getElementById("tui-overlay"),
    tuiTitle: document.getElementById("tui-title"),
    tuiDirtyBadge: document.getElementById("tui-dirty-badge"),
    viGutter: document.getElementById("vi-gutter"),
    tuiTextarea: document.getElementById("tui-textarea"),
    tuiModeBadge: document.getElementById("tui-mode-badge"),
    viCmdInput: document.getElementById("vi-cmd-input"),
    tuiStatusMsg: document.getElementById("tui-status-msg"),
    tuiCursorPos: document.getElementById("tui-cursor-pos"),
    tuiShortcuts: document.getElementById("tui-shortcuts")
  };

  let cwd = "/workspace";
  let currentFiles = [];
  const cmdHistory = [];
  let histPos = -1;
  let busy = false;

  function appendLog(html) {
    const div = document.createElement("div");
    div.className = "term-entry";
    div.innerHTML = html;
    els.termOutput.insertBefore(div, els.activePrompt);
    els.termOutput.scrollTop = els.termOutput.scrollHeight;
  }

  function clearTerminal() {
    for (const el of Array.from(els.termOutput.querySelectorAll(".term-entry"))) {
      el.remove();
    }
    els.termOutput.scrollTop = 0;
  }

  function printInfo(text) {
    appendLog(`<div class="term-info">${esc(text)}</div>`);
  }

  function renderFiles(files) {
    currentFiles = files || [];
    els.filesList.innerHTML = currentFiles
      .map(
        (f) => `
      <div class="file-item">
        <span class="file-name" title="${esc(f)}" data-cat="${esc(f)}">${esc(f)}</span>
        <span class="file-actions">
          <button class="tiny-btn" type="button" data-edit-mode="vi" data-file="${esc(f)}">vi</button>
          <button class="tiny-btn" type="button" data-edit-mode="nano" data-file="${esc(f)}">nano</button>
        </span>
      </div>`
      )
      .join("");
  }

  function updatePrompt(nextCwd) {
    cwd = nextCwd || cwd;
    els.promptLabel.textContent = `learner@sandbox:${cwd}$`;
  }

  /* Worker setup */
  const worker = new Worker(config.workerUrl, config.workerModule ? { type: "module" } : undefined);
  let reqId = 0;
  const pending = new Map();

  function rpc(type, payload = {}) {
    return new Promise((resolve) => {
      const id = `sh-${++reqId}`;
      pending.set(id, resolve);
      worker.postMessage({ type, reqId: id, ...payload });
    });
  }

  worker.onmessage = (e) => {
    const msg = e.data || {};
    if (msg.type === "status") {
      if (msg.status === "ready") {
        els.wasmPill.textContent = "wasm ready";
        els.wasmPill.className = "status-pill ready";
      } else if (msg.status === "error") {
        els.wasmPill.textContent = "wasm error";
        els.wasmPill.className = "status-pill err";
        printInfo(`WASM init error: ${msg.error}`);
      }
      return;
    }
    if (msg.reqId && pending.has(msg.reqId)) {
      const fn = pending.get(msg.reqId);
      pending.delete(msg.reqId);
      fn(msg);
    }
  };

  /* Built-in vi & nano TUI Editor */
  const ed = {
    open: false,
    mode: "vi", // "vi" | "nano"
    viState: "NORMAL", // "NORMAL" | "INSERT" | "COMMAND"
    path: "",
    original: "",
    killBuffer: "",
    nanoPromptExit: false,
    pendingD: false,
    pendingY: false,
    undoStack: []
  };

  function pushUndo() {
    if (ed.undoStack[ed.undoStack.length - 1] !== els.tuiTextarea.value) {
      ed.undoStack.push(els.tuiTextarea.value);
      if (ed.undoStack.length > 40) ed.undoStack.shift();
    }
  }

  function syncEditorGutter() {
    const lines = els.tuiTextarea.value.split("\n");
    const gutterLines = [];
    for (let i = 1; i <= Math.max(lines.length, 16); i++) {
      gutterLines.push(i <= lines.length ? String(i) : "~");
    }
    els.viGutter.innerHTML = gutterLines.map((n) => `<div>${n}</div>`).join("");
    const dirty = els.tuiTextarea.value !== ed.original;
    els.tuiDirtyBadge.textContent = dirty ? "[Modified]" : "[Saved]";

    const pos = els.tuiTextarea.selectionStart || 0;
    const before = els.tuiTextarea.value.slice(0, pos);
    const ln = before.split("\n").length;
    const col = pos - before.lastIndexOf("\n");
    els.tuiCursorPos.textContent = `Ln ${ln}, Col ${col}`;
  }

  function setViState(next, msg = "") {
    ed.viState = next;
    ed.pendingD = false;
    ed.pendingY = false;
    els.tuiModeBadge.textContent = next === "NORMAL" ? "-- NORMAL --" : next === "INSERT" ? "-- INSERT --" : "COMMAND";
    els.tuiModeBadge.className = `tui-mode-badge ${next === "NORMAL" ? "normal" : next === "INSERT" ? "insert" : "cmd"}`;
    els.viCmdInput.hidden = next !== "COMMAND";
    els.tuiStatusMsg.textContent = msg;

    if (next === "COMMAND") {
      els.viCmdInput.value = ":";
      els.viCmdInput.focus();
      els.viCmdInput.setSelectionRange(1, 1);
    } else {
      els.tuiTextarea.classList.toggle("vi-normal-active", next === "NORMAL");
      els.tuiTextarea.focus();
    }
  }

  function renderEditorShortcuts() {
    if (ed.mode === "nano") {
      els.tuiShortcuts.innerHTML = `
        <button class="tui-keybtn" type="button" data-ed-act="save"><b>^O</b> Write Out</button>
        <button class="tui-keybtn" type="button" data-ed-act="exit"><b>^X</b> Exit</button>
        <button class="tui-keybtn" type="button" data-ed-act="cut"><b>^K</b> Cut Line</button>
        <button class="tui-keybtn" type="button" data-ed-act="uncut"><b>^U</b> Uncut</button>
        <button class="tui-keybtn" type="button" data-ed-act="help"><b>^G</b> Help</button>`;
    } else {
      els.tuiShortcuts.innerHTML = `
        <button class="tui-keybtn" type="button" data-ed-act="vi-ins"><b>i</b> Insert</button>
        <button class="tui-keybtn" type="button" data-ed-act="vi-norm"><b>Esc</b> Normal</button>
        <button class="tui-keybtn" type="button" data-ed-act="save"><b>:w</b> Write</button>
        <button class="tui-keybtn" type="button" data-ed-act="wq"><b>:wq</b> Save &amp; Quit</button>
        <button class="tui-keybtn" type="button" data-ed-act="quit"><b>:q!</b> Discard</button>`;
    }
  }

  async function saveEditorBuffer() {
    const val = els.tuiTextarea.value;
    await rpc("writeFile", { path: ed.path, content: val });
    ed.original = val;
    syncEditorGutter();
    const listRes = await rpc("listFiles");
    if (listRes.files) renderFiles(listRes.files);
    els.tuiStatusMsg.textContent = `"${ed.path}" ${val.split("\n").length}L, ${val.length}B written`;
  }

  function closeEditor(msg = "") {
    ed.open = false;
    ed.nanoPromptExit = false;
    els.tuiOverlay.hidden = true;
    if (msg) printInfo(msg);
    els.cmdInput.focus();
  }

  function openEditor({ mode, path, content }) {
    ed.open = true;
    ed.mode = mode === "nano" ? "nano" : "vi";
    ed.path = path;
    ed.original = content || "";
    ed.undoStack = [ed.original];
    ed.nanoPromptExit = false;
    els.tuiTextarea.value = ed.original;
    els.tuiOverlay.hidden = false;
    els.tuiTitle.textContent = ed.mode === "nano" ? `GNU nano 7.2 · ${path}` : `vi · ${path}`;
    renderEditorShortcuts();
    syncEditorGutter();
    if (ed.mode === "nano") {
      els.tuiModeBadge.textContent = "NANO EDIT";
      els.tuiModeBadge.className = "tui-mode-badge insert";
      els.viCmdInput.hidden = true;
      els.tuiStatusMsg.textContent = `Loaded ${path}`;
      els.tuiTextarea.classList.remove("vi-normal-active");
      els.tuiTextarea.focus();
    } else {
      setViState("NORMAL", `"${path}"`);
    }
  }

  function lineBoundsAtCursor() {
    const val = els.tuiTextarea.value;
    const pos = els.tuiTextarea.selectionStart;
    const lineStart = val.lastIndexOf("\n", Math.max(0, pos - 1)) + 1;
    let lineEnd = val.indexOf("\n", pos);
    if (lineEnd === -1) lineEnd = val.length;
    return { val, pos, lineStart, lineEnd };
  }

  els.tuiTextarea.addEventListener("input", syncEditorGutter);
  els.tuiTextarea.addEventListener("click", syncEditorGutter);
  els.tuiTextarea.addEventListener("keyup", syncEditorGutter);

  els.tuiTextarea.addEventListener("keydown", async (e) => {
    if (!ed.open) return;

    if (ed.mode === "nano") {
      if (ed.nanoPromptExit) {
        e.preventDefault();
        const k = e.key.toLowerCase();
        if (k === "y") {
          await saveEditorBuffer();
          closeEditor(`Saved ${ed.path}`);
        } else if (k === "n") {
          closeEditor(`Closed ${ed.path} without saving.`);
        } else if (k === "c" && e.ctrlKey) {
          ed.nanoPromptExit = false;
          els.tuiStatusMsg.textContent = "Cancelled";
        }
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        await saveEditorBuffer();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "x") {
        e.preventDefault();
        if (els.tuiTextarea.value !== ed.original) {
          ed.nanoPromptExit = true;
          els.tuiStatusMsg.textContent = "Save modified buffer? Press Y (Yes) or N (No)";
        } else {
          closeEditor();
        }
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const { val, lineStart, lineEnd } = lineBoundsAtCursor();
        const cutEnd = lineEnd < val.length ? lineEnd + 1 : lineEnd;
        ed.killBuffer = val.slice(lineStart, cutEnd);
        els.tuiTextarea.value = val.slice(0, lineStart) + val.slice(cutEnd);
        els.tuiTextarea.setSelectionRange(lineStart, lineStart);
        syncEditorGutter();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "u") {
        e.preventDefault();
        if (ed.killBuffer) {
          const { val, pos } = lineBoundsAtCursor();
          els.tuiTextarea.value = val.slice(0, pos) + ed.killBuffer + val.slice(pos);
          els.tuiTextarea.setSelectionRange(pos + ed.killBuffer.length, pos + ed.killBuffer.length);
          syncEditorGutter();
        }
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "g") {
        e.preventDefault();
        els.tuiStatusMsg.textContent = "^O Save · ^X Exit · ^K Cut line · ^U Uncut line";
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const s = els.tuiTextarea.selectionStart;
        const end = els.tuiTextarea.selectionEnd;
        els.tuiTextarea.value = `${els.tuiTextarea.value.slice(0, s)}  ${els.tuiTextarea.value.slice(end)}`;
        els.tuiTextarea.setSelectionRange(s + 2, s + 2);
        syncEditorGutter();
      }
      return;
    }

    /* vi modal key handling */
    if (ed.viState === "INSERT") {
      if (e.key === "Escape") {
        e.preventDefault();
        pushUndo();
        setViState("NORMAL");
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const s = els.tuiTextarea.selectionStart;
        const end = els.tuiTextarea.selectionEnd;
        els.tuiTextarea.value = `${els.tuiTextarea.value.slice(0, s)}  ${els.tuiTextarea.value.slice(end)}`;
        els.tuiTextarea.setSelectionRange(s + 2, s + 2);
        syncEditorGutter();
      }
      return;
    }

    if (ed.viState === "NORMAL") {
      if (e.ctrlKey || e.metaKey) return;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();

      const { val, pos, lineStart, lineEnd } = lineBoundsAtCursor();
      if (ed.pendingD && e.key === "d") {
        pushUndo();
        const cutEnd = lineEnd < val.length ? lineEnd + 1 : lineEnd;
        ed.killBuffer = val.slice(lineStart, cutEnd);
        els.tuiTextarea.value = val.slice(0, lineStart) + val.slice(cutEnd);
        els.tuiTextarea.setSelectionRange(lineStart, lineStart);
        ed.pendingD = false;
        syncEditorGutter();
        return;
      }
      if (ed.pendingY && e.key === "y") {
        const cutEnd = lineEnd < val.length ? lineEnd + 1 : lineEnd;
        ed.killBuffer = val.slice(lineStart, cutEnd);
        ed.pendingY = false;
        els.tuiStatusMsg.textContent = "1 line yanked";
        return;
      }
      ed.pendingD = false;
      ed.pendingY = false;

      if (e.key === "i") {
        setViState("INSERT");
      } else if (e.key === "a") {
        const nextPos = Math.min(val.length, pos + 1);
        els.tuiTextarea.setSelectionRange(nextPos, nextPos);
        setViState("INSERT");
      } else if (e.key === "A") {
        els.tuiTextarea.setSelectionRange(lineEnd, lineEnd);
        setViState("INSERT");
      } else if (e.key === "I") {
        els.tuiTextarea.setSelectionRange(lineStart, lineStart);
        setViState("INSERT");
      } else if (e.key === "o") {
        pushUndo();
        els.tuiTextarea.value = val.slice(0, lineEnd) + "\n" + val.slice(lineEnd);
        els.tuiTextarea.setSelectionRange(lineEnd + 1, lineEnd + 1);
        syncEditorGutter();
        setViState("INSERT");
      } else if (e.key === "O") {
        pushUndo();
        els.tuiTextarea.value = val.slice(0, lineStart) + "\n" + val.slice(lineStart);
        els.tuiTextarea.setSelectionRange(lineStart, lineStart);
        syncEditorGutter();
        setViState("INSERT");
      } else if (e.key === "x") {
        if (pos < lineEnd) {
          pushUndo();
          els.tuiTextarea.value = val.slice(0, pos) + val.slice(pos + 1);
          els.tuiTextarea.setSelectionRange(pos, pos);
          syncEditorGutter();
        }
      } else if (e.key === "d") {
        ed.pendingD = true;
      } else if (e.key === "y") {
        ed.pendingY = true;
      } else if (e.key === "p") {
        if (ed.killBuffer) {
          pushUndo();
          const ins = ed.killBuffer.endsWith("\n") ? ed.killBuffer : ed.killBuffer + "\n";
          const at = lineEnd < val.length ? lineEnd + 1 : val.length;
          const prefix = lineEnd === val.length && !val.endsWith("\n") ? "\n" : "";
          els.tuiTextarea.value = val.slice(0, at) + prefix + ins + val.slice(at);
          els.tuiTextarea.setSelectionRange(at + prefix.length, at + prefix.length);
          syncEditorGutter();
        }
      } else if (e.key === "u") {
        if (ed.undoStack.length > 1) {
          ed.undoStack.pop();
          els.tuiTextarea.value = ed.undoStack[ed.undoStack.length - 1];
          syncEditorGutter();
          els.tuiStatusMsg.textContent = "Undone";
        }
      } else if (e.key === "h") {
        els.tuiTextarea.setSelectionRange(Math.max(0, pos - 1), Math.max(0, pos - 1));
      } else if (e.key === "l") {
        els.tuiTextarea.setSelectionRange(Math.min(val.length, pos + 1), Math.min(val.length, pos + 1));
      } else if (e.key === "0") {
        els.tuiTextarea.setSelectionRange(lineStart, lineStart);
      } else if (e.key === "$") {
        els.tuiTextarea.setSelectionRange(lineEnd, lineEnd);
      } else if (e.key === "g") {
        els.tuiTextarea.setSelectionRange(0, 0);
      } else if (e.key === "G") {
        els.tuiTextarea.setSelectionRange(val.length, val.length);
      } else if (e.key === "j" || e.key === "k") {
        const lines = val.split("\n");
        const ln = val.slice(0, pos).split("\n").length - 1;
        const targetLn = e.key === "j" ? Math.min(lines.length - 1, ln + 1) : Math.max(0, ln - 1);
        let offset = 0;
        for (let i = 0; i < targetLn; i++) offset += lines[i].length + 1;
        els.tuiTextarea.setSelectionRange(offset, offset);
      } else if (e.key === ":") {
        setViState("COMMAND");
      }
      syncEditorGutter();
    }
  });

  els.viCmdInput.addEventListener("keydown", async (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setViState("NORMAL");
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const raw = els.viCmdInput.value.replace(/^:/, "").trim();
      const dirty = els.tuiTextarea.value !== ed.original;
      if (raw === "w") {
        await saveEditorBuffer();
        setViState("NORMAL", `"${ed.path}" written`);
      } else if (raw === "q") {
        if (dirty) {
          setViState("NORMAL", "E37: No write since last change (add ! to override)");
        } else {
          closeEditor();
        }
      } else if (raw === "q!") {
        closeEditor(`Closed ${ed.path} without saving.`);
      } else if (raw === "wq" || raw === "x") {
        await saveEditorBuffer();
        closeEditor(`Saved ${ed.path}`);
      } else {
        setViState("NORMAL", `Not an editor command: ${raw}`);
      }
    }
  });

  els.tuiShortcuts.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-ed-act]");
    if (!btn) return;
    const act = btn.dataset.edAct;
    if (act === "vi-ins") setViState("INSERT");
    else if (act === "vi-norm") setViState("NORMAL");
    else if (act === "save") {
      await saveEditorBuffer();
      if (ed.mode === "vi") setViState("NORMAL", `"${ed.path}" written`);
    } else if (act === "wq") {
      await saveEditorBuffer();
      closeEditor(`Saved ${ed.path}`);
    } else if (act === "quit") {
      closeEditor(`Closed ${ed.path} without saving.`);
    } else if (act === "exit") {
      if (els.tuiTextarea.value !== ed.original) {
        await saveEditorBuffer();
      }
      closeEditor(`Exited nano (${ed.path})`);
    } else if (act === "cut") {
      const { val, lineStart, lineEnd } = lineBoundsAtCursor();
      const cutEnd = lineEnd < val.length ? lineEnd + 1 : lineEnd;
      ed.killBuffer = val.slice(lineStart, cutEnd);
      els.tuiTextarea.value = val.slice(0, lineStart) + val.slice(cutEnd);
      syncEditorGutter();
    } else if (act === "uncut") {
      if (ed.killBuffer) {
        const pos = els.tuiTextarea.selectionStart;
        els.tuiTextarea.value =
          els.tuiTextarea.value.slice(0, pos) + ed.killBuffer + els.tuiTextarea.value.slice(pos);
        syncEditorGutter();
      }
    } else if (act === "help") {
      els.tuiStatusMsg.textContent = "^O Save · ^X Exit · ^K Cut · ^U Paste";
    }
  });

  /* Command Execution Loop */
  async function runCommand(line) {
    if (busy) return;
    const trimmed = line.trim();
    if (trimmed) {
      cmdHistory.unshift(line);
      histPos = -1;
    }
    const promptBefore = els.promptLabel.textContent;
    busy = true;
    els.cmdInput.value = "";
    els.activePrompt.hidden = true;

    const res = await rpc("exec", { line });
    busy = false;
    els.activePrompt.hidden = false;

    if (res.clear) {
      clearTerminal();
    } else {
      let entry = `<div class="term-cmd-line"><span class="term-cmd-prompt">${esc(promptBefore)}</span>${esc(line)}</div>`;
      if (res.stdout) entry += `<div class="term-out">${esc(res.stdout)}</div>`;
      if (res.stderr) entry += `<div class="term-err">${esc(res.stderr)}</div>`;
      appendLog(entry);
    }

    if (res.cwd) updatePrompt(res.cwd);
    if (res.files) renderFiles(res.files);
    if (res.openEditor) openEditor(res.openEditor);
    else if (!ed.open) els.cmdInput.focus();
  }

  els.termOutput.addEventListener("click", () => {
    if (ed.open) return;
    if (window.getSelection()?.toString()) return;
    els.cmdInput.focus();
  });

  els.cmdInput.addEventListener("keydown", async (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      await runCommand(els.cmdInput.value);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (histPos + 1 < cmdHistory.length) {
        histPos++;
        els.cmdInput.value = cmdHistory[histPos];
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (histPos > 0) {
        histPos--;
        els.cmdInput.value = cmdHistory[histPos];
      } else {
        histPos = -1;
        els.cmdInput.value = "";
      }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const val = els.cmdInput.value;
      const parts = val.split(/\s+/);
      const last = parts[parts.length - 1] || "";
      const candidates = [
        ...(config.autocomplete || []),
        ...currentFiles,
        "vi",
        "nano",
        "cat",
        "ls",
        "cd",
        "pwd",
        "mkdir",
        "rm",
        "cp",
        "mv",
        "grep",
        "clear",
        "help"
      ];
      const matches = [...new Set(candidates)].filter((c) => c.startsWith(last));
      if (matches.length === 1) {
        parts[parts.length - 1] = matches[0];
        els.cmdInput.value = parts.join(" ");
      } else if (matches.length > 1) {
        printInfo(matches.join("  "));
      }
    } else if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      clearTerminal();
      els.cmdInput.focus();
    }
  });

  document.addEventListener("click", async (e) => {
    const chip = e.target.closest("[data-cmd]");
    if (chip) {
      await runCommand(chip.dataset.cmd);
      els.cmdInput.focus();
      return;
    }
    const edBtn = e.target.closest("[data-edit-mode]");
    if (edBtn) {
      await runCommand(`${edBtn.dataset.editMode} ${edBtn.dataset.file}`);
      return;
    }
    const catEl = e.target.closest("[data-cat]");
    if (catEl) {
      await runCommand(`cat ${catEl.dataset.cat}`);
      els.cmdInput.focus();
    }
  });

  els.clearBtn.addEventListener("click", () => {
    clearTerminal();
    els.cmdInput.focus();
  });

  els.resetBtn.addEventListener("click", async () => {
    const res = await rpc("seed", { files: {}, reset: true });
    if (res.cwd) updatePrompt(res.cwd);
    if (res.files) renderFiles(res.files);
    printInfo("Workspace reset cleanly.");
    els.cmdInput.focus();
  });

  els.newFileBtn.addEventListener("click", async () => {
    const name = prompt("New filename in /workspace:", config.defaultNewFile || "notes.txt");
    if (name && name.trim()) {
      await runCommand(`vi ${name.trim()}`);
    }
  });

  els.themeBtn.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    localStorage.setItem("vc-theme", next);
    document.documentElement.setAttribute("data-theme", next);
    els.themeBtn.textContent = next === "dark" ? "Light" : "Dark";
  });

  /* Load Course Lessons into Picker */
  const lessonMap = new Map();
  if (Array.isArray(config.lessonModules) && config.lessonModules.length) {
    try {
      const mods = await Promise.all(config.lessonModules.map((u) => import(u)));
      const chapters = mods.flatMap((m) => Object.values(m).flat());
      for (const ch of chapters) {
        const grp = document.createElement("optgroup");
        grp.label = `${ch.n} · ${ch.title}`;
        for (const l of ch.lessons) {
          lessonMap.set(l.id, l);
          const opt = document.createElement("option");
          opt.value = l.id;
          opt.textContent = l.title;
          grp.appendChild(opt);
        }
        els.lessonPicker.appendChild(grp);
      }
    } catch (err) {
      printInfo(`Note: lesson loader skipped (${err.message})`);
    }
  }

  els.lessonPicker.addEventListener("change", async () => {
    const l = lessonMap.get(els.lessonPicker.value);
    if (!l) return;
    const step = l.steps[l.steps.length - 1];
    const files = {};
    if (Array.isArray(step.files)) {
      for (const f of step.files) {
        if (f.name && f.name !== "structure") files[f.name] = f.code || "";
      }
    } else if (step.file || step.code) {
      files[step.file || config.defaultNewFile || "main"] = step.code || "";
    }
    const res = await rpc("seed", { files, reset: false });
    if (res.files) renderFiles(res.files);
    const names = Object.keys(files).join(", ");
    const hint = config.runHint ? config.runHint(Object.keys(files)) : "";
    printInfo(`Loaded lesson "${l.title}" -> [${names}]${hint ? `\nTry: ${hint}` : ""}`);
    els.cmdInput.focus();
  });

  /* Warm up WASM & populate initial workspace */
  printInfo(config.banner);
  const initRes = await rpc("seed", { files: {}, reset: true });
  if (initRes.cwd) updatePrompt(initRes.cwd);
  if (initRes.files) renderFiles(initRes.files);
}
