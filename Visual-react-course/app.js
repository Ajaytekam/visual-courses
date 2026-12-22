import { chaptersPart1 } from "./lessons-part1.js";
import { chaptersPart2 } from "./lessons-part2.js";
import { chaptersPart3 } from "./lessons-part3.js";
import { chaptersProd } from "./lessons-prod.js";
import { chaptersEco } from "./lessons-eco.js";
import { chaptersProjects } from "./lessons-projects.js";
import { esc, highlightJSXLine, renderCode, renderOutput, renderRuntime } from "./renderer.js";

const CHAPTERS = [
  ...chaptersPart1,
  ...chaptersPart2,
  ...chaptersPart3,
  ...chaptersProd,
  ...chaptersEco,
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
      const raw = localStorage.getItem(`vreact:${key}`);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, val) {
    try {
      localStorage.setItem(`vreact:${key}`, JSON.stringify(val));
    } catch {}
  }
};

const state = {
  lesson: LESSONS[0],
  stepIdx: 0,
  done: new Set(store.get("done", [])),
  recent: store.get("recent", []),
  openChapters: new Set(["01", "02", "16"]),
  drawerOpen: store.get("drawer", true),
  playTimer: null,
  quizOpen: false,
  quizChoice: null,
  paletteIdx: 0,
  paletteMatches: LESSONS,
  editMode: false,
  customCode: null,
  activeFileIdx: 0,
  sandboxFrame: null,
  sandboxReady: false,
  pendingSandboxCode: null,
  pgOpen: false,
  pgReady: false,
  pgPendingCode: null,
  lab: {
    snapMode: "direct",
    snapDirty: false,
    keyMode: "id",
    keyDirty: false,
    ctxTheme: "light",
    ctxDirty: false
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
  runCode: $("run-code"),
  runnerStatus: $("runner-status"),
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
  pgRun: $("pg-run"),
  pgClose: $("pg-close"),
  pgGutter: $("pg-gutter"),
  pgHighlight: $("pg-highlight"),
  pgEditor: $("pg-editor"),
  pgStatus: $("pg-status"),
  pgOutStatus: $("pg-out-status"),
  pgFrame: $("pg-frame"),
  pgConsole: $("pg-console"),
  toast: $("toast")
};

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, 1900);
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
  state.sandboxFrame?.contentWindow?.postMessage({ type: "theme", theme: next }, "*");
  if (state.pgReady) els.pgFrame.contentWindow?.postMessage({ type: "theme", theme: next }, "*");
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

/* Progress */
function updateProgressUI() {
  const doneCount = state.done.size;
  const total = LESSONS.length;
  const pct = Math.round((doneCount / total) * 100);
  els.progressLabel.textContent = `${doneCount} / ${total}`;
  els.sidebarProgressFill.style.width = `${pct}%`;
  els.sidebarProgressText.textContent = `${doneCount} of ${total} lessons done`;
  const isDone = state.done.has(state.lesson.id);
  els.completeToggle.classList.toggle("done", isDone);
  els.completeToggle.setAttribute("aria-pressed", String(isDone));
  els.completeLabel.textContent = isDone ? "Completed" : "Mark done";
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

  if (lab.kind === "stateSnapshot") {
    els.interactiveBar.innerHTML = `
      <span class="lab-label">Live Lab</span>
      <span>Batching 2 updates in 1 click:</span>
      <button class="lab-btn${state.lab.snapMode === "direct" ? " active" : ""}" type="button" data-lab="snap" data-val="direct">setCount(count + 1) ×2</button>
      <button class="lab-btn${state.lab.snapMode === "updater" ? " active" : ""}" type="button" data-lab="snap" data-val="updater">setCount(c =&gt; c + 1) ×2</button>`;
  } else if (lab.kind === "keys") {
    els.interactiveBar.innerHTML = `
      <span class="lab-label">Live Lab</span>
      <span>Prepend item using:</span>
      <button class="lab-btn${state.lab.keyMode === "index" ? " active" : ""}" type="button" data-lab="keys" data-val="index">key={index} (buggy)</button>
      <button class="lab-btn${state.lab.keyMode === "id" ? " active" : ""}" type="button" data-lab="keys" data-val="id">key={item.id} (stable)</button>`;
  } else if (lab.kind === "context") {
    els.interactiveBar.innerHTML = `
      <span class="lab-label">Live Lab</span>
      <span>Provider value:</span>
      <button class="lab-btn${state.lab.ctxTheme === "light" ? " active" : ""}" type="button" data-lab="ctx" data-val="light">"light"</button>
      <button class="lab-btn${state.lab.ctxTheme === "dark" ? " active" : ""}" type="button" data-lab="ctx" data-val="dark">"dark"</button>`;
  }
}

