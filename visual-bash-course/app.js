import { chaptersPart1 } from "./lessons-part1.js";
import { chaptersPart2 } from "./lessons-part2.js";
import { chaptersProd } from "./lessons-prod.js";
import { chaptersPosix } from "./lessons-posix.js";
import { chaptersProjects } from "./lessons-projects.js";
import { esc, highlightBashLine, renderCode, renderOutput, renderRuntime } from "./renderer.js";

const CHAPTERS = [
  ...chaptersPart1,
  ...chaptersPart2,
  ...chaptersProd,
  ...chaptersPosix,
  ...chaptersProjects
];
const LESSONS = CHAPTERS.flatMap((ch) =>
  ch.lessons.map((lesson) => ({ ...lesson, chapter: ch }))
);

const TAG_CLASS = {
  CONCEPT: "tag-concept",
  CODE: "tag-code",
  "WATCH OUT": "tag-watch",
  PATTERN: "tag-pattern",
  RUNTIME: "tag-runtime",
  OUTPUT: "tag-output"
};

const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(`vbash:${key}`);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, val) {
    try {
      localStorage.setItem(`vbash:${key}`, JSON.stringify(val));
    } catch {}
  }
};

const state = {
  lesson: LESSONS[0],
  stepIdx: 0,
  done: new Set(store.get("done", [])),
  recent: store.get("recent", []),
  openChapters: new Set(["01", "15", "16"]),
  drawerOpen: store.get("drawer", true),
  playTimer: null,
  quizOpen: false,
  quizChoice: null,
  paletteIdx: 0,
  paletteMatches: LESSONS,
  editMode: false,
  customCode: null,
  activeFileIdx: 0,
  wasmStatus: "idle",
  wasmLoadedBytes: 0,
  wasmTotalBytes: 0,
  isRunning: false,
  activeReqId: null,
  lastRunResult: null,
  pgOpen: false,
  lab: {
    quoteMode: "quoted",
    quoteDirty: false,
    arrayQuoted: true,
    arrayDirty: false,
    pipeMode: "redirect",
    pipeDirty: false,
    pipefailOn: true,
    strictDirty: false
  }
};

const $ = (id) => document.getElementById(id);

const els = {
  shell: $("app"),
  sidebar: $("sidebar"),
  backdrop: $("sidebar-backdrop"),
  chapterNav: $("chapter-nav"),
  progressLabel: $("progress-label"),
  sidebarProgressFill: $("sidebar-progress-fill"),
  sidebarProgressText: $("sidebar-progress-text"),
  lessonChapter: $("lesson-chapter"),
  stepTag: $("step-tag"),
  stepCounter: $("step-counter"),
  lessonTitle: $("lesson-title"),
  lessonSubtitle: $("lesson-subtitle"),
  completeToggle: $("complete-toggle"),
  completeLabel: $("complete-label"),
  quizToggle: $("quiz-toggle"),
  quizPanel: $("quiz-panel"),
  stepTitle: $("step-title"),
  stepBody: $("step-body"),
  calloutBox: $("callout-box"),
  interactiveBar: $("interactive-bar"),
  codeFilename: $("code-filename"),
  fileTabs: $("file-tabs"),
  fileDesc: $("file-desc"),
  codeView: $("code-view"),
  codeEditorWrap: $("code-editor-wrap"),
  codeGutter: $("code-gutter"),
  codeHighlight: $("code-highlight"),
  codeEditor: $("code-editor"),
  editToggle: $("edit-toggle"),
  resetCode: $("reset-code"),
  stopCode: $("stop-code"),
  runCode: $("run-code"),
  wasmStatus: $("wasm-status"),
  editBadge: $("edit-badge"),
  runtimePanelTitle: $("runtime-panel-title"),
  runtimeBadge: $("runtime-badge"),
  runtimeView: $("runtime-view"),
  outputStatus: $("output-status"),
  outputView: $("output-view"),
  prevBtn: $("prev-btn"),
  nextBtn: $("next-btn"),
  nextLabel: $("next-label"),
  playBtn: $("play-btn"),
  playIcon: $("play-icon"),
  playLabel: $("play-label"),
  speedSelect: $("speed-select"),
  stepDots: $("step-dots"),
  themeIcon: $("theme-icon"),
  paletteBackdrop: $("palette-backdrop"),
  paletteInput: $("palette-input"),
  paletteList: $("palette-list"),
  pgBackdrop: $("playground-backdrop"),
  pgTitle: $("pg-title"),
  pgFilename: $("pg-filename"),
  pgModified: $("pg-modified"),
  pgReset: $("pg-reset"),
  pgCopy: $("pg-copy"),
  pgStop: $("pg-stop"),
  pgRun: $("pg-run"),
  pgClose: $("pg-close"),
  pgGutter: $("pg-gutter"),
  pgHighlight: $("pg-highlight"),
  pgEditor: $("pg-editor"),
  pgStatus: $("pg-status"),
  pgOutStatus: $("pg-out-status"),
  pgOutputView: $("pg-output-view"),
  toast: $("toast")
};

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 1900);
}

/* Theme */
function initialTheme() {
  const saved = store.get("theme", null);
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === "dark";
  els.themeIcon.innerHTML = isDark
    ? `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`
    : `<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>`;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", isDark ? "#141311" : "#f3f0e9");
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  store.set("theme", next);
  applyTheme(next);
}

/* Drawer */
const isMobile = () => window.matchMedia("(max-width: 880px)").matches;

