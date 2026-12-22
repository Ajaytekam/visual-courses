export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const JS_KEYWORDS = new Set([
  "import", "from", "export", "default", "function", "return", "const", "let",
  "var", "if", "else", "for", "of", "in", "while", "switch", "case", "break",
  "continue", "try", "catch", "finally", "throw", "new", "async", "await",
  "typeof", "true", "false", "null", "undefined", "class", "extends"
]);

const REACT_SYMBOLS = new Set([
  "React", "Fragment", "useState", "useEffect", "useRef", "useMemo",
  "useCallback", "useReducer", "createContext", "useContext", "memo",
  "useTransition", "useDeferredValue", "useOptimistic", "useActionState",
  "createPortal", "Suspense", "StrictMode", "createRoot"
]);

const TOKEN_RE = /(\/\/.*$|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|<\/?[A-Za-z][A-Za-z0-9.]*|\/?>|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/gm;

export function highlightJSXLine(line) {
  let out = "";
  let last = 0;
  TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    out += esc(line.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("//")) {
      out += `<span class="tok-com">${esc(tok)}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith("`")) {
      out += `<span class="tok-str">${esc(tok)}</span>`;
    } else if (tok.startsWith("<") || tok === "/>" || tok === ">") {
      out += `<span class="tok-tag">${esc(tok)}</span>`;
    } else if (/^\d/.test(tok)) {
      out += `<span class="tok-num">${esc(tok)}</span>`;
    } else if (JS_KEYWORDS.has(tok)) {
      out += `<span class="tok-kw">${esc(tok)}</span>`;
    } else if (REACT_SYMBOLS.has(tok)) {
      out += `<span class="tok-type">${esc(tok)}</span>`;
    } else {
      const nextChar = line[m.index + tok.length];
      if (nextChar === "(") {
        out += `<span class="tok-fn">${esc(tok)}</span>`;
      } else if (nextChar === "=" && line[m.index + tok.length + 1] !== "=") {
        out += `<span class="tok-attr">${esc(tok)}</span>`;
      } else {
        out += esc(tok);
      }
    }
    last = m.index + tok.length;
  }
  out += esc(line.slice(last));
  return out;
}

export function renderCode(container, step) {
  const lines = (step.code || "").split("\n");
  const active = new Set(step.activeLines || []);
  const errs = new Set(step.errLines || []);
  const oks = new Set(step.okLines || []);
  const hasFocus = active.size > 0 || errs.size > 0 || oks.size > 0;

  container.innerHTML = lines
    .map((line, i) => {
      const num = i + 1;
      const cls = ["code-line"];
      if (errs.has(num)) cls.push("is-err");
      else if (oks.has(num)) cls.push("is-ok");
      else if (active.has(num)) cls.push("is-active");
      else if (hasFocus) cls.push("is-dim");
      return `<div class="${cls.join(" ")}"><span class="ln">${num}</span><span class="lc">${highlightJSXLine(line) || " "}</span></div>`;
    })
    .join("");
}