function applyLabOverride() {
  const lab = state.lesson.lab;
  if (!lab) return;

  if (lab.kind === "stateSnapshot" && state.lab.snapDirty) {
    const isUpd = state.lab.snapMode === "updater";
    renderRuntime(els.runtimeView, [
      {
        type: "mem",
        title: isUpd ? "Updater queue (c => c + 1)" : "Direct snapshot (count + 1)",
        tone: isUpd ? "b" : "err",
        items: [
          { name: "update #1", type: isUpd ? "prev=0" : "snapshot=0", value: "0 + 1 → 1" },
          { name: "update #2", type: isUpd ? "prev=1" : "snapshot=0", value: isUpd ? "1 + 1 → 2 ✓" : "0 + 1 → 1 ✗", state: isUpd ? "new" : "err" }
        ]
      }
    ]);
  }

  if (lab.kind === "keys" && state.lab.keyDirty) {
    const isId = state.lab.keyMode === "id";
    renderRuntime(els.runtimeView, [
      {
        type: "slice",
        title: isId ? "Stable key={item.id}" : "Index key={index} scrambles state!",
        tone: isId ? "b" : "err",
        arrayLabel: isId ? "Old fibers shift down cleanly" : "Index 0 reuses First task's old input state on New top!",
        cells: isId
          ? [{ idx: "key=n99", val: "New top!", state: "is-mut" }, { idx: "key=a1", val: "First", state: "in-len" }, { idx: "key=b2", val: "Second", state: "in-len" }]
          : [{ idx: "key=0 ✗", val: "New + old state!", state: "is-mut" }, { idx: "key=1 ✗", val: "First + 2nd state", state: "in-shared" }]
      }
    ]);
  }

  if (lab.kind === "context" && state.lab.ctxDirty) {
    const t = state.lab.ctxTheme;
    renderRuntime(els.runtimeView, [
      {
        type: "ptr",
        label: "useContext →",
        from: { name: "ThemeCtx.Provider", type: "value", value: `"${t}"` },
        to: { name: "Badge", type: "consumer", value: `renders "${t}" ✓`, changed: true }
      }
    ]);
  }
}

/* Multi-file helpers */
function currentStepFiles() {
  const step = state.lesson.steps[state.stepIdx];
  return Array.isArray(step.files) && step.files.length > 0 ? step.files : null;
}