function syncDrawer() {
  if (isMobile()) {
    els.shell.classList.remove("drawer-closed");
    const open = els.shell.classList.contains("mobile-drawer-open");
    els.backdrop.hidden = !open;
    $("drawer-toggle").setAttribute("aria-expanded", String(open));
  } else {
    els.shell.classList.remove("mobile-drawer-open");
    els.backdrop.hidden = true;
    els.shell.classList.toggle("drawer-closed", !state.drawerOpen);
    $("drawer-toggle").setAttribute("aria-expanded", String(state.drawerOpen));
  }
}

function toggleDrawer() {
  if (isMobile()) {
    els.shell.classList.toggle("mobile-drawer-open");
    syncDrawer();
  } else {
    state.drawerOpen = !state.drawerOpen;
    store.set("drawer", state.drawerOpen);
    syncDrawer();
  }
}

/* Progress & Sidebar */
function updateProgressUI() {
  const doneCount = state.done.size;
  const total = LESSONS.length;
  const pct = Math.round((doneCount / total) * 100);
  els.progressLabel.textContent = `${doneCount} / ${total}`;
  els.sidebarProgressFill.style.width = `${pct}%`;
  els.sidebarProgressText.textContent = `${doneCount} of ${total} lessons done`;
  const isLessonDone = state.done.has(state.lesson.id);
  els.completeToggle.classList.toggle("done", isLessonDone);
  els.completeToggle.setAttribute("aria-pressed", String(isLessonDone));
  els.completeLabel.textContent = isLessonDone ? "Completed" : "Mark done";
}