function renderVizBlock(block) {
  const toneCls = block.tone ? ` tone-${esc(block.tone)}` : "";
  const head = block.title
    ? `<div class="viz-head"><span class="viz-title">${esc(block.title)}</span>${block.chip ? `<span class="viz-chip">${esc(block.chip)}</span>` : ""}</div>`
    : "";

  if (block.type === "mem") {
    const items = (block.items || [])
      .map((item) => {
        const st = item.state ? ` is-${esc(item.state)}` : "";
        return `
          <div class="mem-box${st}">
            <div class="mem-top">
              <span class="mem-name">${esc(item.name)}</span>
              <span class="mem-type">${esc(item.type || "")}</span>
            </div>
            <div class="mem-val">${esc(item.value)}</div>
            ${item.addr ? `<div class="mem-addr">${esc(item.addr)}</div>` : ""}
          </div>`;
      })
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="mem-grid">${items}</div></div>`;
  }

  if (block.type === "slice") {
    const headers = (block.headers || [])
      .map(
        (h) => `
        <div class="slice-header${h.tone ? ` tone-${esc(h.tone)}` : ""}">
          <div class="slice-header-title"><span>${esc(h.name)}</span><span>${esc(h.kind || "Hook Array")}</span></div>
          <div class="slice-fields">
            <div class="slice-field"><small>slot 0</small><b>${esc(h.ptr)}</b></div>
            <div class="slice-field"><small>slot 1</small><b>${esc(h.len)}</b></div>
            <div class="slice-field"><small>slot 2</small><b>${esc(h.cap)}</b></div>
          </div>
        </div>`
      )
      .join("");
    const cells = (block.cells || [])
      .map((c) => `<div class="arr-cell ${esc(c.state || "")}"><small>${esc(c.idx)}</small><b>${esc(c.val)}</b></div>`)
      .join("");
    return `
      <div class="viz-section${toneCls}">
        ${head}
        <div class="slice-wrap">
          ${headers ? `<div class="slice-headers">${headers}</div>` : ""}
          <div class="arrow-label">↓ ${esc(block.arrayLabel || "rendered items")}</div>
          <div class="backing-array">${cells}</div>
        </div>
      </div>`;
  }

  if (block.type === "map") {
    const entries = (block.entries || [])
      .map((e) => `<div class="map-entry${e.state ? ` is-${esc(e.state)}` : ""}"><span>${esc(e.k)}</span><b>${esc(e.v)}</b></div>`)
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="map-grid">${entries}</div></div>`;
  }

  if (block.type === "ptr") {
    const errCls = block.err ? " is-err" : "";
    return `
      <div class="viz-section${block.err ? " tone-err" : toneCls}">
        ${head}
        <div class="ptr-row">
          <div class="mem-box is-ptr">
            <div class="mem-top"><span class="mem-name">${esc(block.from.name)}</span><span class="mem-type">${esc(block.from.type)}</span></div>
            <div class="mem-val">${esc(block.from.value)}</div>
          </div>
          <span class="ptr-arrow${errCls}">${esc(block.label || "passes →")}</span>
          <div class="mem-box${block.err ? " is-err" : block.to.changed ? " is-changed" : " is-new"}">
            <div class="mem-top"><span class="mem-name">${esc(block.to.name)}</span><span class="mem-type">${esc(block.to.type)}</span></div>
            <div class="mem-val">${esc(block.to.value)}</div>
          </div>
        </div>
      </div>`;
  }

  if (block.type === "stack") {
    const items = (block.items || [])
      .map((s) => `<div class="stack-item${s.state ? ` is-${esc(s.state)}` : ""}"><span>${esc(s.label)}</span><small>${esc(s.meta || "")}</small></div>`)
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="stack-col">${items}</div></div>`;
  }

  if (block.type === "lanes") {
    const lanes = (block.lanes || [])
      .map((l) => {
        const blocks = (l.blocks || [])
          .map((b) => `<span class="lane-block tone-${esc(b.tone || "b")}">${esc(b.label)}</span>`)
          .join("");
        return `<div class="lane"><span class="lane-name">${esc(l.name)}</span><div class="lane-track">${blocks}</div></div>`;
      })
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="lanes">${lanes}</div></div>`;
  }

  if (block.type === "channel") {
    const slots = (block.slots || [])
      .map((s) => `<span class="chan-slot${s.filled ? " filled" : ""}">${esc(s.val)}</span>`)
      .join("");
    return `
      <div class="viz-section${toneCls}">
        ${head}
        <div class="chan-pipe">${slots}</div>
        ${block.note ? `<div class="arrow-label" style="margin-top:8px">↳ ${esc(block.note)}</div>` : ""}
      </div>`;
  }

  if (block.type === "flow") {
    const nodes = (block.nodes || [])
      .map((n, idx) => `${idx > 0 ? `<span class="flow-sep">→</span>` : ""}<span class="flow-node${n.state ? ` ${esc(n.state)}` : ""}">${esc(n.label)}</span>`)
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="flow-row">${nodes}</div></div>`;
  }

  return "";
}

export function renderRuntime(container, vizBlocks) {
  container.innerHTML = (vizBlocks || []).map(renderVizBlock).join("");
}

export function renderOutput(container, statusEl, step) {
  const st = step.status || { text: "mounted", tone: "ok" };
  statusEl.textContent = st.text;
  statusEl.className = `status-pill status-${st.tone === "err" ? "err" : st.tone === "wait" ? "wait" : "ok"}`;

  let html = "";
  if (step.stderr) {
    html += `<div class="term-box is-err"><span class="term-prompt">React / Browser Console</span>${esc(step.stderr)}</div>`;
  } else if (step.preview) {
    html += `
      <div class="http-preview">
        <div class="http-head"><span>${esc(step.preview.head || "Rendered DOM")}</span></div>
        <div class="http-body">${esc(step.preview.body)}</div>
      </div>`;
  } else if (step.stdout) {
    html += `<div class="term-box"><span class="term-prompt">Console / DOM</span>${esc(step.stdout)}</div>`;
  } else {
    html += `<div class="term-box is-empty"><span class="term-prompt">React Runtime</span>(architecture / build pattern)</div>`;
  }

  if (step.card) {
    html += `<div class="out-card"><strong>${esc(step.card.title)}</strong>${esc(step.card.text)}</div>`;
  }

  container.innerHTML = html;
}