function currentLessonFile() {
  const step = state.lesson.steps[state.stepIdx];
  const files = currentStepFiles();
  if (files) return files[Math.min(state.activeFileIdx, files.length - 1)];
  return {
    name: step.file || "App.jsx",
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

/* Sandboxed React 19 + Sucrase Iframe Runner */
function clearSandbox() {
  state.sandboxFrame = null;
  state.sandboxReady = false;
  state.pendingSandboxCode = null;
}

function sendToFrame(frame, ready, code, setPending) {
  if (!frame || !ready) {
    setPending(code);
    return;
  }
  const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  frame.contentWindow?.postMessage({ type: "render", code, theme }, "*");
}

function sendCodeToSandbox(code) {
  sendToFrame(state.sandboxFrame, state.sandboxReady, code, (c) => {
    state.pendingSandboxCode = c;
  });
}

function syncPlaygroundHighlight() {
  const val = els.pgEditor.value;
  const lines = val.split("\n");
  els.pgGutter.innerHTML = lines.map((_, i) => `<div>${i + 1}</div>`).join("");
  els.pgHighlight.innerHTML = lines.map((l) => highlightJSXLine(l) || " ").join("\n") + "\n";
  els.pgEditor.style.height = "auto";
  els.pgEditor.style.height = `${Math.max(els.pgHighlight.scrollHeight, 320)}px`;
  const modified = state.customCode !== null && state.customCode !== currentLessonCode();
  els.pgModified.hidden = !modified;
  els.pgReset.hidden = !modified;
}

function runPlaygroundCode() {
  const code = els.pgEditor.value;
  els.pgOutStatus.textContent = "rendering…";
  els.pgOutStatus.className = "status-pill status-wait";
  els.pgStatus.textContent = "running";
  els.pgStatus.className = "status-pill status-wait";
  els.pgConsole.hidden = true;
  els.pgConsole.className = "term-box";
  sendToFrame(els.pgFrame, state.pgReady, code, (c) => {
    state.pgPendingCode = c;
  });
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
  runPlaygroundCode();
  requestAnimationFrame(() => els.pgEditor.focus());
}

function closePlayground() {
  state.pgOpen = false;
  els.pgBackdrop.hidden = true;
  // Sync back any edits made in Playground into main code editor if Edit mode is active
  if (state.editMode) {
    els.codeEditor.value = state.customCode !== null ? state.customCode : currentLessonCode();
    syncEditorHighlight();
  }
  syncEditorButtons();
}

function runCurrentCode() {
  stopPlay();
  const code = state.customCode !== null ? state.customCode : currentLessonCode();

  els.outputStatus.textContent = "rendering…";
  els.outputStatus.className = "status-pill status-wait";

  if (!state.sandboxFrame || !els.outputView.contains(state.sandboxFrame)) {
    clearSandbox();
    els.outputView.innerHTML = `
      <div class="live-app-box">
        <div class="live-app-bar">
          <span>Sandboxed React 19 Preview</span>
          <span id="live-badge">isolated iframe</span>
        </div>
        <iframe
          id="live-sandbox-frame"
          class="live-frame"
          src="./sandbox.html"
          sandbox="allow-scripts"
          title="Sandboxed live React preview"
        ></iframe>
      </div>
      <div id="live-console" class="term-box" hidden></div>
      <div class="out-card"><strong>Real React 19 + Sucrase</strong>Compiled with Sucrase and rendered inside an isolated <code>sandbox="allow-scripts"</code> iframe with zero <code>unsafe-eval</code>.</div>
    `;
    state.sandboxFrame = $("live-sandbox-frame");
  }

  const consoleEl = $("live-console");
  if (consoleEl) consoleEl.hidden = true;
  sendCodeToSandbox(code);
}

window.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.source !== "react-sandbox") return;

  const isPg = els.pgFrame && event.source === els.pgFrame.contentWindow;
  const isInline = state.sandboxFrame && event.source === state.sandboxFrame.contentWindow;
  if (!isPg && !isInline) return;

  const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";

  if (isPg) {
    if (msg.type === "ready") {
      state.pgReady = true;
      els.pgFrame.contentWindow?.postMessage({ type: "theme", theme }, "*");
      if (state.pgPendingCode !== null) {
        const pending = state.pgPendingCode;
        state.pgPendingCode = null;
        sendToFrame(els.pgFrame, true, pending, () => {});
      }
    } else if (msg.type === "logs" && msg.logs?.length) {
      els.pgConsole.hidden = false;
      els.pgConsole.className = "term-box";
      els.pgConsole.innerHTML = `<span class="term-prompt">console</span>` + msg.logs.map((l) => esc(l)).join("\n");
    } else if (msg.type === "rendered") {
      els.pgOutStatus.textContent = "live";
      els.pgOutStatus.className = "status-pill status-ok";
      els.pgStatus.textContent = "live";
      els.pgStatus.className = "status-pill status-ok";
      if (msg.logs?.length) {
        els.pgConsole.hidden = false;
        els.pgConsole.className = "term-box";
        els.pgConsole.innerHTML = `<span class="term-prompt">console</span>` + msg.logs.map((l) => esc(l)).join("\n");
      }
    } else if (msg.type === "error") {
      els.pgOutStatus.textContent = "error";
      els.pgOutStatus.className = "status-pill status-err";
      els.pgStatus.textContent = "error";
      els.pgStatus.className = "status-pill status-err";
      els.pgConsole.hidden = false;
      els.pgConsole.className = "term-box is-err";
      els.pgConsole.innerHTML = `<span class="term-prompt">Sandbox error</span>${esc(msg.message)}`;
    }
    return;
  }

  if (msg.type === "ready") {
    state.sandboxReady = true;
    state.sandboxFrame.contentWindow?.postMessage({ type: "theme", theme }, "*");
    if (state.pendingSandboxCode !== null) {
      const pending = state.pendingSandboxCode;
      state.pendingSandboxCode = null;
      sendCodeToSandbox(pending);
    }
  } else if (msg.type === "height" && state.sandboxFrame) {
    state.sandboxFrame.style.height = `${Math.min(480, Math.max(92, msg.height || 120))}px`;
  } else if (msg.type === "logs") {
    const consoleEl = $("live-console");
    if (consoleEl && msg.logs?.length) {
      consoleEl.hidden = false;
      consoleEl.innerHTML = `<span class="term-prompt">console</span>` + msg.logs.map((l) => esc(l)).join("\n");
    }
  } else if (msg.type === "rendered") {
    els.outputStatus.textContent = "live";
    els.outputStatus.className = "status-pill status-ok";
    els.runnerStatus.textContent = "Sandboxed React 19 active · edit JSX & press ⌘Enter";
    const consoleEl = $("live-console");
    if (consoleEl && msg.logs?.length) {
      consoleEl.hidden = false;
      consoleEl.innerHTML = `<span class="term-prompt">console</span>` + msg.logs.map((l) => esc(l)).join("\n");
    }
  } else if (msg.type === "error") {
    els.outputStatus.textContent = "error";
    els.outputStatus.className = "status-pill status-err";
    const consoleEl = $("live-console");
    if (consoleEl) {
      consoleEl.hidden = false;
      consoleEl.className = "term-box is-err";
      consoleEl.innerHTML = `<span class="term-prompt">Sandbox error</span>${esc(msg.message)}`;
    }
  }
});