function renderSidebar() {
  const folderClosed = `<svg class="ico-closed" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>`;
  const folderOpen = `<svg class="ico-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg>`;
  const chevron = `<svg class="chapter-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;

  els.chapterNav.innerHTML = CHAPTERS.map((ch) => {
    const chDone = ch.lessons.filter((l) => state.done.has(l.id)).length;
    const isOpen = state.openChapters.has(ch.n);
    const links = ch.lessons
      .map((l) => {
        const cls = ["lesson-link"];
        if (l.id === state.lesson.id) cls.push("active");
        if (state.done.has(l.id)) cls.push("done");
        return `
          <a class="${cls.join(" ")}" href="#/${esc(l.id)}/1" data-lesson="${esc(l.id)}">
            <span class="lesson-status" aria-hidden="true">${state.done.has(l.id) ? "✓" : ""}</span>
            <span>${esc(l.title)}</span>
          </a>`;
      })
      .join("");
    return `
      <div class="chapter${isOpen ? " is-open" : ""}" data-chap-wrap="${esc(ch.n)}">
        <button class="chapter-btn" type="button" data-chap="${esc(ch.n)}" aria-expanded="${isOpen}">
          <span class="chapter-btn-left">
            <span class="chapter-folder">${folderClosed}${folderOpen}</span>
            <span class="chapter-num">${esc(ch.n)}</span>
            <span class="chapter-name">${esc(ch.title)}</span>
          </span>
          <span class="chapter-btn-right">
            <span class="chapter-meta">${chDone}/${ch.lessons.length}</span>
            ${chevron}
          </span>
        </button>
        <div class="lesson-list-wrap" aria-hidden="${!isOpen}"${isOpen ? "" : " inert"}>
          <div class="lesson-list">${links}</div>
        </div>
      </div>`;
  }).join("");
}

/* Interactive Mini-Labs */
function renderInteractiveLab() {
  const lab = state.lesson.lab;
  if (!lab) {
    els.interactiveBar.hidden = true;
    els.interactiveBar.innerHTML = "";
    return;
  }
  els.interactiveBar.hidden = false;

  if (lab.kind === "quote") {
    els.interactiveBar.innerHTML = `
      <span class="lab-label">Live Lab</span>
      <span>Expansion style:</span>
      <button class="lab-btn${state.lab.quoteMode === "quoted" ? " active" : ""}" type="button" data-lab="quote-mode" data-val="quoted">"$file" (safe)</button>
      <button class="lab-btn${state.lab.quoteMode === "unquoted" ? " active" : ""}" type="button" data-lab="quote-mode" data-val="unquoted">$file (unquoted)</button>`;
  } else if (lab.kind === "array") {
    els.interactiveBar.innerHTML = `
      <span class="lab-label">Live Lab</span>
      <span>Array expansion:</span>
      <button class="lab-btn${state.lab.arrayQuoted ? " active" : ""}" type="button" data-lab="arr-mode" data-val="quoted">"\${services[@]}"</button>
      <button class="lab-btn${!state.lab.arrayQuoted ? " active" : ""}" type="button" data-lab="arr-mode" data-val="star">"\${services[*]}"</button>`;
  } else if (lab.kind === "pipe") {
    els.interactiveBar.innerHTML = `
      <span class="lab-label">Live Lab</span>
      <span>Loop input source:</span>
      <button class="lab-btn${state.lab.pipeMode === "redirect" ? " active" : ""}" type="button" data-lab="pipe-mode" data-val="redirect">while read &lt; file</button>
      <button class="lab-btn${state.lab.pipeMode === "pipe" ? " active" : ""}" type="button" data-lab="pipe-mode" data-val="pipe">cmd | while read</button>`;
  } else if (lab.kind === "strict") {
    els.interactiveBar.innerHTML = `
      <span class="lab-label">Live Lab</span>
      <span>Pipeline option:</span>
      <button class="lab-btn${state.lab.pipefailOn ? " active" : ""}" type="button" data-lab="strict-mode" data-val="on">set -o pipefail ON</button>
      <button class="lab-btn${!state.lab.pipefailOn ? " active" : ""}" type="button" data-lab="strict-mode" data-val="off">pipefail OFF</button>`;
  }
}

function applyLabOverride() {
  const lab = state.lesson.lab;
  if (!lab) return;

  if (lab.kind === "quote" && state.lab.quoteDirty) {
    const quoted = state.lab.quoteMode === "quoted";
    renderRuntime(els.runtimeView, [
      {
        type: "mem",
        title: "Arguments Passed to Command",
        tone: quoted ? "ok" : "err",
        items: quoted
          ? [{ name: "argv[1]", type: "1 arg", value: "\"report final.txt\" ✓", state: "ok" }]
          : [
              { name: "argv[1]", type: "split on IFS", value: "\"report\"", state: "err" },
              { name: "argv[2]", type: "split on IFS", value: "\"final.txt\"", state: "err" }
            ]
      }
    ]);
    renderOutput(els.outputView, els.outputStatus, {
      status: { text: quoted ? "exit 0" : "exit 2", tone: quoted ? "ok" : "err" },
      stdout: quoted ? "argc=1 [report final.txt]\n" : "",
      stderr: quoted ? "" : "ls: cannot access 'report': No such file or directory\nls: cannot access 'final.txt': No such file or directory\n"
    });
  }

  if (lab.kind === "array" && state.lab.arrayDirty) {
    const q = state.lab.arrayQuoted;
    renderRuntime(els.runtimeView, [
      {
        type: "slice",
        title: "Expanded Tokens",
        tone: q ? "ok" : "warn",
        headers: [{ name: "services", kind: q ? "\"${arr[@]}\"" : "\"${arr[*]}\"", ptr: "[0]", len: q ? "4 words" : "1 joined", cap: q ? "@" : "*" }],
        arrayLabel: q ? "4 preserved items" : "single IFS-joined string",
        cells: q
          ? [
              { idx: 0, val: "\"auth api\"", state: "ok" },
              { idx: 1, val: "\"billing\"" },
              { idx: 2, val: "\"search worker\"", state: "ok" },
              { idx: 3, val: "\"metrics\"", state: "new" }
            ]
          : [{ idx: 0, val: "\"auth api billing search worker metrics\"", state: "changed" }]
      }
    ]);
  }

  if (lab.kind === "pipe" && state.lab.pipeDirty) {
    const redirect = state.lab.pipeMode === "redirect";
    renderRuntime(els.runtimeView, [
      {
        type: "lanes",
        title: "Variable Mutation Visibility",
        lanes: redirect
          ? [{ name: "main shell", blocks: [{ label: "while read < file", tone: "b" }, { label: "count=4 persisted ✓", tone: "ok" }] }]
          : [
              { name: "main shell", blocks: [{ label: "count=0 (unchanged)", tone: "err" }] },
              { name: "pipe subshell", blocks: [{ label: "copy count=4 → exits", tone: "warn" }] }
            ]
      }
    ]);
    renderOutput(els.outputView, els.outputStatus, {
      status: { text: redirect ? "count=4" : "count=0", tone: redirect ? "ok" : "wait" },
      stdout: redirect ? "after redirect: count=4\n" : "after pipe: count=0 (lost in subshell!)\n"
    });
  }

  if (lab.kind === "strict" && state.lab.strictDirty) {
    const on = state.lab.pipefailOn;
    renderRuntime(els.runtimeView, [
      {
        type: "flow",
        title: "grep missing file | wc -l",
        tone: on ? "err" : "warn",
        nodes: [
          { label: "grep (exit 2)", state: "err" },
          { label: "wc -l (exit 0)", state: "done" },
          { label: on ? "pipeline exit 2 ✓" : "pipeline exit 0 (masked!)", state: on ? "err" : "active" }
        ]
      }
    ]);
  }
}

/* Browser Bash WASM Worker Runner */
let wasmWorker = null;
let reqSeq = 0;
let runTimeout = null;

function ensureWorker() {
  if (wasmWorker) return wasmWorker;
  wasmWorker = new Worker("./wasm/worker.js");
  wasmWorker.onmessage = (event) => {
    const msg = event.data || {};
    if (msg.type === "status") {
      state.wasmStatus = msg.status;
      if (msg.status === "loading") {
        els.wasmStatus.textContent = "Loading Bash WASM interpreter…";
      } else if (msg.status === "ready") {
        els.wasmStatus.textContent = "Bash WASM ready (cached) · ⌘Enter to run";
      } else if (msg.status === "error") {
        els.wasmStatus.textContent = `WASM error: ${msg.error}`;
      }
      if (state.isRunning && msg.status === "loading") renderWasmLoading();
    } else if (msg.type === "progress") {
      state.wasmLoadedBytes = msg.loaded || 0;
      state.wasmTotalBytes = msg.total || 0;
      if (state.isRunning && state.wasmStatus === "loading") renderWasmLoading();
    } else if (msg.type === "result") {
      if (msg.reqId !== state.activeReqId) return;
      clearTimeout(runTimeout);
      runTimeout = null;
      state.isRunning = false;
      state.activeReqId = null;
      state.lastRunResult = msg;
      syncEditorButtons();
      renderWasmResult(msg);
    }
  };
  wasmWorker.onerror = (err) => {
    clearTimeout(runTimeout);
    runTimeout = null;
    state.isRunning = false;
    state.activeReqId = null;
    state.wasmStatus = "error";
    els.wasmStatus.textContent = `Worker error: ${err.message || "failed to load"}`;
    syncEditorButtons();
    const out = activeOutEls();
    renderOutput(out.view, out.status, {
      status: { text: "worker error", tone: "err" },
      stderr: err.message || "Web Worker failed to load ./wasm/worker.js. Serve via HTTP (not file://)."
    });
  };
  return wasmWorker;
}

function activeOutEls() {
  return state.pgOpen
    ? { view: els.pgOutputView, status: els.pgOutStatus }
    : { view: els.outputView, status: els.outputStatus };
}

function renderWasmLoading() {
  const out = activeOutEls();
  const mb = (n) => (n / (1024 * 1024)).toFixed(1);
  const pct = state.wasmTotalBytes > 0 ? Math.min(100, Math.round((state.wasmLoadedBytes / state.wasmTotalBytes) * 100)) : 0;
  const label = state.wasmTotalBytes > 0
    ? `Downloading Bash WASM (${mb(state.wasmLoadedBytes)} / ${mb(state.wasmTotalBytes)} MB · ${pct}%)…`
    : state.wasmLoadedBytes > 0
      ? `Downloading Bash WASM (${mb(state.wasmLoadedBytes)} MB)…`
      : "Starting Bash WASM interpreter…";
  out.status.textContent = "loading wasm";
  out.status.className = "status-pill status-wait";
  out.view.innerHTML = `
    <div class="term-box is-empty">
      <span class="term-prompt">$ bash script.sh (browser WASM)</span>${esc(label)}
      <div class="wasm-progress"><div style="width:${pct || 18}%"></div></div>
    </div>
    <div class="out-card"><strong>First-run download</strong>mvdan/sh Bash + MemFS compiles to ~2 MB gzipped WASM. After downloading once, scripts execute offline in milliseconds.</div>`;
}

function renderWasmResult(msg) {
  const out = activeOutEls();
  const ok = msg.exitCode === 0;
  const badge = `${ok ? "exit 0" : `exit ${msg.exitCode}`} · ${msg.durationMs}ms`;
  out.status.textContent = badge;
  out.status.className = `status-pill ${ok ? "status-ok" : "status-err"}`;
  if (state.pgOpen) {
    els.pgStatus.textContent = badge;
    els.pgStatus.className = `status-pill ${ok ? "status-ok" : "status-err"}`;
  }

  let html = "";
  if (msg.stdout) {
    html += `<div class="term-box"><span class="term-prompt">$ bash script.sh (browser WASM)</span>${esc(msg.stdout)}</div>`;
  }
  if (msg.stderr) {
    html += `<div class="term-box is-err"><span class="term-prompt">${msg.stdout ? "stderr" : "$ bash script.sh (browser WASM)"}</span>${esc(msg.stderr)}</div>`;
  }
  if (!msg.stdout && !msg.stderr) {
    html += `<div class="term-box is-empty"><span class="term-prompt">$ bash script.sh (browser WASM)</span>(script exited with no output)</div>`;
  }

  const varEntries = Object.entries(msg.vars || {});
  const varSummary = varEntries.length
    ? ` Variables: ${varEntries.slice(0, 4).map(([k, v]) => `${k}=${v}`).join(", ")}${varEntries.length > 4 ? "…" : ""}.`
    : "";
  html += `<div class="out-card"><strong>Live Bash WASM execution</strong>Ran inside an isolated virtual <code>/workspace</code> MemFS.${esc(varSummary)}</div>`;
  out.view.innerHTML = html;
}

function stopRunningCode(reason) {
  if (!state.isRunning) return;
  clearTimeout(runTimeout);
  runTimeout = null;
  if (wasmWorker) {
    wasmWorker.terminate();
    wasmWorker = null;
  }
  state.wasmStatus = "idle";
  state.isRunning = false;
  state.activeReqId = null;
  els.wasmStatus.textContent = "Worker stopped · click Run to restart";
  syncEditorButtons();
  const out = activeOutEls();
  renderOutput(out.view, out.status, {
    status: { text: reason ? "timeout" : "stopped", tone: "err" },
    stderr: reason || "Execution stopped by user."
  });
}

function collectStepSeedFiles() {
  const step = state.lesson.steps[state.stepIdx];
  const files = {};
  if (Array.isArray(step.files)) {
    for (const f of step.files) {
      if (f.name && f.name !== "structure") {
        files[f.name] = f.code || "";
      }
    }
  }
  return files;
}

function runCurrentCode() {
  if (state.isRunning) return;
  stopPlay();
  const code = state.customCode !== null ? state.customCode : currentLessonCode();
  const files = collectStepSeedFiles();
  const activeFile = currentLessonFile();
  if (activeFile.name && activeFile.name !== "structure") {
    files[activeFile.name] = code;
  }

  const reqId = `run-${++reqSeq}`;
  state.isRunning = true;
  state.activeReqId = reqId;
  state.lastRunResult = null;
  syncEditorButtons();

  const out = activeOutEls();
  if (state.wasmStatus !== "ready") {
    renderWasmLoading();
  } else {
    out.status.textContent = "running…";
    out.status.className = "status-pill status-wait";
    out.view.innerHTML = `<div class="term-box is-empty"><span class="term-prompt">$ bash script.sh (browser WASM)</span>Running…</div>`;
  }
  if (state.pgOpen) {
    els.pgStatus.textContent = "running";
    els.pgStatus.className = "status-pill status-wait";
  }

  const worker = ensureWorker();
  worker.postMessage({ type: "run", reqId, code, files });

  const timeoutMs = state.wasmStatus === "ready" ? 6000 : 30000;
  runTimeout = setTimeout(() => {
    if (state.isRunning && state.activeReqId === reqId) {
      stopRunningCode(`Execution timed out after ${timeoutMs / 1000}s.`);
    }
  }, timeoutMs);
}

/* Editable Code & Multi-File Helpers */
function currentStepFiles() {
  const step = state.lesson.steps[state.stepIdx];
  return Array.isArray(step.files) && step.files.length > 0 ? step.files : null;
}

function currentLessonFile() {
  const step = state.lesson.steps[state.stepIdx];
  const files = currentStepFiles();
  if (files) return files[Math.min(state.activeFileIdx, files.length - 1)];
  return {
    name: step.file || "script.sh",
    code: step.code || "",
    activeLines: step.activeLines,
    errLines: step.errLines,
    okLines: step.okLines
  };
}

function currentLessonCode() {
  return currentLessonFile().code || "";
}

function renderFileTabs() {
  const files = currentStepFiles();
  if (!files) {
    els.fileTabs.hidden = true;
    els.fileTabs.innerHTML = "";
    els.fileDesc.hidden = true;
    els.fileDesc.innerHTML = "";
    return;
  }
  els.fileTabs.hidden = false;
  els.fileTabs.innerHTML = files
    .map((f, idx) => {
      const selected = idx === state.activeFileIdx;
      const shortName = f.name.split("/").slice(-2).join("/");
      return `<button class="file-tab" type="button" role="tab" aria-selected="${selected}" data-file-idx="${idx}" title="${esc(f.name)}">${esc(shortName)}</button>`;
    })
    .join("");
  const current = files[Math.min(state.activeFileIdx, files.length - 1)];
  if (current && current.desc) {
    els.fileDesc.hidden = false;
    const roleTag = current.role ? `<span class="file-role">${esc(current.role)}</span>` : "";
    els.fileDesc.innerHTML = `${roleTag}<span>${esc(current.desc)}</span>`;
  } else {
    els.fileDesc.hidden = true;
    els.fileDesc.innerHTML = "";
  }
}

function syncHighlightSurface(textarea, gutter, highlight, minHeight) {
  const lines = textarea.value.split("\n");
  gutter.innerHTML = lines.map((_, i) => `<div>${i + 1}</div>`).join("");
  highlight.innerHTML = lines.map((l) => highlightBashLine(l) || " ").join("\n") + "\n";
  textarea.style.height = "auto";
  textarea.style.height = `${Math.max(highlight.scrollHeight, minHeight)}px`;
}

function syncEditorHighlight() {
  syncHighlightSurface(els.codeEditor, els.codeGutter, els.codeHighlight, 290);
}

function syncPlaygroundHighlight() {
  syncHighlightSurface(els.pgEditor, els.pgGutter, els.pgHighlight, 320);
}

function syncEditorButtons() {
  const modified = state.customCode !== null && state.customCode !== currentLessonCode();
  els.editToggle.setAttribute("aria-pressed", String(state.editMode));
  els.editToggle.textContent = state.editMode ? "View" : "Edit";
  els.resetCode.hidden = !modified;
  els.editBadge.hidden = !modified;
  els.stopCode.hidden = !state.isRunning;
  els.runCode.disabled = state.isRunning;
  els.runCode.textContent = state.isRunning ? "Running…" : "▶ Run";

  els.pgModified.hidden = !modified;
  els.pgReset.hidden = !modified;
  els.pgStop.hidden = !state.isRunning;
  els.pgRun.disabled = state.isRunning;
  els.pgRun.textContent = state.isRunning ? "Running…" : "▶ Run";

  els.codeView.hidden = state.editMode;
  els.codeEditorWrap.hidden = !state.editMode;
}

function openPlayground() {
  stopPlay();
  state.pgOpen = true;
  els.pgBackdrop.hidden = false;
  const activeFile = currentLessonFile();
  els.pgTitle.textContent = state.lesson.title;
  els.pgFilename.textContent = activeFile.name;
  els.pgEditor.value = state.customCode !== null ? state.customCode : currentLessonCode();
  syncPlaygroundHighlight();
  syncEditorButtons();
  if (state.lastRunResult) renderWasmResult(state.lastRunResult);
  else renderOutput(els.pgOutputView, els.pgOutStatus, state.lesson.steps[state.stepIdx]);
  els.pgEditor.focus();
}

function closePlayground() {
  if (!state.pgOpen) return;
  state.pgOpen = false;
  els.pgBackdrop.hidden = true;
  if (state.editMode) {
    els.codeEditor.value = state.customCode !== null ? state.customCode : currentLessonCode();
    syncEditorHighlight();
  }
  syncEditorButtons();
  if (state.lastRunResult) renderWasmResult(state.lastRunResult);
  else renderOutput(els.outputView, els.outputStatus, state.lesson.steps[state.stepIdx]);
}

function setEditMode(enabled) {
  state.editMode = enabled;
  if (enabled) {
    els.codeEditor.value = state.customCode !== null ? state.customCode : currentLessonCode();
    syncEditorHighlight();
  }
  syncEditorButtons();
  if (enabled) els.codeEditor.focus();
}

/* Quiz */
function renderQuiz() {
  const q = state.lesson.quiz;
  if (!state.quizOpen || !q) {
    els.quizPanel.hidden = true;
    els.quizToggle.setAttribute("aria-expanded", "false");
    return;
  }
  els.quizPanel.hidden = false;
  els.quizToggle.setAttribute("aria-expanded", "true");
  const answered = state.quizChoice !== null;
  const opts = q.options
    .map((opt, idx) => {
      const cls = ["quiz-opt"];
      if (answered) {
        if (idx === q.answer) cls.push("is-right");
        else if (idx === state.quizChoice) cls.push("is-wrong");
      }
      return `<button class="${cls.join(" ")}" type="button" data-quiz-opt="${idx}"${answered ? " disabled" : ""}>${esc(opt)}</button>`;
    })
    .join("");
  const explain = answered
    ? `<p class="quiz-explain"><strong>${state.quizChoice === q.answer ? "Spot on!" : "Not quite —"}</strong> ${esc(q.explain)}</p>`
    : "";
  els.quizPanel.innerHTML = `<p class="quiz-q">${esc(q.q)}</p><div class="quiz-options">${opts}</div>${explain}`;
}

/* Main Step Render */
function renderStep() {
  const lesson = state.lesson;
  const step = lesson.steps[state.stepIdx];

  document.title = `${lesson.title} · Learn Bash`;
  els.lessonChapter.textContent = `${lesson.chapter.n} · ${lesson.chapter.title}`;
  els.lessonTitle.textContent = lesson.title;
  els.lessonSubtitle.textContent = lesson.subtitle;

  els.stepTag.textContent = step.tag;
  els.stepTag.className = `tag-pill ${TAG_CLASS[step.tag] || "tag-concept"}`;
  els.stepCounter.textContent = `Step ${state.stepIdx + 1} of ${lesson.steps.length}`;
  els.stepTitle.textContent = step.title;
  els.stepBody.innerHTML = step.body;

  if (step.callout) {
    els.calloutBox.hidden = false;
    els.calloutBox.className = `callout-box tone-${step.callout.tone || "tip"}`;
    els.calloutBox.innerHTML = `<strong>${esc(step.callout.title)}</strong>${esc(step.callout.text)}`;
  } else {
    els.calloutBox.hidden = true;
  }

  const activeFile = currentLessonFile();
  els.codeFilename.textContent = activeFile.name;
  els.runtimePanelTitle.textContent = step.runtimeTitle || "Shell & Streams";
  els.runtimeBadge.textContent = step.runtimeBadge || "scope";

  renderFileTabs();
  renderCode(els.codeView, activeFile);
  if (state.editMode) {
    els.codeEditor.value = state.customCode !== null ? state.customCode : (activeFile.code || "");
    syncEditorHighlight();
  }
  syncEditorButtons();
  renderRuntime(els.runtimeView, step.viz);
  if (state.lastRunResult) renderWasmResult(state.lastRunResult);
  else renderOutput(els.outputView, els.outputStatus, step);
  renderInteractiveLab();
  applyLabOverride();
  renderQuiz();

  if (state.stepIdx === lesson.steps.length - 1 && !state.done.has(lesson.id)) {
    state.done.add(lesson.id);
    store.set("done", [...state.done]);
  }

  els.stepDots.innerHTML = lesson.steps
    .map((s, i) => {
      const cls = ["step-dot"];
      if (i < state.stepIdx) cls.push("is-past");
      if (i === state.stepIdx) cls.push("is-active");
      return `<button class="${cls.join(" ")}" type="button" role="tab" aria-selected="${i === state.stepIdx}" aria-label="Step ${i + 1}: ${esc(s.title)}" title="${esc(s.title)}" data-step="${i}"></button>`;
    })
    .join("");

  const lessonIdx = LESSONS.findIndex((l) => l.id === lesson.id);
  const hasPrev = state.stepIdx > 0 || lessonIdx > 0;
  const isLastStep = state.stepIdx === lesson.steps.length - 1;
  const nextLesson = LESSONS[lessonIdx + 1];

  els.prevBtn.disabled = !hasPrev;
  els.nextBtn.disabled = isLastStep && !nextLesson;
  els.nextLabel.textContent = isLastStep && nextLesson ? `Next: ${nextLesson.title.split(" ")[0]}` : isLastStep ? "Done" : "Next";

  updateProgressUI();
  renderSidebar();
}

function replayAnimation() {
  const step = state.lesson.steps[state.stepIdx];
  els.runtimeView.innerHTML = "";
  requestAnimationFrame(() => {
    renderRuntime(els.runtimeView, step.viz);
    applyLabOverride();
  });
}

/* Autoplay */
function stopPlay() {
  clearTimeout(state.playTimer);
  state.playTimer = null;
  els.playBtn.classList.remove("on");
  els.playBtn.setAttribute("aria-pressed", "false");
  els.playLabel.textContent = "Play";
  els.playIcon.innerHTML = `<polygon points="6 4 20 12 6 20 6 4"/>`;
}

function scheduleNextPlay() {
  const delay = Number(els.speedSelect.value) || 3200;
  state.playTimer = setTimeout(() => {
    if (state.stepIdx < state.lesson.steps.length - 1) {
      goToStep(state.stepIdx + 1);
      scheduleNextPlay();
    } else {
      stopPlay();
    }
  }, delay);
}

function togglePlay() {
  if (state.playTimer) {
    stopPlay();
    return;
  }
  if (state.stepIdx >= state.lesson.steps.length - 1) goToStep(0);
  els.playBtn.classList.add("on");
  els.playBtn.setAttribute("aria-pressed", "true");
  els.playLabel.textContent = "Pause";
  els.playIcon.innerHTML = `<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>`;
  scheduleNextPlay();
}

/* Navigation & Routing */
function goToLesson(id, stepIdx = 0, pushHash = true) {
  const lesson = LESSONS.find((l) => l.id === id) || LESSONS[0];
  const changingLesson = lesson.id !== state.lesson.id;
  const changingStep = stepIdx !== state.stepIdx;
  state.lesson = lesson;
  state.stepIdx = Math.max(0, Math.min(stepIdx, lesson.steps.length - 1));
  state.openChapters.add(lesson.chapter.n);
  if (changingLesson || changingStep) {
    state.customCode = null;
    state.lastRunResult = null;
    state.activeFileIdx = 0;
  }
  if (changingLesson) {
    state.quizOpen = false;
    state.quizChoice = null;
    stopPlay();
    state.recent = [lesson.id, ...state.recent.filter((r) => r !== lesson.id)].slice(0, 5);
    store.set("recent", state.recent);
  }
  if (pushHash) {
    const target = `#/${lesson.id}/${state.stepIdx + 1}`;
    if (location.hash !== target) history.replaceState(null, "", target);
  }
  renderStep();
}

