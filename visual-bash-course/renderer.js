export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const BASH_KEYWORDS = new Set([
  "if", "then", "elif", "else", "fi", "for", "in", "do", "done",
  "while", "until", "case", "esac", "function", "select", "time",
  "local", "export", "readonly", "declare", "typeset", "return",
  "exit", "break", "continue", "set", "shopt", "trap", "source", "unset"
]);

const BASH_COMMANDS = new Set([
  "echo", "printf", "read", "test", "true", "false",
  "ls", "cat", "head", "tail", "wc", "grep", "egrep",
  "sort", "uniq", "cut", "tr", "sed", "awk", "tee",
  "mkdir", "touch", "rm", "cp", "mv", "find", "xargs",
  "basename", "dirname", "realpath", "seq", "sleep", "date",
  "env", "printenv", "which", "whoami", "hostname", "uname",
  "mktemp", "chmod", "sha256sum", "base64", "jq", "bash", "sh", "shellcheck"
]);

// Single-pass Bash tokenizer so comments/strings/expansions never double-highlight
const TOKEN_RE = /(#.*$|"(?:\\.|[^"\\])*"|'[^']*'|\$\{[^}]+\}|\$\([^)]+\)|\$[A-Za-z_?@*#0-9]\w*|\b\d+\b|\b[A-Za-z_][A-Za-z0-9_-]*\b)/gm;

export function highlightBashLine(line) {
  let out = "";
  let last = 0;
  TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    out += esc(line.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("#")) {
      out += `<span class="tok-com">${esc(tok)}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      out += `<span class="tok-str">${esc(tok)}</span>`;
    } else if (tok.startsWith("$")) {
      out += `<span class="tok-type">${esc(tok)}</span>`;
    } else if (/^\d+$/.test(tok)) {
      out += `<span class="tok-num">${esc(tok)}</span>`;
    } else if (BASH_KEYWORDS.has(tok)) {
      out += `<span class="tok-kw">${esc(tok)}</span>`;
    } else if (BASH_COMMANDS.has(tok)) {
      out += `<span class="tok-fn">${esc(tok)}</span>`;
    } else {
      const nextChar = line[m.index + tok.length];
      if (nextChar === "(") {
        out += `<span class="tok-fn">${esc(tok)}</span>`;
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
      return `<div class="${cls.join(" ")}"><span class="ln">${num}</span><span class="lc">${highlightBashLine(line) || " "}</span></div>`;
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
          <div class="slice-header-title"><span>${esc(h.name)}</span><span>${esc(h.kind || "array")}</span></div>
          <div class="slice-fields">
            <div class="slice-field"><small>start</small><b>${esc(h.ptr)}</b></div>
            <div class="slice-field"><small>len</small><b>${esc(h.len)}</b></div>
            <div class="slice-field"><small>flags</small><b>${esc(h.cap)}</b></div>
          </div>
        </div>`
      )
      .join("");
    const cells = (block.cells || [])
      .map(
        (c) => `
        <div class="arr-cell ${esc(c.state || "")}">
          <small>[${esc(c.idx)}]</small>
          <b>${esc(c.val)}</b>
        </div>`
      )
      .join("");
    return `
      <div class="viz-section${toneCls}">
        ${head}
        <div class="slice-wrap">
          <div class="slice-headers">${headers}</div>
          <div class="arrow-label">↓ ${esc(block.arrayLabel || "elements")}</div>
          <div class="backing-array">${cells}</div>
        </div>
      </div>`;
  }

  if (block.type === "map") {
    const entries = (block.entries || [])
      .map((e) => {
        const st = e.state ? ` is-${esc(e.state)}` : "";
        return `<div class="map-entry${st}"><span>${esc(e.k)}</span><b>${esc(e.v)}</b></div>`;
      })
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
          <span class="ptr-arrow${errCls}">${block.err ? "✕ broken" : "redirects →"}</span>
          <div class="mem-box${block.err ? " is-err" : block.to.changed ? " is-changed" : " is-new"}">
            <div class="mem-top"><span class="mem-name">${esc(block.to.name)}</span><span class="mem-type">${esc(block.to.type)}</span></div>
            <div class="mem-val">${esc(block.to.value)}</div>
          </div>
        </div>
      </div>`;
  }

  if (block.type === "stack") {
    const items = (block.items || [])
      .map((s) => {
        const st = s.state ? ` is-${esc(s.state)}` : "";
        return `<div class="stack-item${st}"><span>${esc(s.label)}</span><small>${esc(s.meta || "")}</small></div>`;
      })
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
      .map((n, idx) => {
        const cls = n.state ? ` ${esc(n.state)}` : "";
        const arrow = idx > 0 ? `<span class="flow-sep">→</span>` : "";
        return `${arrow}<span class="flow-node${cls}">${esc(n.label)}</span>`;
      })
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="flow-row">${nodes}</div></div>`;
  }

  return "";
}

export function renderRuntime(container, vizBlocks) {
  container.innerHTML = (vizBlocks || []).map(renderVizBlock).join("");
}

export function renderOutput(container, statusEl, step) {
  const st = step.status || { text: "exit 0", tone: "ok" };
  statusEl.textContent = st.text;
  statusEl.className = `status-pill status-${st.tone === "err" ? "err" : st.tone === "wait" ? "wait" : "ok"}`;

  let html = "";
  if (step.stderr) {
    html += `<div class="term-box is-err"><span class="term-prompt">$ bash script.sh</span>${esc(step.stderr)}</div>`;
  } else if (step.stdout) {
    html += `<div class="term-box"><span class="term-prompt">$ bash script.sh</span>${esc(step.stdout)}</div>`;
  } else {
    html += `<div class="term-box is-empty"><span class="term-prompt">$ bash script.sh</span>(waiting for output…)</div>`;
  }

  if (step.card) {
    html += `<div class="out-card"><strong>${esc(step.card.title)}</strong>${esc(step.card.text)}</div>`;
  }

  container.innerHTML = html;
}