/* Editable Code Overlay */
function syncEditorHighlight() {
  const val = els.codeEditor.value;
  const lines = val.split("\n");
  els.codeGutter.innerHTML = lines.map((_, i) => `<div>${i + 1}</div>`).join("");
  els.codeHighlight.innerHTML = lines.map((l) => highlightJSXLine(l) || " ").join("\n") + "\n";
  els.codeEditor.style.height = "auto";
  els.codeEditor.style.height = `${Math.max(els.codeHighlight.scrollHeight, 290)}px`;
}

function syncEditorButtons() {
  const modified = state.customCode !== null && state.customCode !== currentLessonCode();
  els.editToggle.setAttribute("aria-pressed", String(state.editMode));
  els.editToggle.textContent = state.editMode ? "View" : "Edit";
  els.resetCode.hidden = !modified;
  els.editBadge.hidden = !modified;
  els.codeView.hidden = state.editMode;
  els.codeEditorWrap.hidden = !state.editMode;
}

function setEditMode(enabled) {
  state.editMode = enabled;
  if (enabled) {
    els.codeEditor.value = state.customCode !== null ? state.customCode : currentLessonCode();
    syncEditorHighlight();
    syncEditorButtons();
    requestAnimationFrame(() => els.codeEditor.focus());
  } else {
    syncEditorButtons();
  }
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
  clearSandbox();
  const lesson = state.lesson;
  const step = lesson.steps[state.stepIdx];

  document.title = `${lesson.title} · Learn React`;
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
  els.runtimePanelTitle.textContent = step.runtimeTitle || "Fiber, Hooks & State";
  els.runtimeBadge.textContent = step.runtimeBadge || "render";

  renderFileTabs();
  renderCode(els.codeView, activeFile);
  if (state.editMode) {
    els.codeEditor.value = state.customCode !== null ? state.customCode : (activeFile.code || "");
    syncEditorHighlight();
  }
  syncEditorButtons();
  renderRuntime(els.runtimeView, step.viz);
  renderOutput(els.outputView, els.outputStatus, step);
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
  const nextLesson = LESSONS[lessonIdx + 1];
  els.prevBtn.disabled = state.stepIdx === 0 && lessonIdx === 0;
  els.nextBtn.disabled = state.stepIdx === lesson.steps.length - 1 && !nextLesson;
  els.nextLabel.textContent = state.stepIdx === lesson.steps.length - 1 && nextLesson
    ? `Next: ${nextLesson.title.split(" ")[0]}`
    : state.stepIdx === lesson.steps.length - 1 ? "Done" : "Next";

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
    } else stopPlay();
  }, delay);
}