function goToStep(idx) {
  goToLesson(state.lesson.id, idx, true);
}

function stepPrev() {
  stopPlay();
  if (state.stepIdx > 0) {
    goToStep(state.stepIdx - 1);
  } else {
    const i = LESSONS.findIndex((l) => l.id === state.lesson.id);
    if (i > 0) {
      const prev = LESSONS[i - 1];
      goToLesson(prev.id, prev.steps.length - 1, true);
    }
  }
}

function stepNext() {
  stopPlay();
  if (state.stepIdx < state.lesson.steps.length - 1) {
    goToStep(state.stepIdx + 1);
  } else {
    const i = LESSONS.findIndex((l) => l.id === state.lesson.id);
    if (i < LESSONS.length - 1) goToLesson(LESSONS[i + 1].id, 0, true);
  }
}

function readHash() {
  const m = location.hash.match(/^#\/([\w-]+)(?:\/(\d+))?/);
  if (!m) return goToLesson(LESSONS[0].id, 0, true);
  goToLesson(m[1], m[2] ? Math.max(0, Number(m[2]) - 1) : 0, false);
}

/* Command Palette */
function renderPalette() {
  const q = els.paletteInput.value.trim().toLowerCase();
  const matches = q
    ? LESSONS.filter((l) =>
        `${l.title} ${l.subtitle} ${l.chapter.title}`.toLowerCase().includes(q)
      )
    : LESSONS;
  state.paletteMatches = matches;
  state.paletteIdx = Math.min(state.paletteIdx, Math.max(0, matches.length - 1));

  if (!matches.length) {
    els.paletteList.innerHTML = `<div class="palette-empty">No lessons match “${esc(q)}”.</div>`;
    return;
  }

  els.paletteList.innerHTML = matches
    .map(
      (l, i) => `
      <button class="palette-item" type="button" role="option" aria-selected="${i === state.paletteIdx}" data-pal-id="${esc(l.id)}">
        <div class="palette-item-main">
          <strong>${esc(l.title)}</strong>
          <small>${esc(l.chapter.n)} · ${esc(l.chapter.title)} — ${esc(l.subtitle)}</small>
        </div>
        <span class="chapter-meta">${state.done.has(l.id) ? "✓ done" : `${l.steps.length} steps`}</span>
      </button>`
    )
    .join("");
}

function openPalette() {
  els.paletteBackdrop.hidden = false;
  els.paletteInput.value = "";
  state.paletteIdx = 0;
  renderPalette();
  requestAnimationFrame(() => els.paletteInput.focus());
}

function closePalette() {
  els.paletteBackdrop.hidden = true;
}

/* Event Bindings */
document.addEventListener("click", (e) => {
  const chapBtn = e.target.closest("[data-chap]");
  if (chapBtn) {
    const n = chapBtn.dataset.chap;
    const isOpen = state.openChapters.has(n);
    if (isOpen) state.openChapters.delete(n);
    else state.openChapters.add(n);
    const wrap = chapBtn.closest("[data-chap-wrap]");
    if (wrap) {
      const nowOpen = !isOpen;
      wrap.classList.toggle("is-open", nowOpen);
      chapBtn.setAttribute("aria-expanded", String(nowOpen));
      const listWrap = wrap.querySelector(".lesson-list-wrap");
      if (listWrap) {
        listWrap.setAttribute("aria-hidden", String(!nowOpen));
        listWrap.toggleAttribute("inert", !nowOpen);
      }
    } else {
      renderSidebar();
    }
    return;
  }

  const lessonLink = e.target.closest("[data-lesson]");
  if (lessonLink) {
    e.preventDefault();
    goToLesson(lessonLink.dataset.lesson, 0, true);
    if (isMobile()) {
      els.shell.classList.remove("mobile-drawer-open");
      syncDrawer();
    }
    return;
  }

  const fileTab = e.target.closest("[data-file-idx]");
  if (fileTab) {
    state.activeFileIdx = Number(fileTab.dataset.fileIdx);
    state.customCode = null;
    state.lastRunResult = null;
    renderStep();
    return;
  }

  const dot = e.target.closest("[data-step]");
  if (dot) {
    stopPlay();
    goToStep(Number(dot.dataset.step));
    return;
  }

  const quizOpt = e.target.closest("[data-quiz-opt]");
  if (quizOpt) {
    state.quizChoice = Number(quizOpt.dataset.quizOpt);
    renderQuiz();
    return;
  }

  const palItem = e.target.closest("[data-pal-id]");
  if (palItem) {
    goToLesson(palItem.dataset.palId, 0, true);
    closePalette();
    return;
  }

  const labBtn = e.target.closest("[data-lab]");
  if (labBtn) {
    const action = labBtn.dataset.lab;
    if (action === "quote-mode") {
      state.lab.quoteDirty = true;
      state.lab.quoteMode = labBtn.dataset.val;
    } else if (action === "arr-mode") {
      state.lab.arrayDirty = true;
      state.lab.arrayQuoted = labBtn.dataset.val === "quoted";
    } else if (action === "pipe-mode") {
      state.lab.pipeDirty = true;
      state.lab.pipeMode = labBtn.dataset.val;
    } else if (action === "strict-mode") {
      state.lab.strictDirty = true;
      state.lab.pipefailOn = labBtn.dataset.val === "on";
    }
    renderInteractiveLab();
    applyLabOverride();
  }
});

function bindCodeTextarea(textarea, syncFn) {
  textarea.addEventListener("input", () => {
    state.customCode = textarea.value;
    syncFn();
    syncEditorButtons();
  });
  textarea.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      runCurrentCode();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const s = textarea.selectionStart;
      const end = textarea.selectionEnd;
      textarea.value = `${textarea.value.slice(0, s)}  ${textarea.value.slice(end)}`;
      textarea.selectionStart = textarea.selectionEnd = s + 2;
      state.customCode = textarea.value;
      syncFn();
      syncEditorButtons();
    }
  });
}

function resetLessonCode() {
  state.customCode = null;
  state.lastRunResult = null;
  els.codeEditor.value = currentLessonCode();
  syncEditorHighlight();
  els.pgEditor.value = currentLessonCode();
  syncPlaygroundHighlight();
  renderStep();
  if (state.pgOpen) renderOutput(els.pgOutputView, els.pgOutStatus, state.lesson.steps[state.stepIdx]);
  showToast("Reset to lesson code");
}

async function copyCurrentCode() {
  const code = state.customCode !== null ? state.customCode : currentLessonCode();
  try {
    await navigator.clipboard.writeText(code);
    showToast("Copied Bash script");
  } catch {
    showToast("Copy unavailable");
  }
}

$("drawer-toggle").addEventListener("click", toggleDrawer);
$("drawer-close").addEventListener("click", toggleDrawer);
els.backdrop.addEventListener("click", toggleDrawer);
$("theme-toggle").addEventListener("click", toggleTheme);
$("search-trigger").addEventListener("click", openPalette);
els.paletteBackdrop.addEventListener("click", (e) => {
  if (e.target === els.paletteBackdrop) closePalette();
});
els.prevBtn.addEventListener("click", stepPrev);
els.nextBtn.addEventListener("click", stepNext);
els.playBtn.addEventListener("click", togglePlay);
$("replay-btn").addEventListener("click", replayAnimation);
$("copy-code").addEventListener("click", copyCurrentCode);
els.editToggle.addEventListener("click", () => setEditMode(!state.editMode));
els.resetCode.addEventListener("click", resetLessonCode);
els.runCode.addEventListener("click", runCurrentCode);
els.stopCode.addEventListener("click", () => stopRunningCode());