function togglePlay() {
  if (state.playTimer) return stopPlay();
  if (state.stepIdx >= state.lesson.steps.length - 1) goToStep(0);
  els.playBtn.classList.add("on");
  els.playBtn.setAttribute("aria-pressed", "true");
  els.playLabel.textContent = "Pause";
  els.playIcon.innerHTML = `<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>`;
  scheduleNextPlay();
}

/* Navigation */
function goToLesson(id, stepIdx = 0, pushHash = true) {
  const lesson = LESSONS.find((l) => l.id === id) || LESSONS[0];
  const changingLesson = lesson.id !== state.lesson.id;
  const changingStep = stepIdx !== state.stepIdx;
  state.lesson = lesson;
  state.stepIdx = Math.max(0, Math.min(stepIdx, lesson.steps.length - 1));
  state.openChapters.add(lesson.chapter.n);
  if (changingLesson || changingStep) {
    state.customCode = null;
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

function goToStep(idx) { goToLesson(state.lesson.id, idx, true); }

function stepPrev() {
  stopPlay();
  if (state.stepIdx > 0) goToStep(state.stepIdx - 1);
  else {
    const i = LESSONS.findIndex((l) => l.id === state.lesson.id);
    if (i > 0) goToLesson(LESSONS[i - 1].id, LESSONS[i - 1].steps.length - 1, true);
  }
}

function stepNext() {
  stopPlay();
  if (state.stepIdx < state.lesson.steps.length - 1) goToStep(state.stepIdx + 1);
  else {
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
        `${l.title} ${l.subtitle} ${l.chapter.title} ${(l.keywords || []).join(" ")}`.toLowerCase().includes(q)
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
function closePalette() { els.paletteBackdrop.hidden = true; }

/* Events */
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
    } else renderSidebar();
    return;
  }

  const lessonLink = e.target.closest("[data-lesson]");
  if (lessonLink) {
    e.preventDefault();
    goToLesson(lessonLink.dataset.lesson, 0, true);
    if (isMobile()) { els.shell.classList.remove("mobile-drawer-open"); syncDrawer(); }
    return;
  }

  const fileTab = e.target.closest("[data-file-idx]");
  if (fileTab) {
    state.activeFileIdx = Number(fileTab.dataset.fileIdx);
    state.customCode = null;
    renderStep();
    return;
  }

  const dot = e.target.closest("[data-step]");
  if (dot) { stopPlay(); goToStep(Number(dot.dataset.step)); return; }

  const quizOpt = e.target.closest("[data-quiz-opt]");
  if (quizOpt) { state.quizChoice = Number(quizOpt.dataset.quizOpt); renderQuiz(); return; }

  const palItem = e.target.closest("[data-pal-id]");
  if (palItem) { goToLesson(palItem.dataset.palId, 0, true); closePalette(); return; }

  const labBtn = e.target.closest("[data-lab]");
  if (labBtn) {
    const kind = labBtn.dataset.lab;
    if (kind === "snap") {
      state.lab.snapDirty = true;
      state.lab.snapMode = labBtn.dataset.val;
    } else if (kind === "keys") {
      state.lab.keyDirty = true;
      state.lab.keyMode = labBtn.dataset.val;
    } else if (kind === "ctx") {
      state.lab.ctxDirty = true;
      state.lab.ctxTheme = labBtn.dataset.val;
    }
    renderInteractiveLab();
    applyLabOverride();
  }
});