$("playground-open").addEventListener("click", openPlayground);
els.pgClose.addEventListener("click", closePlayground);
els.pgBackdrop.addEventListener("click", (e) => {
  if (e.target === els.pgBackdrop) closePlayground();
});
els.pgRun.addEventListener("click", runCurrentCode);
els.pgStop.addEventListener("click", () => stopRunningCode());
els.pgCopy.addEventListener("click", copyCurrentCode);
els.pgReset.addEventListener("click", resetLessonCode);
bindCodeTextarea(els.codeEditor, syncEditorHighlight);
bindCodeTextarea(els.pgEditor, syncPlaygroundHighlight);

els.completeToggle.addEventListener("click", () => {
  if (state.done.has(state.lesson.id)) state.done.delete(state.lesson.id);
  else state.done.add(state.lesson.id);
  store.set("done", [...state.done]);
  updateProgressUI();
  renderSidebar();
});

els.quizToggle.addEventListener("click", () => {
  state.quizOpen = !state.quizOpen;
  renderQuiz();
  if (state.quizOpen) els.quizPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

$("reset-progress").addEventListener("click", () => {
  state.done.clear();
  store.set("done", []);
  updateProgressUI();
  renderSidebar();
  showToast("Progress reset");
});

els.paletteInput.addEventListener("input", () => {
  state.paletteIdx = 0;
  renderPalette();
});

els.paletteInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") {
    e.preventDefault();
    state.paletteIdx = Math.min(state.paletteIdx + 1, state.paletteMatches.length - 1);
    renderPalette();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    state.paletteIdx = Math.max(state.paletteIdx - 1, 0);
    renderPalette();
  } else if (e.key === "Enter" && state.paletteMatches[state.paletteIdx]) {
    goToLesson(state.paletteMatches[state.paletteIdx].id, 0, true);
    closePalette();
  } else if (e.key === "Escape") {
    closePalette();
  }
});

document.addEventListener("keydown", (e) => {
  const inInput = e.target.closest("input, textarea, select");
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    els.paletteBackdrop.hidden ? openPalette() : closePalette();
    return;
  }
  if (!els.paletteBackdrop.hidden) {
    if (e.key === "Escape") closePalette();
    return;
  }
  if (state.pgOpen) {
    if (e.key === "Escape") {
      e.preventDefault();
      closePlayground();
    } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      runCurrentCode();
    }
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
    e.preventDefault();
    runCurrentCode();
    return;
  }
  if (inInput) return;

  if (e.key === "/") {
    e.preventDefault();
    openPalette();
  } else if (e.key === "[") {
    toggleDrawer();
  } else if (e.key === "ArrowRight") {
    stepNext();
  } else if (e.key === "ArrowLeft") {
    stepPrev();
  } else if (e.key.toLowerCase() === "p") {
    togglePlay();
  } else if (e.key.toLowerCase() === "r") {
    replayAnimation();
  } else if (e.key.toLowerCase() === "e") {
    setEditMode(!state.editMode);
  } else if (e.key.toLowerCase() === "g") {
    e.preventDefault();
    openPlayground();
  } else if (e.key.toLowerCase() === "t") {
    toggleTheme();
  } else if (e.key === "Escape" && isMobile()) {
    els.shell.classList.remove("mobile-drawer-open");
    syncDrawer();
  }
});

window.addEventListener("hashchange", readHash);
window.addEventListener("resize", syncDrawer);

/* Init */
applyTheme(initialTheme());
stopPlay();
syncDrawer();
readHash();