$("drawer-toggle").addEventListener("click", toggleDrawer);
$("drawer-close").addEventListener("click", toggleDrawer);
els.backdrop.addEventListener("click", toggleDrawer);
$("theme-toggle").addEventListener("click", toggleTheme);
$("search-trigger").addEventListener("click", openPalette);
els.paletteBackdrop.addEventListener("click", (e) => { if (e.target === els.paletteBackdrop) closePalette(); });
els.prevBtn.addEventListener("click", stepPrev);
els.nextBtn.addEventListener("click", stepNext);
els.playBtn.addEventListener("click", togglePlay);
$("replay-btn").addEventListener("click", replayAnimation);
els.editToggle.addEventListener("click", () => setEditMode(!state.editMode));
els.runCode.addEventListener("click", runCurrentCode);
$("playground-open").addEventListener("click", openPlayground);
els.pgClose.addEventListener("click", closePlayground);
els.pgBackdrop.addEventListener("click", (e) => { if (e.target === els.pgBackdrop) closePlayground(); });
els.pgRun.addEventListener("click", runPlaygroundCode);
els.pgCopy.addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(els.pgEditor.value); showToast("Copied React code"); }
  catch { showToast("Copy unavailable"); }
});
els.pgReset.addEventListener("click", () => {
  state.customCode = null;
  els.pgEditor.value = currentLessonCode();
  syncPlaygroundHighlight();
  runPlaygroundCode();
  showToast("Reset to lesson code");
});
els.pgEditor.addEventListener("input", () => {
  state.customCode = els.pgEditor.value;
  syncPlaygroundHighlight();
});
els.pgEditor.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); runPlaygroundCode(); return; }
  if (e.key === "Escape") { e.preventDefault(); closePlayground(); return; }
  if (e.key === "Tab") {
    e.preventDefault();
    const s = els.pgEditor.selectionStart;
    const end = els.pgEditor.selectionEnd;
    els.pgEditor.value = `${els.pgEditor.value.slice(0, s)}  ${els.pgEditor.value.slice(end)}`;
    els.pgEditor.selectionStart = els.pgEditor.selectionEnd = s + 2;
    state.customCode = els.pgEditor.value;
    syncPlaygroundHighlight();
  }
});
els.resetCode.addEventListener("click", () => {
  state.customCode = null;
  els.codeEditor.value = currentLessonCode();
  syncEditorHighlight();
  renderStep();
  showToast("Reset to lesson code");
});

$("copy-code").addEventListener("click", async () => {
  const code = state.customCode !== null ? state.customCode : currentLessonCode();
  try { await navigator.clipboard.writeText(code); showToast("Copied React code"); }
  catch { showToast("Copy unavailable"); }
});

els.codeEditor.addEventListener("input", () => {
  state.customCode = els.codeEditor.value;
  syncEditorHighlight();
  syncEditorButtons();
});

els.codeEditor.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); runCurrentCode(); return; }
  if (e.key === "Tab") {
    e.preventDefault();
    const s = els.codeEditor.selectionStart;
    const end = els.codeEditor.selectionEnd;
    els.codeEditor.value = `${els.codeEditor.value.slice(0, s)}  ${els.codeEditor.value.slice(end)}`;
    els.codeEditor.selectionStart = els.codeEditor.selectionEnd = s + 2;
    state.customCode = els.codeEditor.value;
    syncEditorHighlight();
    syncEditorButtons();
  }
});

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

els.paletteInput.addEventListener("input", () => { state.paletteIdx = 0; renderPalette(); });
els.paletteInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); state.paletteIdx = Math.min(state.paletteIdx + 1, state.paletteMatches.length - 1); renderPalette(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); state.paletteIdx = Math.max(state.paletteIdx - 1, 0); renderPalette(); }
  else if (e.key === "Enter" && state.paletteMatches[state.paletteIdx]) { goToLesson(state.paletteMatches[state.paletteIdx].id, 0, true); closePalette(); }
  else if (e.key === "Escape") closePalette();
});

document.addEventListener("keydown", (e) => {
  const inInput = e.target.closest("input, textarea, select");
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    els.paletteBackdrop.hidden ? openPalette() : closePalette();
    return;
  }
  if (!els.paletteBackdrop.hidden) { if (e.key === "Escape") closePalette(); return; }
  if (state.pgOpen) {
    if (e.key === "Escape") { e.preventDefault(); closePlayground(); }
    else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); runPlaygroundCode(); }
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); runCurrentCode(); return; }
  if (inInput) return;
  if (e.key === "/") { e.preventDefault(); openPalette(); }
  else if (e.key === "[") toggleDrawer();
  else if (e.key === "ArrowRight") stepNext();
  else if (e.key === "ArrowLeft") stepPrev();
  else if (e.key.toLowerCase() === "p") togglePlay();
  else if (e.key.toLowerCase() === "r") replayAnimation();
  else if (e.key.toLowerCase() === "e") setEditMode(!state.editMode);
  else if (e.key.toLowerCase() === "g") openPlayground();
  else if (e.key.toLowerCase() === "t") toggleTheme();
  else if (e.key === "Escape" && isMobile()) { els.shell.classList.remove("mobile-drawer-open"); syncDrawer(); }
});

window.addEventListener("hashchange", readHash);
window.addEventListener("resize", syncDrawer);

/* Init */
applyTheme(initialTheme());
stopPlay();
syncDrawer();
readHash();
